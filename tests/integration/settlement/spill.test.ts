import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  verifySite,
  solveSite,
  type SiteRequest,
  type SiteSketch,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import {
  cascadeSitePack,
  subalpineSitePack,
  districtSitePack,
  cavernSitePack,
  karstSitePack,
  cleftSitePack,
  restoreSite,
  siteGeneration,
  installSiteProviders,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { natureBrief } from "../player/p20-nature-input";
import { measureSpill, wetMesh } from "./spill-measure";
import { walkDescent } from "./descent-walk";
import { fingerprint } from "./wet-rim";

const signal = new AbortController().signal;

/** @param seed - Unexpanded World seed. @param sketch - Sparse independent constraints.
 * @param active - Select one installed contract, never a render-time switch.
 * @returns The actual checkpoint, cold stock and measured near geometry. */
async function recover(seed: number, sketch: SiteSketch, active: boolean) {
  const pack = active ? cascadeSitePack : subalpineSitePack;
  const packs = [districtSitePack, cavernSitePack, karstSitePack, cleftSitePack, pack];
  const current = await installSiteProviders(packs);
  const genesis = {
    world: parseDurableId("survey:gorge", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: current.metadata.lock,
  };
  const journal = new WorldJournal(genesis);
  const host = await siteGeneration(journal, undefined, { installation: current });
  const result = await host.handle(canonicalJson(siteDraft(genesis, sketch)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 600));
  const direct = await restoreSite(journal, undefined, current);
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const fresh = await installSiteProviders([...packs].reverse());
  const { plan, request } = await restoreSite(cold, undefined, fresh);
  expect(plan).toEqual(direct.plan);
  expect(verifySite(request, plan, fresh.stock)).toBe(true);
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, fresh.stock);
  expect(fingerprint(mesh)).toBe(
    fingerprint(buildSiteGeometry(direct.plan, "near", 0, plan.size, undefined, current.stock)),
  );
  return { cold, plan, request, fresh, mesh };
}

it.each([
  [737341, 0.94, 4.57, 34.25],
  [812439, 0.52, 3.83, 28.4],
] as const)(
  "spends free head without moving either cold bank or claiming a floor, seed %i",
  async (seed, pressure, pitch, relief) => {
    const input = natureBrief(pressure, pitch, relief);
    const old = await recover(seed, input, false),
      next = await recover(seed, input, true);
    expect(old.plan).toEqual(next.plan);
    await expect(restoreSite(old.cold, undefined, next.fresh)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, old.fresh)).rejects.toThrow(
      "Unsupported site edition",
    );
    const { plan, mesh, fresh } = next;
    const detail = await measureSpill(plan, mesh, old.mesh);
    expect(detail.drop).toBeGreaterThan(pitch);
    const far = buildSiteGeometry(plan, "far", 0, plan.size, undefined, fresh.stock);
    const wet = (m: typeof far) =>
      fingerprint({ ...m, batches: m.batches.filter((b) => b.material === "water") });
    expect(wet(far)).toEqual(wet(mesh));
  },
  30000,
);

it("preserves projected water, rigid geography and inlet/outlet seams on turned channels with and without bridge reservations", async () => {
  const active = await installSiteProviders([cascadeSitePack]);
  const old = await installSiteProviders([subalpineSitePack]);
  let changed = 0,
    decks = 0;
  const axes = new Set<string>();
  for (let k = 0; k < 18; k++) {
    const size = 18 + (k % 8),
      pitch = [1, 3.67, 6.41, 1.23, 4.19][k % 5] ?? 1;
    const samples: SiteSample[] = [];
    const mid = Math.floor(size / 2);
    // Leave only two opposed river terminals on the requested axis. Do
    // not specify the interior course, the lip or the span bearings.
    for (let x = 0; x < size; x++)
      for (let z = 0; z < size; z++) {
        if (x && z && x !== size - 1 && z !== size - 1) continue;
        if ((k % 2 ? z : x) !== mid) samples.push({ layer: "water", at: [x, z], value: 0 });
      }
    const crossing = k % 3 === 2;
    const request: SiteRequest = {
      size,
      seed: 522371 + 79 * k,
      cellSize: pitch,
      relief: k < 2 ? 0 : 21 + k,
      rivers: 1,
      lakes: 0,
      samples,
      vegetation: 0,
      style: { hue: 105, period: 0.31, richness: 0.4 },
      features: [
        {
          id: "cut",
          kind: "river",
          ...(crossing && {
            crossing: true,
            allowedCells: Array.from({ length: size * size }, (_, i) => i),
          }),
        },
      ],
      links: [],
      items: [],
    };
    const result = solveSite(request, { stock: active.stock });
    if (result.kind !== "Witness") throw Error(canonicalJson(result).slice(0, 180));
    const { plan } = result;
    if (crossing) {
      expect(plan.tiles.some((t) => t.bridge && t.water && t.road && t.y === 0)).toBe(true);
      decks++;
    }
    const draw = (kit: typeof active) =>
      buildSiteGeometry(plan, "far", 0, size, undefined, kit.stock);
    const before = draw(old),
      after = draw(active);
    if (fingerprint(before) === fingerprint(after)) continue;
    expect(request.relief).toBeGreaterThan(0);
    changed++;
    const left = wetMesh(before),
      right = wetMesh(after);
    expect(right.dry).toBe(left.dry);
    expect(right.residual).toEqual(left.residual);
    expect(right.area).toBeCloseTo(left.area, 5);
    const line = plan.rivers[0] ?? [];
    const h = ([x, z]: readonly [number, number]) => Number(plan.tiles[z * size + x]?.y);
    for (const [j, a] of line.entries()) {
      const b = line[j + 1];
      if (b && h(a) - h(b) > 0.2 * pitch) axes.add(a[0] === b[0] ? "z" : "x");
    }
  }

  expect(changed).toBeGreaterThan(3);
  expect(axes.size).toBe(2);
  expect(decks).toBe(6);
}, 30000);

it("keeps the subtractive throat and a two-way physical descent when water is present", async () => {
  const { plan, mesh } = await recover(
    88031,
    {
      size: 24,
      cellSize: 4,
      relief: 21,
      vegetation: 0.32,
      rivers: 1,
      lakes: 0,
      style: { period: 0.37, hue: 77, richness: 0.65 },
      items: [{ id: "deep", form: "rift:NarrowDescent" }],
      samples: [],
      links: [],
    },
    true,
  );
  expect(plan.placed[0]?.form).toBe("rift:Sink");
  expect(plan.rivers.length).toBe(1);
  const old = await installSiteProviders([
    subalpineSitePack,
    cavernSitePack,
    karstSitePack,
    cleftSitePack,
  ]);
  const prior = buildSiteGeometry(plan, "near", 0, plan.size, undefined, old.stock);
  expect(wetMesh(mesh).dry).toBe(wetMesh(prior).dry);
  expect(
    await walkDescent(plan, mesh, {
      fallMm: 4500,
      gradePermille: 205,
      bank: "either",
      throatMm: 4850,
      talus: 38,
    }),
  ).toBeGreaterThan(1000);
}, 30000);
