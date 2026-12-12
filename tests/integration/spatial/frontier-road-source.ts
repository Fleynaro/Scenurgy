import { expect } from "vitest";
import {
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
  type Vec3,
} from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  type Cell,
  type SiteGeometry,
  type SiteSample,
  type SiteSketch,
  buildSiteGeometry,
  verifySite,
} from "@scenurgy/settlement-pack";
import {
  siteGeneration,
  siteDraft,
  restoreSite,
  installSiteProviders,
  habitatSitePack,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import {
  buildFrontierBlock,
  frontierOrigin,
  frontierSide,
  siteFrontierVersion,
  observeFrontierRoadMouth,
  planSiteFrontier,
} from "@scenurgy/settlement-pack/frontier";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import type { RoadBearingSurvey } from "@scenurgy/settlement-pack/transport/bearing";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { fingerprint } from "../settlement/wet-rim";

const signal = new AbortController().signal;
/** @param part - Unique stable role inside this signed exercise. @returns Scoped durable ID. */
export const id = (part: string) => parseDurableId("quarry:" + part, "");
const size = 23;
/** Station spacing, metres. A nonstandard multiple of the 125 mm structure lattice. */
export const pitch = 7.5;
/** Signed pages on either side of X zero, with a distinct actual road bearing in each. */
export const samples = [
  { seed: 743712613, yaw: 1 },
  { seed: 480263513, yaw: 2 },
] as const;
export type Sample = { readonly seed: number; readonly yaw: 0 | 1 | 2 | 3 };

/** @param yaw - Whole quarter turns in the right-handed frame. @returns
 * Original survey stations and the true block-local basis at the bridge
 * crossing. Only the coordinate origin changes; no owner positions snap. */
function layout(yaw: number) {
  const rotate = (x: number, z: number): Cell => {
    for (let i = 0; i < yaw; i++) [x, z] = [z, -x];
    return [x, z];
  };
  const grid = (x: number, z: number): Cell => {
    const [u, v] = rotate(x, z - 11);
    return [u + 11, v + 11];
  };
  const outer = grid(0, -1);
  const cell: Cell = [Math.floor(outer[0] / frontierSide), Math.floor(outer[1] / frontierSide)];
  // The signed half-quad is between the survey's literal cut at -0.5
  // and its first exterior station at -1. A 2.5 m deck fits strictly inside.
  const [u, v] = grid(0, -0.75);
  const x0 = (u + 0.5 - (cell[0] + 0.5) * frontierSide) * pitch;
  const z0 = (v + 0.5 - (cell[1] + 0.5) * frontierSide) * pitch;
  const at = (x: number, y: number, z: number): Vec3 => {
    const [a, b] = rotate(x, z);
    return [x0 + a, y, z0 + b];
  };
  const mm = (x: number, y: number, z: number): Vec3 => {
    const [a, b] = rotate(x, z);
    return [x0 * 1000 + a, y, z0 * 1000 + b];
  };
  return { grid, cell, at, mm };
}

/** @param profile - Seed and survey bearing.
 * @param tilt - Signed displacement at the ends of ONE footing interval,
 * in metres. Preserve its centre height and the whole retained street.
 * @param street - Top of the existing road in metres, including its actual lift.
 * @returns Real, committed survey. The optional road decision remains external. */
export async function retain(
  profile: Sample,
  tilt = 0,
  street = 0.125,
  installation?: SiteInstallation,
) {
  const { grid } = layout(profile.yaw);
  const kit = installation ?? (await installSiteProviders([habitatSitePack]));
  const head = {
    world: id("works"),
    timeline: id("day"),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    seed: parseWorldSeed(profile.seed),
    catalog: kit.metadata.lock,
  };
  const samples: SiteSample[] = [];
  const height = (x: number, z: number, y: number) =>
    samples.push({ at: grid(x, z), layer: "height", value: y / 2 });
  for (let i = 0; i < 7; i++) height(0, i, street - 0.045);
  height(-2, 0, 1 - tilt);
  height(-1, 0, 1 + tilt);
  for (const x of [1, 2, 3]) height(x, 0, 0.625);
  const sketch: SiteSketch = {
    size,
    cellSize: pitch,
    style: { hue: 47, period: 0.67, richness: 0.52 },
    relief: 2,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples,
    items: [],
    links: [],
    courses: [{ id: "causeway", layer: "road", vertices: [grid(0, 0), grid(0, 6)] }],
  };
  const journal = new WorldJournal(head);
  const host = await siteGeneration(journal, undefined, { installation: kit });
  const result = await host.handle(canonicalJson(siteDraft(head, sketch)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const saved = journal.captureRootCheckpoint();
  return {
    journal,
    saved,
    genesis: head,
    cold: () => WorldJournal.recover(head, structuredClone(saved)),
  };
}

/** @param source - Survey or signed page. @param shift - Exact page offset,
 * never a height adjustment. @returns Independent visible ground and paving. */
function visible(source: SiteGeometry, shift: Cell = [0, 0]): RouteMesh {
  const vertices: number[] = [];
  for (const b of source.batches)
    for (const p of b.parts) {
      if (p.owner !== null || !(p.part === "ground" || p.part === "path")) continue;
      for (let i = 3 * p.firstFace; i < 3 * (p.firstFace + p.faceCount); i++) {
        const k = 3 * Number(b.indices[i]);
        vertices.push(
          Number(b.positions[k]) - shift[0],
          Number(b.positions[k + 1]),
          Number(b.positions[k + 2]) - shift[1],
        );
      }
    }
  return {
    positions: Float32Array.from(vertices),
    indices: Uint32Array.from({ length: vertices.length / 3 }, (_, i) => i),
  };
}
/** @param journal - Current retained truth, before or after cold recovery.
 * @param s - Explicit placement frame. @param street - Expected old road altitude in metres.
 * @returns A newly rebuilt survey, including
 * both actual old surfaces, the independent signed page and literal mating rim. */
export async function read(
  journal: WorldJournal,
  s: Sample,
  street = 0.125,
  installation?: SiteInstallation,
) {
  const { cell, grid, mm, at } = layout(s.yaw);
  const kit = installation ?? (await installSiteProviders([habitatSitePack]));
  const { request, plan } = await restoreSite(journal, undefined, kit);
  expect(verifySite(request, plan, kit.stock)).toBe(true);
  const field = planSiteFrontier(request, plan, kit.stock, kit);
  if (field.kind !== "Planned") throw Error(field.detail);
  const row = grid(0, 0);
  const port = field.ports.find(
    (p) => p.kind === "road" && p.at[0] === row[0] && p.at[1] === row[1],
  );
  if (!port) throw Error("Lost retained street");
  const { geometry } = buildFrontierBlock(field, cell);
  if (!geometry) throw Error("No signed block");
  const page = await readSiteSurfaces(
    geometry,
    { size: frontierSide, cellSize: pitch, placed: [] },
    signal,
  );
  const contact = page?.contacts.find((p) => p.owner === null);
  if (!contact) throw Error("No indexed contact");
  const mouth = observeFrontierRoadMouth(field, cell, port.id, geometry, {
    ...contact,
    owner: null,
  });
  if (!mouth) throw Error("No registered two-stream road inlet");
  const [left, middle, right] = mouth.retainedRim;
  expect(middle[1]).toBe(street);
  const width = 1000 * Math.hypot(left[0] - right[0], left[2] - right[2]);
  expect(width).toBeCloseTo(3705, 1);
  expect(width).not.toBe(3705);
  const frame = id("frame:" + cell.join(":"));
  const land: RoadBearingSurvey["foundation"] = {
    id: id("block:" + cell.join(":")),
    frame,
    kind: "soil",
    geometry: visible(geometry),
    collision: contact,
  };
  const old = buildSiteGeometry(plan, "near", 0, plan.size, undefined, kit.stock);
  const oldContact = (await readSiteSurfaces(old, plan, signal))?.contacts.find(
    (p) => p.owner === null,
  );
  const [binding] = journal.read().byType("site:Surface", undefined, 2);
  const recipe = binding && journal.read().asset(binding.id)?.recipe;
  if (!oldContact || !binding || !recipe) throw Error("Missing old contact owner");
  const shift = frontierOrigin(plan, cell);
  // The signed page is the road coordinate frame. Place the old block
  // in that frame using its real offset and unaltered elevation, not a
  // duplicate of the first road arm. No new triangle fills the boundary.
  const retained = {
    id: binding.id,
    geometry: visible(old, shift),
    collision: {
      indices: oldContact.indices.slice(),
      positions: oldContact.positions.map((x, i) =>
        i % 3 === 1 ? x : x - (i % 3 === 0 ? shift[0] : shift[1]),
      ),
    },
  };
  const birth = journal.batchAtRevision(1);
  if (!birth) throw Error("Missing original terrain action");
  // Identity is independently chosen by the host. The smaller detached
  // choice cannot infer a World or grant from its own mesh digests.
  const survey = await canonicalHash({
    world: birth.world,
    timeline: birth.timeline,
    catalog: journal.head().catalog,
    intent: birth.outcome.hash,
    owner: binding.id,
    recipe: recipe.digest,
    release: siteFrontierVersion,
    cell,
    shift,
    mouth,
    signed: fingerprint(geometry),
    retained: fingerprint(old),
  });
  return { land, retained, frame, mm, at, mouth, cell, survey };
}
/** Newly generated and verified World-bound land and retained-road evidence. */
export type Survey = Awaited<ReturnType<typeof read>>;
