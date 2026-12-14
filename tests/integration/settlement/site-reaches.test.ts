import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { excursion, front, pavedFront, route as itinerary } from "./site-footpath";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  buildSiteGeometry,
  parcelCells,
  contradictoryCrossing,
  observeRiverSpans,
  preservesSite,
  defaultSiteStock,
  solveSite,
  verifySite,
  type Cell,
  type SiteCrossing,
  type SiteItem,
  type SiteRequest,
  type SiteSample,
  type SitePlan,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  installSiteProviders,
  siteDraft,
  siteGeneration,
} from "@scenurgy/settlement-pack/specialists";

const n = 27,
  mid = 13;
const style = { period: 0.39, richness: 0.46, hue: 13 };
const index = ([x, z]: Cell) => z * n + x;
const course = "gorge";
const route = (from: string, to: string, via: string) => ({
  kind: "connect" as const,
  distance: 1,
  from,
  to,
  via,
});
/** @param turn - Transpose all masks, fixed roles and paint.
 * @returns A through-course constrained by two dry sides, with no road between
 * the upstream and downstream neighbourhoods. A shared bridge cannot serve both. */
function basin(turn = false) {
  const orient = (x: number, z: number): Cell => (turn ? [z, x] : [x, z]);
  const samples: SiteSample[] = [];
  for (let t = 0; t < n; t++) {
    for (const x of [mid - 1, mid + 1])
      samples.push({ at: orient(x, t), layer: "water", value: 0 });
    samples.push({ at: orient(t, mid), layer: "road", value: 0 });
  }
  const reach = (id: string, ...rows: number[]): SiteCrossing => ({
    id,
    river: course,
    allowedCells: rows
      .flatMap((z) => [mid - 1, mid, mid + 1].map((x) => index(orient(x, z))))
      .sort((a, b) => a - b),
  });
  const base: SiteRequest = {
    size: n,
    seed: 803152,
    cellSize: 3,
    style,
    relief: 0,
    vegetation: 0,
    items: [],
    links: [],
    rivers: 1,
    lakes: 0,
    samples,
    features: [{ id: course, kind: "river" }],
  };
  const owner = (id: string, x: number, z: number): SiteItem => ({
    id,
    pin: orient(x, z),
    form: "stall",
    width: 1,
    depth: 1,
    entrance: true,
    floors: 1,
    support: "land",
    style,
  });
  const trips: SiteRequest = {
    ...base,
    items: [owner("loom", 5, 6), owner("fold", 21, 6), owner("toll", 5, 20), owner("hide", 21, 20)],
    crossings: [reach("arch", 5, 6, 7), reach("beam", 19, 20, 21)],
    links: [route("loom", "fold", "arch"), route("hide", "toll", "beam")],
  };
  return { base, reach, orient, trips };
}
/** @param r - Complete request. @returns A verified plan after portable wire round-trip. */
function survey(r: SiteRequest) {
  const result = solveSite(r);
  if (result.kind !== "Witness") throw Error(canonicalJson(result));
  const plan = structuredClone(result.plan);
  expect(verifySite(r, plan)).toBe(true);
  return plan;
}
it.each([false, true])("keeps independent approaches to one river (transpose=%s)", (turn) => {
  const { trips, orient, reach } = basin(turn);
  const plan = survey(trips);
  expect(plan.rivers).toHaveLength(1);
  const spans = observeRiverSpans(trips, plan);
  expect(spans?.size).toBe(2);
  for (const [id, rows] of [
    ["arch", [5, 6, 7]],
    ["beam", [19, 20, 21]],
  ] as const) {
    const span = spans?.get(id);
    if (!span) throw Error("Missing " + id);
    expect(span).toMatchObject({ river: course, routes: 1 });
    const row = span.channel[turn ? 0 : 1];
    expect(rows).toContain(row);
    expect(span.stations).toEqual([mid - 1, mid, mid + 1].map((x) => orient(x, row)));
    expect(plan.rivers[0]).toContainEqual(span.channel);
  }
  expect(
    survey({
      ...trips,
      items: [...trips.items].reverse(),
      links: [...trips.links].reverse(),
      crossings: [...(trips.crossings ?? [])].reverse(),
    }),
  ).toEqual(plan);
  const [a, b] = plan.crossings ?? [];
  if (!a || !b) throw Error("No claimed spans");
  // A detached new request can move one reach without borrowing the other.
  // A finish-only revision changes neither transport binding.
  const changed = a.start[turn ? 0 : 1] === 5 ? 7 : 5;
  expect(
    survey({
      ...trips,
      crossings: [reach("arch", changed), reach("beam", 19, 20, 21)],
    }).crossings,
  ).toEqual([{ ...a, start: orient(mid - 1, changed), end: orient(mid + 1, changed) }, b]);
  expect(survey({ ...trips, style: { ...style, hue: 175 } }).crossings).toEqual([a, b]);
  // Both original roads still physically exist. Swap only their users or
  // endpoints and keep the broad masks: no dry approach reaches the other pair.
  const broad = {
    ...trips,
    crossings: [reach("arch", 5, 6, 7, 19, 20, 21), reach("beam", 5, 6, 7, 19, 20, 21)],
  };
  expect(verifySite(broad, plan)).toBe(true);
  const wrong = { ...broad, links: [route("loom", "fold", "beam"), route("hide", "toll", "arch")] };
  expect(verifySite(wrong, plan)).toBe(false);
  const { crossings, ...missing } = plan;
  expect(crossings).toHaveLength(2);
  for (const bad of [
    missing,
    { ...plan, crossings: [a] },
    { ...plan, crossings: [a, { ...b, river: "other" }] },
    { ...plan, crossings: [a, { ...b, id: a.id }] },
    {
      ...plan,
      crossings: [
        { ...a, start: b.start, end: b.end },
        { ...b, start: a.start, end: a.end },
      ],
    },
    { ...plan, crossings: [a, { ...b, start: a.start, end: a.end }] },
    { ...plan, crossings: [a, { ...b, start: b.end, end: b.start }] },
    {
      ...plan,
      tiles: plan.tiles.map((tile, i) => (i === index(b.end) ? { ...tile, road: false } : tile)),
    },
  ]) {
    expect(observeRiverSpans(broad, bad)).toBeUndefined();
    expect(verifySite(broad, bad)).toBe(false);
  }
  const observed = { plan, blocked: [] };
  expect(solveSite(broad, { observation: observed })).toMatchObject({ kind: "Witness", plan });
  expect(preservesSite(broad, { ...plan, crossings: [b, a] }, observed, defaultSiteStock)).toBe(
    false,
  );
});
it("backtracks off the first painted deck when another obligation has only that span", () => {
  const { base, reach, orient } = basin();
  const samples = [...base.samples, { at: orient(mid, 6), layer: "road" as const, value: 1 }];
  const flexible = reach("free", 6, 20);
  const r = { ...base, samples, crossings: [flexible] };
  expect(survey(r).crossings?.[0]?.start).toEqual(orient(mid - 1, 6));
  const tight = reach("tight", 6),
    pair = { ...r, crossings: [flexible, tight] };
  const plan = survey(pair);
  expect(plan.crossings?.map((c) => c.start)).toEqual([orient(mid - 1, 20), orient(mid - 1, 6)]);
  expect(plan.tiles.filter((t) => t.bridge)).toHaveLength(2);
  // Both scopes permit the upper deck, but one physical support set
  // cannot satisfy both names even when neither has required approach users.
  const broad = { ...r, crossings: [flexible, { ...flexible, id: "tight" }] };
  const [a, b] = plan.crossings ?? [];
  if (!a || !b) throw Error("Lost choices");
  expect(verifySite(broad, plan)).toBe(true);
  const duplicate = { ...plan, crossings: [a, { ...a, id: b.id }] };
  expect(observeRiverSpans(broad, duplicate)).toBeUndefined();
  const impossible = { ...r, crossings: [{ ...tight, id: "free" }, tight] };
  expect(solveSite(impossible)).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
  expect(solveSite(impossible, { maxWork: 1 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  const signal = AbortSignal.abort();
  expect(solveSite(pair, { signal })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
    detail: "Site search cancelled",
  });
});
it("rejects odd cycles across different bridges on one river and malformed names before routing", () => {
  const { trips, reach } = basin();
  const cycle = {
    ...trips,
    crossings: [reach("a", 6), reach("b", 8), reach("c", 19)],
    links: [route("loom", "fold", "a"), route("fold", "hide", "b"), route("hide", "loom", "c")],
  };
  expect(contradictoryCrossing(cycle)).toBe(course);
  expect(solveSite(cycle, { maxWork: 32 })).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  for (const crossings of [
    [],
    [reach(course, 6)],
    [reach("a", 6), reach("a", 9)],
    [{ ...reach("f", 6), river: "other" }],
    [{ ...reach("f", 6), allowedCells: [1, 1, 2] }],
    Array.from({ length: 17 }, (_, i) => reach("test" + String(i), 6)),
  ])
    expect(solveSite({ ...trips, links: [], crossings })).toMatchObject({
      kind: "Unresolved",
      reason: "Unsupported",
    });
});
it("keeps the legacy one-deck contract byte-free and refuses unsolicited claims before a World write", async () => {
  const kit = await installSiteProviders([districtSitePack]);
  const root = {
    world: parseDurableId("walk:main", ""),
    timeline: parseDurableId("walk:time", ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(53923),
    catalog: kit.metadata.lock,
  };
  const writer = new WorldJournal(root);
  const cmd = siteDraft(root, {
    size: 19,
    cellSize: 3,
    style,
    relief: 0,
    vegetation: 0,
    rivers: 0,
    lakes: 0,
    samples: [],
    links: [],
    items: [{ id: "kiosk", form: "trade" }],
    features: [{ id: course, kind: "river", zones: ["bank"], crossing: true }],
    zones: [
      {
        id: "bank",
        vertices: [
          [3, 3],
          [16, 3],
          [16, 16],
          [3, 16],
        ],
      },
    ],
  });
  let sent = 0;
  const host = await siteGeneration(
    writer,
    (request) => {
      const actual = solveSite(request, { stock: kit.stock });
      if (actual.kind !== "Witness") return Promise.resolve(actual);
      expect(actual.plan).not.toHaveProperty("crossings");
      const span = observeRiverSpans(request, actual.plan)?.get(course);
      const start = span?.stations[0],
        end = span?.stations.at(-1);
      if (!start || !end) throw Error("No measured legacy deck");
      const plan: SitePlan = {
        ...actual.plan,
        crossings: [{ id: "extra", river: course, start, end }],
      };
      sent++;
      return Promise.resolve({ ...actual, plan });
    },
    { installation: kit },
  );
  const before = writer.read();
  expect(await host.handle(canonicalJson(cmd), new AbortController().signal)).toMatchObject({
    kind: "Unresolved",
  });
  expect(sent).toBeGreaterThan(0);
  expect(writer.read()).toBe(before);
  expect(writer.head().revision).toBe(0);
  expect(writer.batches(undefined, 10)).toEqual([]);
});
it("walks each nominated deck end to end between its own native door aprons", async () => {
  const { trips } = basin();
  const { stock } = await installSiteProviders([siteBuildings]);
  const form = "built:Dwelling";
  const recipe = stock.form(form);
  if (!recipe) throw Error("Missing actual residential provider");
  const cellSize = 4.125;
  const request: SiteRequest = {
    ...trips,
    cellSize,
    items: trips.items.map((item) => ({ ...item, form, ...parcelCells(recipe, cellSize) })),
  };
  const result = solveSite(request, { stock });
  if (result.kind !== "Witness") throw Error(canonicalJson(result));
  const plan = structuredClone(result.plan);
  expect(verifySite(request, plan, stock)).toBe(true);
  const spans = observeRiverSpans(request, plan);
  const mesh = buildSiteGeometry(plan, "near", 0, plan.size, undefined, stock);
  const signal = new AbortController().signal;
  const surfaces = await readSiteSurfaces(mesh, plan, signal);
  if (!surfaces) throw Error("Missing collision evidence");
  const access = (id: string) => {
    const p = plan.placed.find((o) => o.id === id);
    if (!p) throw Error("No doorway");
    return front(p);
  };
  const visited = new Set<number>();
  for (const { via, from, to } of request.links) {
    const span = via && spans?.get(via);
    if (!span) throw Error("Missing span");
    const start = access(from),
      end = access(to);
    // The authored road barrier splits the two chains. Recompute the shortest
    // complete path from door stations, not from the claimed support nominations.
    const path = [start, ...itinerary(plan, start, end)];
    const pos = path.findIndex((c) => index(c) === index(span.channel));
    expect(pos).toBeGreaterThan(0);
    expect(path.filter((p) => plan.tiles[index(p)]?.water)).toEqual([span.channel]);
    const through = path.slice(pos - 1, pos + 2);
    expect([through, [...through].reverse()]).toContainEqual(span.stations);
    const ticks = await excursion(plan, surfaces, signal, start, 0, ({ point, move, pose }) => {
      const visit = (id: string, street: Cell) => {
        move(pavedFront(mesh, id));
        expect(pose().support).toBe("site:" + id);
        expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.5)).toMatchObject({
          owner: id,
          part: "frontage.walk",
        });
        move(point(street));
        expect(pose().support).toBe("survey:land");
      };
      const walk = (cells: Cell[]) => {
        for (const c of cells) {
          move(point(c));
          expect(pose().support).toBe("survey:land");
          const seen = surfaces.inspect(pose().centre, [0, -1, 0], 1.5);
          const wet = index(c) === index(span.channel);
          if (
            !seen ||
            seen.owner !== null ||
            !(wet ? ["bridge-deck", "deck-plank"] : ["path"]).includes(seen.part)
          )
            throw Error(JSON.stringify({ via, c, seen }));
          const height = pose().centre[1] - siteWalker.height / 2 - siteWalker.skinMetres;
          expect(Math.abs(height - (wet ? 0.12 : 0.045))).toBeLessThan(0.002);
          if (wet) visited.add(index(c));
        }
      };
      visit(from, start);
      walk(path.slice(1));
      visit(to, end);
      walk(path.slice(0, -1).reverse());
    });
    expect(ticks).toBeGreaterThan((2 * (path.length - 1) * cellSize) / siteWalker.stepMetres);
  }
  expect(visited.size).toBe(2);
}, 30_000);
it("does not allocate the same dry landing twice even when the wet channels differ", () => {
  const { base } = basin();
  // Two actual rivers, one dry station between them. The retained shared-deck
  // semantics permit that station; a pair of exclusive identities must not.
  const samples: SiteSample[] = [];
  for (let z = 0; z < n; z++)
    for (const x of [11, 13, 15]) samples.push({ at: [x, z], layer: "water", value: 0 });
  const span = (x: number, z: number) => [x - 1, x, x + 1].map((col) => index([col, z]));
  const features = [
    { id: "west", kind: "river" as const },
    { id: "east", kind: "river" as const },
  ];
  const layout = { ...base, rivers: 2, samples, features };
  const old = survey({
    ...layout,
    features: features.map((f, i) => ({ ...f, crossing: true, allowedCells: span(12 + 2 * i, 9) })),
  });
  expect(old.tiles.filter((t) => t.bridge)).toHaveLength(2);
  const claims = [
    { id: "first", river: "west", allowedCells: span(12, 9) },
    { id: "second", river: "east", allowedCells: span(14, 9) },
  ];
  const same = { ...layout, crossings: claims };
  const plan: SitePlan = {
    ...old,
    crossings: claims.map(({ id, river }, i) => ({
      id,
      river,
      start: [11 + 2 * i, 9],
      end: [13 + 2 * i, 9],
    })),
  };
  expect(verifySite(same, plan)).toBe(false);
  expect(observeRiverSpans(same, plan)).toBeUndefined();
  expect(solveSite(same)).toMatchObject({ kind: "Unresolved", reason: "SearchExhausted" });
  const shifted = survey({
    ...same,
    crossings: claims.map((c) => (c.id === "second" ? { ...c, allowedCells: span(14, 10) } : c)),
  });
  expect(shifted.crossings?.[1]?.start).toEqual([13, 10]);
});

it.each([
  [4061537186, false],
  [2603423475, true],
] as const)(
  "keeps a broad through-hint in the only water component of both reaches (seed %s)",
  (seed, flip) => {
    const size = 31;
    const xy = (x: number, z: number): Cell => (flip ? [z, x] : [x, z]);
    const at = (x: number, z: number) => {
      const [u, v] = xy(x, z);
      return v * size + u;
    };
    const samples: SiteSample[] = [];
    const through: number[] = [];
    for (let t = 0; t < size; t++) {
      for (const x of [13, 15]) samples.push({ at: xy(x, t), layer: "water", value: 0 });
      if (t >= 8 && t < 20) for (let x = 10; x < 20; x++) through.push(at(x, t));
    }
    through.sort((a, b) => a - b);
    const { base } = basin();
    const demand: SiteRequest = {
      ...base,
      size,
      seed,
      samples,
      features: [{ id: course, kind: "river", allowedCells: through }],
      crossings: [6, 22].map((z, k) => ({
        id: "lane" + String(k),
        river: course,
        allowedCells: [13, 14, 15].map((x) => at(x, z)),
      })),
    };
    const result = solveSite(demand);
    if (result.kind !== "Witness") throw Error(canonicalJson(result));
    expect(verifySite(demand, result.plan)).toBe(true);
    expect(result.plan.rivers).toEqual([Array.from({ length: size }, (_, t) => xy(14, t))]);
    const spans = observeRiverSpans(demand, result.plan);
    expect([...(spans?.values() ?? [])].map((s) => s.channel)).toEqual([xy(14, 6), xy(14, 22)]);
    expect(solveSite(demand, { maxWork: size * size * 2 })).toMatchObject({
      kind: "Unresolved",
      reason: "BudgetExceeded",
    });
    // Both three-station apertures survive, as does most of the through-mask.
    // One dry station splits their only possible stream. No extra river may appear.
    const cut: SiteSample = { at: xy(14, 15), layer: "water", value: 0 };
    expect(solveSite({ ...demand, samples: [...samples, cut] })).toMatchObject({
      kind: "Unresolved",
      reason: "SearchExhausted",
    });
  },
);
