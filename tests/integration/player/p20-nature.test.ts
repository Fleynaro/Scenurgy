import { canonicalJson, parseWorldSeed } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "@scenurgy/player-sdk";
import type { SiteSketch, SiteGeometry, SitePlan } from "@scenurgy/settlement-pack";
import { restoreSite } from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { WorldJournal } from "@scenurgy/world";
import { expect, it } from "vitest";
import { installedWorldGeneration } from "../../../apps/client/composition/installed";
import { bundledSite, siteForLock } from "../../../apps/client/composition/site-installation";
import { materializeSite } from "../../../apps/client/compute/site";
import { resolvePlayerCatalog } from "../../../apps/client/player/capabilities/registry";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { transport } from "../assets/site-transport";
import { natureBrief } from "./p20-nature-input";
import { probeNature } from "./p20-nature-probe";

const session = "c45813f3-676a-4212-a173-2247802b4d43";
const signal = new AbortController().signal;
const forms = ["birch", "fir", "oak", "spruce", "shrub", "tuft", "rock"];

/** @param seed - World seed. @param authored - Only director-controlled fields.
 * @returns Live receipt, journal and genesis to check atomicity on both paths. */
async function attempt(seed: number, authored: SiteSketch) {
  const context = allocatePlayerDraft(parseWorldSeed(seed), session);
  const current = await bundledSite();
  const { capability, genesis } = await resolvePlayerCatalog(current.metadata.lock, context);
  const draft = await capability.author(
    context.seed,
    session,
    new Map([["sketch", canonicalJson(authored)]]),
  );
  const writer = await installedWorldGeneration(),
    journal = new WorldJournal(genesis);
  const before = structuredClone(journal.head());
  const result = await writer.handle(journal, draft.command, signal);
  return { result, journal, genesis, before };
}

/** @param seed - World seed. @param authored - Only director-controlled fields.
 * @returns Cold work ticket using the installed catalogue, not an isolated Nature build. */
async function publish(seed: number, authored: SiteSketch) {
  const { result, journal, genesis } = await attempt(seed, authored);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  const cold = WorldJournal.recover(genesis, structuredClone(journal.captureRootCheckpoint()));
  const kit = await siteForLock(cold.head().catalog);
  const { request, plan } = await restoreSite(cold, undefined, kit);
  return { kit, request, plan };
}

/** @param plan - Restored layout. @param brief - Original convex, counterclockwise outlines.
 * Check membership by half-spaces at cell centres, independent of the compiled masks. */
function measurePlan(plan: SitePlan, brief: SiteSketch) {
  const size = plan.size;
  expect(plan.tiles[25 + size * 3]).toMatchObject({
    vegetation: 0,
    rock: 0.9125,
    y: 0.93125 * brief.relief,
  });
  expect(plan.tiles[5 + size * 8]?.vegetation).toBe(0.875);
  expect(plan.tiles[4 + size * 6]?.vegetation).toBe(0.17);
  expect(plan.tiles[2 + size * 5]).toMatchObject({ vegetation: 0, rock: 0 });
  const course = plan.rivers[0];
  if (!course || plan.rivers.length !== 1) throw Error("Missing through-river");
  for (const feature of brief.features ?? []) {
    const loop = brief.zones?.find(({ id }) => id === feature.zones?.[0])?.vertices;
    if (!loop) throw Error("Missing authored outline");
    const contains = (x: number, z: number) =>
      loop.every(([u, v], i) => {
        const next = loop[(i + 1) % loop.length];
        return next && (next[0] - u) * (z + 0.5 - v) >= (next[1] - v) * (x + 0.5 - u);
      });
    if (feature.kind === "river") {
      expect(course.some(([x, z]) => contains(x, z))).toBe(true);
      continue;
    }
    const cells = plan.patches?.find(({ id }) => id === feature.id)?.cells;
    if (!cells || cells[0] === undefined) throw Error("Missing scoped patch");
    const pool = new Set(cells),
      connected = new Set([cells[0]]);
    expect(cells.length).toBe(feature.area);
    expect(pool.size).toBe(feature.area);
    for (const i of connected) {
      const x = i % size,
        z = Math.floor(i / size);
      expect(contains(x, z)).toBe(true);
      const tile = plan.tiles[i];
      expect(tile?.water).toBe(false);
      if (feature.kind === "forest") expect(tile?.vegetation).toBeGreaterThanOrEqual(0.6);
      else if (feature.kind === "rock") expect(tile?.rock).toBeGreaterThanOrEqual(0.6);
      else expect(tile).toMatchObject({ vegetation: 0, rock: 0 });
      for (const j of [i - size, i + size, i - 1, i + 1])
        if (pool.has(j) && Math.abs((j % size) - x) <= 1) connected.add(j);
    }
    expect(connected.size).toBe(pool.size);
    if (feature.near) {
      const gap = feature.near.distance;
      expect(
        cells.some((i) =>
          course.some(([x, z]) => Math.hypot((i % size) - x, Math.floor(i / size) - z) <= gap),
        ),
      ).toBe(true);
    }
  }
}

/** @param mesh - Received LOD. @param plan - Cold survey, not render bounds.
 * @returns Exact station identities and rendered face counts. Count the boulder
 * and its broken chips once. Check every indexed corner against the owning cell
 * rather than trusting part names or a declared planting radius. */
function census(mesh: SiteGeometry, plan: SitePlan) {
  const stations = new Map<number, string>(),
    faces = new Map<string, number>();
  for (const b of mesh.batches)
    for (const p of b.parts) {
      const [prefix, u, v, form] = p.part.split(":");
      if (prefix !== "plant" && prefix !== "outcrop") continue;
      const x = Number(u),
        z = Number(v),
        ix = x + z * plan.size,
        t = plan.tiles[ix];
      const name = prefix === "plant" ? String(form) : "rock";
      if (
        !t ||
        t.water ||
        t.road ||
        t.bridge ||
        t.excluded ||
        !(name === "rock" ? t.rock : t.vegetation)
      )
        throw Error("Protected station " + p.part);
      if (stations.has(ix) && stations.get(ix) !== name)
        throw Error("Competing owners at " + p.part);
      const cx = (x + 0.5 - plan.size / 2) * plan.cellSize,
        cz = (z + 0.5 - plan.size / 2) * plan.cellSize;
      for (let i = p.firstFace * 3; i < (p.firstFace + p.faceCount) * 3; i++) {
        const offset = Number(b.indices[i]) * 3;
        if (
          !(
            Math.abs(Number(b.positions[offset]) - cx) <= plan.cellSize * 0.5 &&
            Math.abs(Number(b.positions[offset + 2]) - cz) <= plan.cellSize * 0.5
          )
        )
          throw Error("Escaped station " + p.part);
      }
      stations.set(ix, name);
      faces.set(name, (faces.get(name) ?? 0) + p.faceCount);
    }
  expect(new Set(stations.values())).toEqual(new Set(forms));
  return { stations, faces };
}

/** @param seed - World seed. @param brief - Pressure, samples and region goals.
 * @returns Near occupants, face counts and recovered survey. Test a cold
 * far request before near delivery, so detail cannot be cached by the close camera. */
async function exercise(seed: number, brief: SiteSketch) {
  const { plan, request, kit } = await publish(seed, brief);
  measurePlan(plan, brief);
  const log = new Telemetry("test.montane", false),
    span = log.start("montane.reopen"),
    worker = transport(log);
  let ok = false;
  try {
    const build = (detail: "near" | "far") =>
      materializeSite(
        worker.pool,
        request,
        plan,
        log,
        log.inject(span),
        signal,
        detail,
        kit.metadata.lock,
      );
    const distant = await build("far"),
      far = census(distant, plan);
    expect(await readSiteSurfaces(distant, plan, signal)).toBeUndefined();
    const mesh = await build("near"),
      near = census(mesh, plan);
    expect(near.stations).toEqual(far.stations);
    for (const form of forms)
      expect(near.faces.get(form)).toBeGreaterThan(Number(far.faces.get(form)));
    expect(worker.detached()).toBe(true);
    expect(worker.packets.some((n) => n > 0)).toBe(true);
    expect(await probeNature(plan, mesh)).toBe(6);
    // These are broad observations on two surveyed watersheds, not universal
    // relief laws. Area pressure is not a demand for one tree in every cell.
    const band = (lo: number, hi: number) =>
      plan.tiles.flatMap((t, i) => (t.y > lo && t.y < hi && !t.water ? [i] : []));
    const rocks = (cells: number[]) =>
      cells.filter((i) => near.stations.get(i) === "rock").length / cells.length;
    const low = band(-1, 8),
      high = band(20, 40);
    expect(Math.min(low.length, high.length)).toBeGreaterThan(40);
    expect(rocks(high)).toBeGreaterThan(rocks(low));
    ok = true;
    return { plan, ...near };
  } finally {
    worker.pool.dispose();
    log.finish(span, ok ? "ok" : "error");
  }
}

it("changes canopy pressure without moving the course, scree field or scoped forest", async () => {
  const dense = await exercise(737341, natureBrief(0.94, 4.57, 34.25));
  const sparse = await exercise(737341, natureBrief(0.21, 4.57, 34.25));
  expect(dense.plan.rivers).toEqual(sparse.plan.rivers);
  expect(dense.plan.patches).toEqual(sparse.plan.patches);
  expect(dense.plan.tiles.map((t) => [t.y, t.rock])).toEqual(
    sparse.plan.tiles.map((t) => [t.y, t.rock]),
  );
  const trees = (stations: Map<number, string>) =>
    [...stations.values()].filter((s) => s !== "rock" && s !== "shrub" && s !== "tuft").length;
  expect(trees(dense.stations)).toBeGreaterThan(2 * trees(sparse.stations));
  expect(dense.stations.size).toBeGreaterThan(0.7 * dense.plan.tiles.length);
}, 45000);

it("recovers another forest and bare ridgeline on a different physical pitch", async () => {
  const loaded = await exercise(812439, natureBrief(0.52, 3.83, 28.4));
  expect(loaded.stations.size).toBeGreaterThan(0.7 * loaded.plan.tiles.length);
}, 35000);

it("does not silently shrink a 43-cell scree field or spill outside a 4 × 4 outline", async () => {
  const brief = natureBrief(0.94, 4.57, 34.25);
  const { result, journal, before } = await attempt(737341, {
    ...brief,
    zones: (brief.zones ?? []).map((zone) =>
      zone.id !== "ridge"
        ? zone
        : {
            id: zone.id,
            vertices: [
              [20, 3],
              [24, 3],
              [24, 7],
              [20, 7],
            ],
          },
    ),
  });
  expect(result.kind, canonicalJson(result)).toBe("Unresolved");
  expect(journal.head()).toEqual(before);
}, 30000);
