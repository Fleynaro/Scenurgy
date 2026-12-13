import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { canonicalJson, parseDurableId, parseWorldSeed, type Vec3 } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import {
  materializeSitePlant,
  type SiteGeometry,
  type SiteSketch,
} from "@scenurgy/settlement-pack";
import {
  cascadeSitePack,
  plumeSitePack,
  districtSitePack,
  restoreSite,
  siteGeneration,
  installSiteProviders,
  siteDraft,
} from "@scenurgy/settlement-pack/specialists";
import { geometryBytes } from "@scenurgy/settlement-pack/frontier";
import { materializeSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { natureBrief } from "../player/p20-nature-input";
import { probeNature } from "../player/p20-nature-probe";
import { fingerprint } from "./wet-rim";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { withGalleryGround } from "./gallery-walk";

const signal = new AbortController().signal;

/** @param seed - Shared World seed. @param input - Director sketch, not placements.
 * @param habitat - One exact installed contract, never an LOD switch.
 * @returns Cold survey and measured packets at both retained levels. */
async function survey(seed: number, input: SiteSketch, habitat: typeof cascadeSitePack) {
  const current = await installSiteProviders([districtSitePack, habitat]);
  const genesis = {
    world: parseDurableId("survey:stand", ""),
    timeline: parseDurableId("survey:principal", ""),
    seed: parseWorldSeed(seed),
    revision: 0,
    writerEpoch: 1,
    nextSequence: 1,
    catalog: current.metadata.lock,
  };
  const journal = new WorldJournal(genesis);
  const host = await siteGeneration(journal, undefined, { installation: current });
  const result = await host.handle(canonicalJson(siteDraft(genesis, input)), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result).slice(0, 600));
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await installSiteProviders([habitat, districtSitePack]);
  const { plan, request } = await restoreSite(cold, undefined, kit);
  const log = new Telemetry("test.sprays", false),
    span = log.start("sprays.measure");
  const worker = transport(log, kit);
  const render = async (detail: "near" | "far") => {
    const index = worker.packets.length;
    const mesh = await materializeSite(
      worker.pool,
      request,
      plan,
      log,
      log.inject(span),
      signal,
      detail,
      kit.metadata.lock,
    );
    const packets = worker.packets.slice(index);
    const bytes = packets.reduce((s, v) => s + v, 0);
    const read = mesh.batches.reduce(
      (n, b) =>
        n +
        b.positions.byteLength +
        b.normals.byteLength +
        b.colors.byteLength +
        b.indices.byteLength,
      0,
    );
    expect(bytes).toBe(read);
    expect(worker.detached()).toBe(true);
    return {
      mesh,
      bytes,
      wire: geometryBytes(mesh.batches),
      draws: mesh.batches.length,
      triangles: mesh.batches.reduce((n, b) => n + b.indices.length / 3, 0),
      packets,
    };
  };
  let ok = false;
  try {
    const far = await render("far");
    const near = await render("near");
    const surfaces = await readSiteSurfaces(near.mesh, plan, signal);
    if (!surfaces) throw Error("Missing stand contacts");
    const hash = createHash("sha256");
    // Duplicate corners need not have distinct indices. Hash every actual
    // physical triangle in order, including all of its winding information.
    for (const b of surfaces.contacts) {
      const ordered = new Float32Array(3 * b.indices.length);
      for (const [i, j] of b.indices.entries())
        ordered.set(b.positions.subarray(3 * j, 3 * j + 3), 3 * i);
      hash.update(b.owner ?? "").update(ordered);
    }
    const charge = surfaces.contacts.reduce(
      (n, b) => n + b.indices.byteLength + b.positions.byteLength,
      0,
    );
    ok = true;
    return { plan, kit, cold, near, far, surfaces, charge, contact: hash.digest("hex") };
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}

/** @param mesh - Complete delivered geometry.
 * @returns Exact station ownership and per-plant surface addresses. */
function stand(mesh: SiteGeometry) {
  const stations = new Set<string>(),
    trees = new Set<string>(),
    parts = new Set<string>();
  for (const batch of mesh.batches)
    for (const p of batch.parts) {
      const [kind, x, z, form] = p.part.split(":");
      if (kind !== "plant" && kind !== "outcrop") continue;
      const id = [x, z].join(":");
      stations.add(id);
      parts.add(p.part);
      if (p.part.endsWith(":stem")) trees.add([x, z, form].join(":"));
    }
  return { stations, trees, parts };
}

const forms = ["spruce", "fir", "oak", "birch"] as const;
type Stand = Awaited<ReturnType<typeof survey>>;

/** @param trees - Addressed stems. @param old - Closed lobes. @param next - Open fans.
 * @returns Two actual lines of sight per habit. One enters an old
 * obstruction and now sees ground; the other still meets opaque foliage.
 * Do not bless transparency by checking only a label copied between LODs. */
function sightlines(trees: Set<string>, old: Stand, next: Stand) {
  const out: Vec3[] = [];
  const { size, cellSize } = next.plan;
  for (const form of forms) {
    let open: Vec3 | undefined,
      shaded: Vec3 | undefined,
      seen = 0;
    for (const tree of trees) {
      if (!tree.endsWith(":" + form)) continue;
      if (++seen > 4 || (open && shaded)) break;
      const [u, v] = tree.split(":");
      for (let i = 0; i < 144 && !(open && shaded); i++) {
        const x = (Number(u) + 0.5 - size / 2 + ((i % 12) - 5.5) / 16) * cellSize;
        const z = (Number(v) + 0.5 - size / 2 + (Math.floor(i / 12) - 5.5) / 16) * cellSize;
        const from: Vec3 = [x, 64, z];
        const front = old.surfaces.inspect(from, [0, -1, 0], 72)?.part;
        if (!front?.startsWith("plant:" + tree + ":") || !front.endsWith("-fan")) continue;
        const back = next.surfaces.inspect(from, [0, -1, 0], 72)?.part;
        if (back === "ground") open = from;
        if (back?.startsWith("plant:" + tree + ":") && back.endsWith("-fan")) shaded = from;
      }
    }
    if (!open || !shaded) throw Error("Unproven opening: " + form);
    out.push(open, shaded);
  }
  return out;
}

/** @param stand - Reopened deployment. @param lines - Matched optical beams.
 * @returns Distances on the native bodies, not inferred collision labels. */
async function hits(stand: Stand, lines: Vec3[]) {
  const distances: number[] = [];
  await withGalleryGround(stand.plan, stand.near.mesh, (ground, _surfaces, scene) => {
    const query = createSolidRayQuery(scene, () => ground.current(), 72, siteWalker.endpointError);
    for (const from of lines) {
      const hit = query({ ...ground.current(), from, to: [from[0], -8, from[2]] });
      if (hit.kind !== "Hit" || hit.owner !== "survey:land") throw Error("Missing substrate");
      distances.push(hit.distance);
    }
    return distances.length;
  });
  return distances;
}

it("replays the exact archived 1.6 worktree bytes for all four habits and all three plant reductions", () => {
  // Captured from the parent distribution before adding the new projection.
  const hash = createHash("sha256");
  for (const form of forms) {
    const plant = { form, seed: 0xae110095, height: 8.2, radius: 1.41, at: [567, -822] as const };
    for (const tier of [0, 1, 2] as const) {
      const old = materializeSitePlant(plant, tier, "woodland/v4");
      for (const b of old.batches)
        hash
          .update(b.material)
          .update(b.positions)
          .update(b.normals)
          .update(b.colors)
          .update(b.indices)
          .update(canonicalJson(b.parts));
      const next = materializeSitePlant(plant, tier, "woodland/v5");
      const faces = (m: SiteGeometry) => m.batches.reduce((n, b) => n + b.indices.length / 3, 0);
      expect(faces(next)).toBe(faces(old));
      expect(next.batches.length).toBe(old.batches.length);
      if (tier === 2) expect(fingerprint(next)).toBe(fingerprint(old));
      else
        expect(geometryBytes(next.batches) - geometryBytes(old.batches)).toBe(
          tier === 0 ? 4000 : -960,
        );
    }
  }
  expect(hash.digest("hex")).toBe(
    "d4b8a559e9cff4934b7c3fd647df75a4c43bc11164d52eb7892ccdce601376bb",
  );
});

it.each([
  [737341, 0.94, 4.57, 34.25],
  [812439, 0.52, 3.83, 28.4],
] as const)(
  "retains the real survey and solid readback but sees through gaps in cold foliage %i",
  async (seed, density, pitch, relief) => {
    const brief = natureBrief(density, pitch, relief);
    const old = await survey(seed, brief, cascadeSitePack);
    const next = await survey(seed, brief, plumeSitePack);
    await expect(restoreSite(old.cold, undefined, next.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    await expect(restoreSite(next.cold, undefined, old.kit)).rejects.toThrow(
      "Unsupported site edition",
    );
    expect(next.plan).toEqual(old.plan);
    expect(fingerprint(next.far.mesh)).toBe(fingerprint(old.far.mesh));
    const counts = stand(next.near.mesh);
    expect(counts.stations.size).toBeGreaterThanOrEqual(655);
    expect(counts).toEqual(stand(old.near.mesh));
    expect(counts.trees).toEqual(stand(next.far.mesh).trees);
    expect(next.near.triangles).toBe(old.near.triangles);
    expect(next.near.draws).toBe(old.near.draws);
    expect(next.near.wire).toBeLessThanOrEqual(old.near.wire);
    expect(next.near.packets.length).toBe(old.near.packets.length);
    expect(next.near.bytes).toBeLessThan(old.near.bytes);
    expect(next.charge).toBeLessThan(old.charge);
    expect(next.contact).toBe(old.contact);
    const lines = sightlines(counts.trees, old, next);
    const original = await hits(old, lines),
      current = await hits(next, lines);
    for (const [i, d] of original.entries()) expect(current[i]).toBeCloseTo(d, 3);
    expect(await probeNature(old.plan, old.near.mesh)).toBe(6);
    expect(await probeNature(next.plan, next.near.mesh)).toBe(6);
  },
  45000,
);
