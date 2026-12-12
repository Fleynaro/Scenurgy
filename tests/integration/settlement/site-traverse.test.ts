import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  districtSitePack,
  traverseSitePack,
  installSiteProviders,
  restoreSite,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";
import { expect, it } from "vitest";
import {
  solveSite,
  verifySite,
  observeRiverSpans,
  type SiteRequest,
  type SiteItem,
  type SiteSketch,
  type SitePlan,
} from "@scenurgy/settlement-pack";
const n = 19;
const region = Array.from({ length: n * n }, (_, i) => i).filter(
  (i) => i % n >= 4 && i % n < 15 && i >= 4 * n && i < 15 * n,
);
const style = { period: 0.32, richness: 0.4, hue: 53 };
const parcel = (id: string): SiteItem => ({
  id,
  form: "stall",
  width: 1,
  depth: 1,
  style,
  floors: 1,
  entrance: true,
  support: "land",
});
const travel = (from: string, to: string) => ({
  kind: "connect" as const,
  from,
  to,
  distance: 1,
  via: "serpentine",
});
const r: SiteRequest = {
  size: n,
  cellSize: 3,
  seed: 5,
  style,
  relief: 1,
  vegetation: 0.45,
  rivers: 1,
  lakes: 0,
  features: [{ id: "serpentine", kind: "river", allowedCells: region, crossing: true }],
  items: [parcel("oven"), parcel("fruit"), parcel("tool")],
  samples: [],
  links: [travel("oven", "fruit"), travel("tool", "oven")],
};
const sketch: SiteSketch = {
  size: n,
  cellSize: 3,
  style,
  relief: 1,
  vegetation: 0.45,
  rivers: 0,
  lakes: 0,
  samples: [],
  features: [{ id: "serpentine", kind: "river", zones: ["reach"], crossing: true }],
  zones: [
    {
      id: "reach",
      vertices: [
        [4, 4],
        [15, 4],
        [15, 15],
        [4, 15],
      ],
    },
  ],
  items: [
    { id: "oven", form: "trade" },
    { id: "fruit", form: "trade" },
    { id: "tool", form: "trade" },
  ],
  links: r.links,
};

/** @param plan - Cold road/water flags. @param end - Measured shore bearing.
 * @returns Uninterrupted dry approaches, independently reconstructed without
 * the provider graph. These fixtures have one body of water, so forbidding
 * every wet cell is strictly sufficient here, not a general solver policy. */
function shore(plan: SitePlan, end: readonly [number, number]) {
  const roads = new Set([end[0] + end[1] * plan.size]);
  for (const at of roads) {
    const neighbours = [at - plan.size, at + plan.size];
    if (at % plan.size) neighbours.push(at - 1);
    if (at % plan.size < plan.size - 1) neighbours.push(at + 1);
    for (const next of neighbours) {
      const tile = plan.tiles[next];
      if (tile?.road && !tile.water) roads.add(next);
    }
  }
  return roads;
}

/** @param request - All expanded pairs. @param plan - One solved station grid.
 * @returns Actual channel station after all fronts reached opposite bearings. */
function proof(request: SiteRequest, plan: SitePlan) {
  const span = observeRiverSpans(request, plan)?.get("serpentine");
  const start = span?.stations[0],
    end = span?.stations.at(-1);
  if (!span || !start || !end) throw Error("Missing supported crossing");
  const a = shore(plan, start),
    b = shore(plan, end);
  const doors = new Map<string, number>();
  for (const p of plan.placed) {
    const normal = ([plan.size, 1, -plan.size, -1] as const)[p.turn];
    doors.set(p.id, p.at[0] + p.at[1] * plan.size + (normal * (p.depth + 1)) / 2);
  }
  const pairs = request.links.filter((l) => l.via === "serpentine");
  expect(span.routes).toBe(pairs.length);
  expect(pairs.length).toBeGreaterThan(0);
  for (const pair of pairs) {
    const left = doors.get(pair.from) ?? -1,
      right = doors.get(pair.to) ?? -1;
    expect((a.has(left) && b.has(right)) || (a.has(right) && b.has(left))).toBe(true);
    expect(a.has(left) && b.has(left)).toBe(false);
    expect(a.has(right) && b.has(right)).toBe(false);
  }
  return span;
}

it("conditions real placement and routing on a single shared span, independently of chosen banks or lettering", () => {
  const decks = new Set<string>();
  const masks = new Set<string>();
  for (let seed = 0; seed < 72; seed++) {
    const request = { ...r, seed };
    const result = solveSite(request);
    if (result.kind !== "Witness") throw Error(String(seed) + " " + result.detail);
    const { plan } = result;
    expect(verifySite(request, plan)).toBe(true);
    const span = proof(request, plan);
    decks.add(String(span.channel));
    masks.add(span.stations[0]?.[0] === span.stations[1]?.[0] ? "south" : "east");
    expect(plan.rivers[0]).toContainEqual(span.channel);
    expect(span.stations.every(([x, z]) => region.includes(x + z * n))).toBe(true);
    if (seed < 3) expect(solveSite(request)).toEqual(result);
  }
  expect(decks.size).toBeGreaterThan(24);
  expect(masks.size).toBe(2);
});

it("never upgrades an ordinary independent road, a disjoint deck or a wrong feature into evidence for a crossing route", () => {
  const ordinary = {
    ...r,
    links: r.links.map(({ from, to }) => ({ from, to, kind: "connect" as const, distance: 1 })),
  };
  const weak = solveSite(ordinary);
  if (weak.kind !== "Witness") throw Error("Missing independent case");
  expect(verifySite(ordinary, weak.plan)).toBe(true);
  expect(observeRiverSpans(ordinary, weak.plan)?.has("serpentine")).toBe(true);
  expect(verifySite(r, weak.plan)).toBe(false);
  const result = solveSite(r);
  if (result.kind !== "Witness") throw Error("Missing conditioned case");
  const span = proof(r, result.plan);
  const reserved = new Set(span.stations.map(([x, z]) => x + z * n));
  const disconnected = {
    ...result.plan,
    tiles: result.plan.tiles.map((tile, i) =>
      reserved.has(i) ? tile : { ...tile, road: false, bridge: false },
    ),
  };
  expect(observeRiverSpans(ordinary, disconnected)?.has("serpentine")).toBe(true);
  expect(observeRiverSpans(r, disconnected)).toBeUndefined();
  expect(verifySite(r, disconnected)).toBe(false);
  for (const bad of [
    { via: "other" },
    { kind: "near" as const },
    { distance: 2 },
    { to: "oven" },
  ]) {
    const request = { ...r, links: [{ ...travel("oven", "fruit"), ...bad }] };
    expect(solveSite(request)).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
    expect(verifySite(request, result.plan)).toBe(false);
    expect(observeRiverSpans(request, result.plan)).toBeUndefined();
  }
});

it("rejects incompatible cycles before terrain sampling without treating a cancelled or bounded search as proof", () => {
  const cycle = { ...r, links: [...r.links, travel("fruit", "tool")] };
  const denied = solveSite(cycle, { maxWork: 32 });
  if (denied.kind !== "Unresolved")
    throw Error("Odd cycle cannot satisfy opposite-bank obligations");
  expect(denied.reason).toBe("RejectedAssignment");
  expect(denied.detail).toContain("serpentine");
  const stop = new AbortController();
  stop.abort();
  expect(solveSite(cycle, { signal: stop.signal })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
    detail: "Site search cancelled",
  });
  expect(solveSite(cycle, { maxWork: 0 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  expect(solveSite(r, { maxWork: 0 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
});

it("expands an unpinned population to genuine shared approaches and reconstructs the original scoped grant", async () => {
  const kit = await installSiteProviders([districtSitePack, traverseSitePack]);
  const head = {
    world: parseDurableId("traverse:west", ""),
    timeline: parseDurableId("traverse:start", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(718),
    catalog: kit.metadata.lock,
  };
  const delegated: SiteSketch = {
    ...sketch,
    items: [
      { id: "outpost", form: "rest", amount: [3, 3] },
      { id: "bell", form: "light" },
    ],
    links: [travel("outpost", "bell")],
  };
  const cmd = canonicalJson(siteDraft(head, delegated));
  expect(cmd).toContain("traverse:via");
  expect(cmd).not.toContain("site:at");
  const world = new WorldJournal(head);
  const operation = await siteGeneration(world, undefined, { installation: kit });
  const result = await operation.handle(cmd, new AbortController().signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const cold = WorldJournal.recover(head, structuredClone(world.captureRootCheckpoint()));
  const next = await installSiteProviders([traverseSitePack, districtSitePack]);
  expect(next.metadata.lock).toBe(kit.metadata.lock);
  const { request, plan } = await restoreSite(cold, undefined, next);
  expect(proof(request, plan).routes).toBe(3);
  expect(request.links.filter((l) => l.via === "serpentine").map((l) => l.to)).toEqual([
    "bell",
    "bell",
    "bell",
  ]);
  expect(cold.head()).toMatchObject({ revision: 1, commandCursor: 1 });
  const previous = await installSiteProviders([districtSitePack]);
  expect(previous.metadata.lock).not.toBe(kit.metadata.lock);
  const older = { ...head, catalog: previous.metadata.lock };
  const retained = new WorldJournal(older);
  const oldHost = await siteGeneration(retained, undefined, { installation: previous });
  await expect(
    oldHost.handle(canonicalJson(siteDraft(older, delegated)), new AbortController().signal),
  ).rejects.toThrow();
  expect(retained.head()).toMatchObject({ revision: 0, commandCursor: 0 });
});

it("will not silently weaken a direct sketch when a crossing declaration is absent or belongs to a different role", async () => {
  const kit = await installSiteProviders([districtSitePack, traverseSitePack]);
  const head = {
    world: parseDurableId("test:up", ""),
    timeline: parseDurableId("test:one", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(7234),
    catalog: kit.metadata.lock,
  };
  for (const features of [
    [],
    [{ id: "serpentine", kind: "river" as const, zones: ["reach"] }],
    [{ id: "other", kind: "river" as const, crossing: true as const, zones: ["reach"] }],
  ]) {
    expect(() => siteDraft(head, { ...sketch, features })).toThrow(/declared/);
  }
});
it("can follow one pair over two differently named rivers, verifying each set of approaches in the presence of the other", () => {
  for (let seed = 40; seed < 56; seed++) {
    const request: SiteRequest = {
      ...r,
      seed,
      rivers: 2,
      features: [
        ...(r.features ?? []),
        { id: "rook", kind: "river", allowedCells: region, crossing: true },
      ],
      links: [travel("oven", "fruit"), { ...travel("oven", "fruit"), via: "rook" }],
    };
    const s = solveSite(request);
    if (s.kind !== "Witness") throw Error("Two rivers " + String(seed) + ": " + s.detail);
    expect(verifySite(request, s.plan)).toBe(true);
    const spans = observeRiverSpans(request, s.plan);
    const first = spans?.get("serpentine"),
      second = spans?.get("rook");
    if (!first || !second) throw Error("Lost a named span");
    expect(first.routes).toBe(1);
    expect(second.routes).toBe(1);
    expect(s.plan.rivers[0]).toContainEqual(first.channel);
    expect(s.plan.rivers[1]).toContainEqual(second.channel);
    expect(first.channel).not.toEqual(second.channel);
    // Both streams separate this pair, so a dry-only approach test
    // would spuriously reject every route. A deck on just one stream
    // nevertheless cannot discharge both named predicates.
    const [x, z] = second.channel;
    const without = {
      ...s.plan,
      tiles: s.plan.tiles.map((t, i) =>
        i === x + z * n ? { ...t, road: false, bridge: false } : t,
      ),
    };
    expect(observeRiverSpans(request, without)).toBeUndefined();
    expect(verifySite(request, without)).toBe(false);
  }
});
