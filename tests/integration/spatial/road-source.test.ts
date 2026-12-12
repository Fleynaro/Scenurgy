import { expect, it, vi } from "vitest";
import { canonicalJson, parseWorldSeed, type DurableId } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import type { RouteMesh } from "@scenurgy/generation/routes/mesh";
import * as site from "@scenurgy/settlement-pack";
import * as frontier from "@scenurgy/settlement-pack/frontier";
import {
  siteGeneration,
  siteDraft,
  siteFrame,
  siteContext,
  installSiteProviders,
  habitatSitePack,
} from "@scenurgy/settlement-pack/specialists";
import * as physical from "../../../apps/client/rendering/site/physical-surfaces";
import { buildPlanarRoadDeck } from "@scenurgy/settlement-pack/transport/planar-deck";
import {
  buildRoadBearing,
  verifyRoadBearing,
  type RoadBearingRequest,
} from "@scenurgy/settlement-pack/transport/bearing";
import { extractBearingSource } from "@scenurgy/settlement-pack/transport/bearing-source";
import {
  measureRoadSourceOffers,
  openRoadSource,
  roadSourceCurrent,
  type RoadSource,
  type RoadSourceScope,
} from "../../../apps/client/rendering/site/transport/source";
import { placeForeignBody } from "../generation/occupied-fixture";
import { id, retain, read, samples, pitch, type Sample } from "./frontier-road-source";
const signal = new AbortController().signal;
/** @param journal - Real active World. @param cell - Declared page. @param port - Exact dry outlet.
 * @returns A selector, never a supplied recipe, survey hash or body. */
function scopeFor(journal: WorldJournal, cell: site.Cell, port: string): RoadSourceScope {
  const { world, timeline, catalog } = journal.head(),
    [root] = journal.read().byType(site.siteRoot, undefined, 2);
  if (!root) throw Error("Expected Site root");
  const birth = journal.birthBatch(root.id);
  if (!birth) throw Error("Expected Site origin");
  return { world, timeline, catalog, owner: root.id, sourceRevision: birth.revision, cell, port };
}
/** @param profile - One real signed World. @returns Independent pre-existing oracle
 * plus the actual reader under test. No test-side geometry enters production. */
async function fixture(profile: Sample) {
  const world = await retain(profile);
  const oracle = await read(world.journal, profile);
  const kit = await installSiteProviders([habitatSitePack]);
  const scope = scopeFor(world.journal, oracle.cell, oracle.mouth.id);
  const result = await openRoadSource(world.journal, kit, scope, signal);
  if (result.kind !== "Ready") throw Error(JSON.stringify(result));
  const { source } = result;
  const request: RoadBearingRequest = {
    id: id("west"),
    frame: source.frame,
    foundationId: source.landId,
    deckId: id("rise"),
    kind: "column",
    widthMm: 1000,
    groundMm: 1000,
    fromMm: oracle.mm(-12500, 5125, 0),
    toMm: oracle.mm(-10000, 5250, 0),
  };
  return { ...world, oracle, kit, scope, source, request };
}
/** @param mesh - One indexed realization. @param shift - Optional test-only
 * conversion to the historical oracle's page frame. @returns The multiset of
 * ordered physical triangles: winding and duplicated faces still matter. */
function triangles(mesh: RouteMesh, shift: site.Cell = [0, 0]) {
  const results: string[] = [];
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const corners: number[] = [];
    for (let q = 0; q < 3; q++) {
      const start = 3 * Number(mesh.indices[i + q]);
      corners.push(
        Math.fround(Number(mesh.positions[start]) - shift[0]),
        Number(mesh.positions[start + 1]),
        Math.fround(Number(mesh.positions[start + 2]) - shift[1]),
      );
    }
    results.push(corners.join(","));
  }
  return results.sort();
}
/** @param source - Live issuance. @param owner - Exact land/site owner.
 * @param part - Route material or actual soil. @returns A detached stream pair. */
function get(source: RoadSource, owner: DurableId, part: "ground" | "path") {
  const pair = source.surface(owner, part);
  if (pair.kind !== "Surface") throw Error(pair.reason);
  return pair;
}
it.each(samples)(
  "reads both real owners and the measured road mouth through cold recovery, seed $seed",
  async (profile) => {
    const { scope, journal, cold, kit, oracle, request, source, saved } = await fixture(profile);
    expect(source.mouth).toEqual(oracle.mouth);
    expect(source.pitch).toBe(pitch);
    expect(source.origin).toEqual(
      oracle.cell.map((i) => ((i + 0.5) * frontier.frontierSide - 23 / 2) * pitch),
    );
    expect(roadSourceCurrent(source, journal, kit)).toBe(true);
    expect(roadSourceCurrent({ ...source }, journal, kit)).toBe(false);
    const recovery = cold();
    const again = await openRoadSource(recovery, kit, scope, signal);
    if (again.kind !== "Ready") throw Error(again.reason);
    expect(again.source.survey).toEqual(source.survey);
    expect(roadSourceCurrent(source, recovery, kit)).toBe(false);
    expect(roadSourceCurrent(again.source, recovery, kit)).toBe(true);
    for (const [owner, original] of [
      [source.landId, oracle.land],
      [source.owner, oracle.retained],
    ] as const) {
      const land = get(again.source, owner, "ground"),
        route = get(again.source, owner, "path");
      const exterior = owner === source.landId;
      const delta: site.Cell = exterior ? [0, 0] : source.origin;
      for (const part of [land, route]) {
        expect(part.origin).toEqual(exterior ? source.origin : [0, 0]);
        expect(part.frame).toBe(exterior ? source.frame : siteFrame);
        expect(part.geometry.positions.buffer).not.toBe(part.collision.positions.buffer);
        expect(triangles(part.collision)).toEqual(triangles(part.geometry));
      }
      const all = [...triangles(land.geometry, delta), ...triangles(route.geometry, delta)].sort();
      expect(all).toEqual(triangles(original.geometry));
      const native = new Set(triangles(original.collision));
      expect(all.every((t) => native.has(t))).toBe(true);
    }
    const footing = again.source.bearing(request);
    const expected = extractBearingSource(
      { ...request, frame: oracle.frame, foundationId: oracle.land.id },
      oracle.land,
    );
    if (footing.kind !== "Patch" || expected.kind !== "Patch") throw Error("Missing genuine soil");
    for (const stream of ["geometry", "collision"] as const)
      expect(triangles(footing.foundation[stream])).toEqual(triangles(expected.foundation[stream]));
    // A horizontal stop map is not the proof. Measure the old 50‰ deck's real
    // cap against the new reader's soil. Then tilt the ground about its centre
    // in a second accepted World, keeping selectors and the road mouth unchanged.
    const deck = {
      id: request.deckId,
      ...buildPlanarRoadDeck({
        frame: source.frame,
        fromMm: oracle.mm(-15000, 5500, 0),
        toMm: oracle.mm(15000, 7000, 0),
        widthMm: 2500,
        thicknessMm: 500,
      }),
    };
    const column = buildRoadBearing(request);
    const contact = (foundation: typeof footing.foundation) =>
      verifyRoadBearing(request, column, { deck, foundation, clearances: [] });
    expect(contact(footing.foundation)).toMatchObject({
      kind: "Verified",
      foundation: source.landId,
      footprintMm2: 2500000,
    });
    const changed = await retain(profile, 0.125);
    const sloping = await openRoadSource(changed.cold(), kit, scope, signal);
    if (sloping.kind !== "Ready") throw Error(sloping.reason);
    expect(sloping.source.mouth).toEqual(source.mouth);
    expect(sloping.source.survey).not.toBe(source.survey);
    const bed = sloping.source.bearing(request);
    if (bed.kind !== "Patch") throw Error("Lost sloping soil");
    expect(contact(bed.foundation)).toMatchObject({ kind: "Rejected", reason: "Intrusion" });
    expect(journal.captureRootCheckpoint()).toEqual(saved);
    expect(recovery.captureRootCheckpoint()).toEqual(saved);
  },
  25000,
);

// Check actual command-owned geography. A gate with a syntactically plausible
// port but an explicit zero paint has no right to materialize any signed block.
it("declines an unpainted rim or foreign selector before either geometry build", async () => {
  const { scope, journal, kit } = await fixture(samples[0]);
  const root = {
    world: id("ridge"),
    timeline: id("era"),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(809678321),
  };
  const closed = new WorldJournal(root);
  const host = await siteGeneration(closed, undefined, { installation: kit });
  const draft = siteDraft(root, {
    size: 17,
    cellSize: 4.625,
    relief: 0,
    style: { hue: 96, period: 0.54, richness: 0.48 },
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    items: [],
    links: [],
    samples: [{ layer: "road", at: [10, 0], value: 0 }],
  });
  const result = await host.handle(canonicalJson(draft), signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const empty = scopeFor(closed, [1, -1], "road:10:0:0:-1");
  const before = closed.captureRootCheckpoint();
  const signed = vi.spyOn(frontier, "buildFrontierBlock"),
    original = vi.spyOn(site, "buildSiteGeometry");
  try {
    await expect(openRoadSource(closed, kit, empty, signal)).resolves.toEqual({
      kind: "Rejected",
      reason: "Port",
    });
    for (const change of [
      { world: id("other") },
      { timeline: id("elsewhere") },
      { catalog: "a".repeat(64) },
      { owner: id("wrong") },
      { sourceRevision: 0 },
      { sourceRevision: 2 },
    ]) {
      await expect(openRoadSource(journal, kit, { ...scope, ...change }, signal)).resolves.toEqual({
        kind: "Rejected",
        reason: "Scope",
      });
    }
    for (const cell of [
      [-2, 1],
      [0, 1],
      [2 ** 30, -(2 ** 30)],
    ] as const) {
      await expect(openRoadSource(journal, kit, { ...scope, cell }, signal)).resolves.toEqual({
        kind: "Rejected",
        reason: "Port",
      });
    }
    await expect(
      openRoadSource(journal, await installSiteProviders([]), scope, signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Scope" });
    await expect(
      openRoadSource(journal, kit, { ...scope, port: empty.port }, signal),
    ).resolves.toEqual({ kind: "Rejected", reason: "Port" });
    expect(signed).not.toHaveBeenCalled();
    expect(original).not.toHaveBeenCalled();
    expect(closed.captureRootCheckpoint()).toEqual(before);
  } finally {
    signed.mockRestore();
    original.mockRestore();
  }
});

it("meters transfers and physical searches together; no mutable output becomes authority", async () => {
  const { journal, scope, kit, request, source } = await fixture(samples[1]);
  expect(roadSourceCurrent(source, journal, await installSiteProviders([habitatSitePack]))).toBe(
    false,
  );
  const route = get(source, source.owner, "path");
  const baseline = triangles(route.geometry);
  route.geometry.positions.fill(407);
  route.collision.indices.fill(0);
  const repeated = get(source, source.owner, "path");
  expect(triangles(repeated.geometry)).toEqual(baseline);
  expect(triangles(repeated.collision)).toEqual(baseline);
  const land = source.bearing(request);
  if (land.kind !== "Patch") throw Error(land.reason);
  land.foundation.geometry.positions.fill(3);
  const fresh = source.bearing(request);
  if (fresh.kind !== "Patch") throw Error(fresh.reason);
  expect(triangles(fresh.foundation.geometry)).toEqual(triangles(fresh.foundation.collision));
  expect(source.bearing({ ...request, foundationId: source.owner })).toEqual({
    kind: "Rejected",
    reason: "Scope",
  });
  expect(source.bearing({ ...request, frame: siteFrame })).toEqual({
    kind: "Rejected",
    reason: "Scope",
  });
  expect(Object.isFrozen(source.mouth.retainedRim[0])).toBe(true);
  const exhausted = { kind: "Rejected", reason: "BudgetExceeded" };
  const invalid = [
    { maxBytes: 4096 },
    { maxBytes: 8 * 1024 * 1024 },
    { maxLookups: 0 },
    { maxLookups: 65 },
  ];
  for (const budget of invalid)
    await expect(openRoadSource(journal, kit, scope, signal, budget)).resolves.toEqual(exhausted);
  const limited = await openRoadSource(journal, kit, scope, signal, { maxLookups: 3 });
  if (limited.kind !== "Ready") throw Error(limited.reason);
  const read = limited.source;
  expect(read.survey).toBe(source.survey);
  expect(read.surface(id("unknown"), "path")).toEqual({ kind: "Rejected", reason: "Scope" });
  expect(read.bearing(request).kind).toBe("Patch");
  expect(read.surface(source.owner, "ground").kind).toBe("Surface");
  expect(read.bearing(request)).toEqual(exhausted);
  expect(read.surface(source.owner, "ground")).toEqual(exhausted);
  const short = await openRoadSource(journal, kit, scope, signal, {
    maxBytes: Math.ceil(source.bytes * 1.2),
  });
  if (short.kind !== "Ready") throw Error(short.reason);
  let copies = 0;
  while (copies < 64 && short.source.surface(source.owner, "ground").kind === "Surface") copies++;
  expect(copies).toBeGreaterThan(0);
  expect(copies).toBeLessThan(63);
  expect(short.source.surface(source.owner, "ground")).toEqual(exhausted);
});

it("requires the original birth after an unrelated commit and fences a changed head mid-read", async () => {
  const { journal, source, kit, scope, request } = await fixture(samples[0]);
  const staged = await openRoadSource(journal, kit, scope, signal, {
    pause: async () => {
      await placeForeignBody(
        journal,
        siteContext.continuity,
        id("hangar"),
        id("airdock"),
        [330, 0, 330],
        [6, 5, 3],
      );
    },
  });
  expect(staged).toEqual({ kind: "Rejected", reason: "Stale" });
  expect(roadSourceCurrent(source, journal, kit)).toBe(false);
  expect(source.surface(source.owner, "path")).toEqual({ kind: "Rejected", reason: "Stale" });
  expect(source.bearing(request)).toEqual({ kind: "Rejected", reason: "Scope" });
  const saved = journal.captureRootCheckpoint();
  expect(saved.head.revision).toBe(scope.sourceRevision + 1);
  const next = WorldJournal.recover(
    { ...saved.head, revision: 0, nextSequence: 1, commandCursor: 0 },
    saved,
  );
  await expect(
    openRoadSource(next, kit, { ...scope, sourceRevision: next.head().revision }, signal),
  ).resolves.toEqual({ kind: "Rejected", reason: "Scope" });
  const controller = new AbortController();
  const result = await openRoadSource(next, kit, scope, controller.signal);
  if (result.kind !== "Ready") throw Error(result.reason);
  expect(result.source.survey).toBe(source.survey);
  expect(roadSourceCurrent(result.source, next, kit)).toBe(true);
  controller.abort();
  expect(roadSourceCurrent(result.source, next, kit)).toBe(false);
  expect(result.source.surface(source.owner, "path")).toEqual({
    kind: "Rejected",
    reason: "Stale",
  });
  expect(next.captureRootCheckpoint()).toEqual(saved);
});

it("does not overlook a separately occupied owner in either inspected frame", async () => {
  const { cold, scope, source, kit } = await fixture(samples[1]);
  for (const frame of [siteFrame, source.frame]) {
    const live = cold();
    await placeForeignBody(
      live,
      siteContext.continuity,
      id("reserve"),
      frame,
      [360, 0, -190],
      [4, 6, 2],
    );
    const saved = live.captureRootCheckpoint();
    await expect(openRoadSource(live, kit, scope, signal)).resolves.toEqual({
      kind: "Rejected",
      reason: "Occupied",
    });
    expect(live.captureRootCheckpoint()).toEqual(saved);
  }
});

it("does not let a mobile selector change pages or altered native triangles pass as visible ones", async () => {
  const { scope, kit, journal, source, saved } = await fixture(samples[0]);
  const cell: [number, number] = [...scope.cell];
  const pending = openRoadSource(journal, kit, { ...scope, cell }, signal);
  cell[0] += 2;
  const issued = await pending;
  if (issued.kind !== "Ready") throw Error(issued.reason);
  expect(issued.source.survey).toBe(source.survey);
  expect(issued.source.cell).toEqual(scope.cell);
  const actual = physical.readSiteSurfaces;
  const observer = vi.spyOn(physical, "readSiteSurfaces").mockImplementation(async (...args) => {
    const result = await actual(...args);
    // Preserve every face, index, visible vertex and owner. Only one actual
    // contact corner moves; no admission step may refill it from the draw.
    const contact = result?.contacts.find((c) => c.owner === null);
    if (!contact) throw Error("Missing surveyed rigid faces");
    const y = 3 * Number(contact.indices[0]) + 1;
    contact.positions[y] = Number(contact.positions[y]) + 0.125;
    return result;
  });
  try {
    await expect(openRoadSource(journal, kit, scope, signal)).resolves.toEqual({
      kind: "Rejected",
      reason: "Physical",
    });
    expect(observer).toHaveBeenCalledTimes(1);
  } finally {
    observer.mockRestore();
  }
  const controller = new AbortController();
  await expect(
    openRoadSource(journal, kit, scope, controller.signal, {
      pause: () => {
        controller.abort();
        return Promise.resolve();
      },
    }),
  ).rejects.toMatchObject({ name: "AbortError" });
  expect(journal.captureRootCheckpoint()).toEqual(saved);
});

it("measures held-out supports through the shared crop budget without copying entire pages", async () => {
  const { journal, cold, kit, oracle, source, scope } = await fixture({ seed: 97_444_801, yaw: 2 });
  const profile = {
    frame: source.frame,
    deckId: id("metered-deck"),
    foundationId: source.landId,
    start: oracle.mm(-15000, 5000, 0),
    end: oracle.mm(15000, 6500, 0),
    widthMm: 1000,
    windows: [
      { firstMm: 2500, lastMm: 5000 },
      { firstMm: 25000, lastMm: 27500 },
    ],
    cap: 4,
    lengthMm: 2500,
  };
  const identify = (ordinal: number) => ({ id: id("metered:" + String(ordinal)), cost: ordinal });
  expect(measureRoadSourceOffers({ ...source }, profile, identify)).toEqual({ kind: "Stale" });
  expect(
    measureRoadSourceOffers(source, { ...profile, foundationId: source.owner }, identify),
  ).toEqual({
    kind: "Invalid",
  });

  const restored = cold();
  const fresh = await openRoadSource(restored, kit, scope, signal, { maxLookups: 3 });
  if (fresh.kind !== "Ready") throw Error(fresh.reason);
  const result = measureRoadSourceOffers(fresh.source, profile, identify);
  expect(result).toMatchObject({ kind: "Measured", tested: 2, truncated: false });
  if (result.kind !== "Measured") throw Error(result.kind);
  expect(result.candidates.map(({ request }) => request.groundMm)).toEqual([1000, 625]);
  expect(fresh.source.surface(source.owner, "path").kind).toBe("Surface");
  expect(fresh.source.surface(source.owner, "path")).toEqual({
    kind: "Rejected",
    reason: "BudgetExceeded",
  });

  const limited = await openRoadSource(journal, kit, scope, signal, { maxLookups: 1 });
  if (limited.kind !== "Ready") throw Error(limited.reason);
  // Even a physically valid first crop cannot escape a failed second lookup.
  expect(measureRoadSourceOffers(limited.source, profile, identify)).toEqual({
    kind: "BudgetExceeded",
  });

  const controller = new AbortController();
  const expired = await openRoadSource(journal, kit, scope, controller.signal, { maxLookups: 2 });
  if (expired.kind !== "Ready") throw Error(expired.reason);
  expect(
    measureRoadSourceOffers(expired.source, profile, (ordinal) => {
      if (ordinal === 1) controller.abort();
      return identify(ordinal);
    }),
  ).toEqual({ kind: "Stale" });
});
