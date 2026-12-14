import { expect, it } from "vitest";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalHash, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  solveSite,
  verifySite,
  type Cell,
  type SiteSketch,
  type SiteSample,
  type SitePlan,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  foothillSitePack,
  installSiteProviders,
  reachSitePack,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { Telemetry } from "@scenurgy/telemetry";
import { planSite, materializeSite } from "../../../apps/client/compute/site";
import { siteReply } from "../../../apps/client/compute/site/packet";
import { transport } from "../assets/site-transport";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { excursion, front, dirs, pavedFront } from "./site-footpath";

const n = 37;
const signal = new AbortController().signal;
const cohorts = [
  { seed: 507068555, pitch: 4.45, quarter: 1 },
  { seed: 1032894871, pitch: 3.36, quarter: 2 },
  { seed: 2076540641, pitch: 5.125, quarter: 3 },
] as const;
type Sample = (typeof cohorts)[number];
const providers = [foothillSitePack, siteBuildings, reachSitePack, districtSitePack];
/** @param cell - Rotated station. @returns Its row-major physical tile key. */
const index = ([x, z]: Cell) => z * n + x;
const trips = [
  { exit: "grocer", deck: "ash", v: 9 },
  { exit: "freight", deck: "bay", v: 27 },
] as const;
/** @param from - Household or its parent group. @param to - Destination role.
 * @param via - Required bridge id, not the common parent river.
 * @returns The same hard transport obligation before and after explicit expansion. */
const link = (from: string, to: string, via: string) => ({
  from,
  to,
  via,
  kind: "connect" as const,
  distance: 1,
});
/** @param sample - Unrelated seed, quarter turn and metre spacing.
 * @returns A measured Y. Both transport masks intentionally contain all
 * three possible decks including a third over a different descending river.
 * Which terminal a deck can serve follows from the actual approaches. */
function survey({ pitch, quarter }: Sample) {
  const rotate = (x: number, z: number, last: number): Cell => {
    for (let i = 0; i < quarter; i++) [x, z] = [last - z, x];
    return [x, z];
  };
  // A corner and a station centre have different last coordinates; rotating
  // both about n-1 would silently shift each polygon by a whole road width.
  const xy = (x: number, z: number) => rotate(x, z, n - 1);
  const vertex = (x: number, z: number) => rotate(x, z, n);
  const zone = (id: string, x: number, z: number, u: number, v: number) => ({
    id,
    vertices: [vertex(x, z), vertex(u, z), vertex(u, v), vertex(x, v)],
  });
  const samples: SiteSample[] = [];
  const noRoad = (x: number, z: number) => samples.push({ at: xy(x, z), layer: "road", value: 0 });
  // Dry borders force two exact channels, but not their crossing identities.
  // Aside from one shared gate, a road exclusion divides the home district
  // from the fork; the far bank is split into two terminal components.
  for (let t = 0; t < n; t++) {
    for (const x of [0, 1, 3, 20, 22, n - 1])
      samples.push({ at: xy(x, t), layer: "water", value: 0 });
    if (t !== 18) noRoad(16, t);
    if (!trips.some((b) => b.v === t)) noRoad(21, t);
    if (t > 21) noRoad(t, 18);
  }
  const sketch: SiteSketch = {
    size: n,
    cellSize: pitch,
    style: { hue: 58, richness: 0.43, period: 0.54 },
    relief: 3.4,
    vegetation: 0.19,
    rivers: 0,
    lakes: 0,
    samples,
    zones: [
      zone("side", 1, 11, 4, 12),
      zone("narrows", 20, 12, 23, 21),
      zone("territory", 1, 6, 23, 31),
      zone("terrace", 5, 7, 15, 30),
      zone("market", 24, 3, 36, 16),
      zone("sheds", 24, 21, 36, 34),
    ],
    features: [
      { id: "south", kind: "river", zones: ["side"], crossing: true },
      { id: "basalt", kind: "river", zones: ["narrows"] },
    ],
    decks: trips.map(({ deck }) => ({ id: deck, river: "basalt", zones: ["territory"] })),
    items: [
      {
        id: "ward",
        form: "built:Housing",
        amount: [2, 2],
        include: ["post"],
        floors: 1,
        zones: ["terrace"],
      },
      { id: "post", form: "built:Housing", pin: xy(8, 18) },
      { id: "grocer", form: "built:Retail", zones: ["market"] },
      { id: "freight", form: "built:Warehouse", zones: ["sheds"] },
    ],
    links: trips.map((t) => link("ward", t.exit, t.deck)),
  };
  return { xy, sketch };
}
type Rotate = ReturnType<typeof survey>["xy"];
const homes = ["post", "ward"] as const;
const branchPairs = homes.flatMap((from) => trips.map(({ deck, exit }) => link(from, exit, deck)));
/** @param values - Independent route obligations.
 * @returns Structural signatures preserving multiplicity but not insertion order. */
const signatures = (values: readonly unknown[]) => values.map((v) => canonicalJson(v)).sort();
/** @param sample - Registered World input. @param input - Original or
 * representation-preserving alternative; never a worker's projection.
 * @returns Only cold, authenticated facts after independently linking providers. */
async function open(sample: Sample, input: SiteSketch = survey(sample).sketch) {
  const kit = await installSiteProviders(providers);
  const head = {
    world: parseDurableId("fork:survey", ""),
    timeline: parseDurableId("fork:coast", ""),
    seed: parseWorldSeed(sample.seed),
    writerEpoch: 1,
    revision: 0,
    nextSequence: 1,
    catalog: kit.metadata.lock,
  };
  const writer = new WorldJournal(head);
  const t = new Telemetry("test.fork", false),
    span = t.start("test.fork.open");
  const other = await installSiteProviders([...providers].reverse());
  const stream = transport(t, other);
  let ok = false;
  try {
    const host = await siteGeneration(
      writer,
      (r, s, o) => planSite(stream.pool, r, t, t.inject(span), s, o, head.catalog),
      { installation: kit },
    );
    const msg = canonicalJson(siteDraft(head, input));
    const result = await host.handle(msg, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(stream.detached()).toBe(true);
    const saved = writer.captureRootCheckpoint();
    const cold = WorldJournal.recover(head, structuredClone(saved));
    const record = await restoreSite(cold, undefined, other);
    expect(verifySite(record.request, record.plan, other.stock)).toBe(true);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    expect(signatures(record.request.links)).toEqual(signatures(branchPairs));
    expect(record.plan.placed.map((p) => [p.id, p.form])).toEqual([
      ["freight", "built:Depot"],
      ["grocer", "built:Shop"],
      ["post", "built:Dwelling"],
      ["ward", "built:Dwelling"],
    ]);
    const old = cold.snapshot();
    const reopened = await siteGeneration(
      cold,
      () => {
        throw Error("A retry must not generate");
      },
      { installation: other },
    );
    expect(await reopened.handle(msg, signal)).toMatchObject({ kind: "GenerationFinalized" });
    expect(cold.read()).toBe(old.view);
    expect(cold.head()).toEqual(old.head);
    ok = true;
    return { record, cold, saved, head, other };
  } finally {
    stream.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}

/** @param plan - Committed survey. @param start - Physical frontage.
 * @returns A route to any reachable dry bearing. Deliberately do not use
 * the planner's approach labels or cross any water, including a valid deck. */
function dry(plan: SitePlan, start: Cell) {
  const prev = new Map([[index(start), start]]),
    todo = [start];
  for (const a of todo)
    for (const [dx, dz] of dirs) {
      const b: Cell = [a[0] + dx, a[1] + dz];
      if (b.some((i) => i < 0 || i >= n)) continue;
      const i = index(b),
        t = plan.tiles[i];
      if (!t?.road || t.water || prev.has(i)) continue;
      prev.set(i, a);
      todo.push(b);
    }
  return (end: Cell) => {
    if (!prev.has(index(end))) return;
    const out: Cell[] = [];
    let p = end;
    while (index(p) !== index(start)) {
      out.push(p);
      const a = prev.get(index(p));
      if (!a) throw Error("Broken dry approach");
      p = a;
    }
    return [start, ...out.reverse()];
  };
}
type Span = { left: Cell; wet: Cell; right: Cell };
/** @param xy - Physical survey transformation. @param x - Channel axis.
 * @param z - Measured aperture. @returns A hand-nominated relay over one wet station. */
const crossing = (xy: Rotate, x: number, z: number): Span => ({
  left: xy(x - 1, z),
  wet: xy(x, z),
  right: xy(x + 1, z),
});
type Scene = Awaited<ReturnType<typeof open>>;
/** @param world - Cold enrolled survey. @param xy - Fixture transform.
 * @returns All independently assigned branches and an equally walkable wrong span. */
function assign({ record: { plan, request } }: Scene, xy: Rotate) {
  const side = crossing(xy, 2, 11);
  const spans = [...trips.map((t) => crossing(xy, 21, t.v)), side];
  expect(plan.rivers).toHaveLength(2);
  for (const [k, line] of plan.rivers.entries()) {
    const stations = [...line].map(index);
    expect(stations).toHaveLength(n);
    expect(new Set(stations)).toEqual(
      new Set(Array.from({ length: n }, (_, z) => index(xy(k === 0 ? 21 : 2, z)))),
    );
    const heights = stations.map((i) => Number(plan.tiles[i]?.y));
    expect(heights[0]).toBeGreaterThan(0);
    expect(heights.at(-1)).toBe(0);
    expect([...heights].sort((a, b) => b - a)).toEqual(heights);
  }
  expect(request.crossings).toHaveLength(2);
  expect(request.crossings?.[0]?.allowedCells).toEqual(request.crossings?.[1]?.allowedCells);
  for (const { left, wet, right } of spans) {
    for (const c of [left, wet, right]) {
      const water = c === wet;
      expect(plan.tiles[index(c)]).toMatchObject({ road: true, water, bridge: water });
      for (const d of request.crossings ?? []) expect(d.allowedCells).toContain(index(c));
    }
  }
  const access = (id: string) => {
    const item = plan.placed.find((p) => p.id === id);
    if (!item) throw Error("No door");
    return front(item);
  };
  const through = observeRiverSpans(request, plan);
  expect(through?.get("south")).toMatchObject({ river: "south", channel: side.wet });
  const paths = homes.map((from) => {
    const start = access(from),
      origin = dry(plan, start);
    const branches = trips.map(({ exit, deck, v }) => {
      const end = access(exit),
        target = dry(plan, end);
      const valid = spans.filter(
        (s) => (origin(s.left) && target(s.right)) || (origin(s.right) && target(s.left)),
      );
      expect(valid).toEqual([crossing(xy, 21, v)]);
      const chosen = valid[0];
      if (!chosen) throw Error("No matching real bridge");
      expect(through?.get(deck)).toMatchObject({ channel: chosen.wet, river: "basalt", routes: 2 });
      const first = origin(chosen.left),
        last = target(chosen.right);
      if (!first || !last) throw Error("Missing hand relay");
      expect(first).toContainEqual(xy(16, 18));
      return { exit, end, wet: chosen.wet, path: [...first, chosen.wet, ...last.reverse()] };
    });
    return { from, start, branches };
  });
  return { paths, side };
}

/** @param world - Independent cold deployment. @param xy - Original survey transform.
 * Each origin makes both trips and returns under one body lease; the isolated
 * third bridge gets a separate positive control, not a teleport onto the fork. */
async function physical(world: Scene, xy: Rotate) {
  const {
    record: { plan, request },
    other,
  } = world;
  const { paths, side } = assign(world, xy);
  const t = new Telemetry("test.y", false),
    span = t.start("test.y.cold"),
    stream = transport(t, other);
  let mesh: SiteGeometry;
  let complete = false;
  try {
    mesh = await materializeSite(
      stream.pool,
      request,
      plan,
      t,
      t.inject(span),
      signal,
      "near",
      other.metadata.lock,
    );
    expect(stream.detached()).toBe(true);
    complete = true;
  } finally {
    stream.pool.dispose();
    t.finish(span, complete ? "ok" : "error");
  }
  const surfaces = await readSiteSurfaces(mesh, plan, signal);
  if (!surfaces) throw Error("Missing native surfaces");
  let ticks = 0;
  for (const { from, start, branches } of paths) {
    ticks += await excursion(plan, surfaces, signal, start, 0, ({ move, pose, point }) => {
      const visit = (id: string, at: Cell) => {
        move(pavedFront(mesh, id));
        expect(pose().support).toBe("site:" + id);
        expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.8)).toMatchObject({
          owner: id,
          part: "frontage.walk",
        });
        move(point(at));
      };
      visit(from, start);
      for (const { exit, end, wet, path } of branches) {
        const travel = (stations: Cell[]) => {
          const crossed: Cell[] = [];
          for (const c of stations) {
            move(point(c));
            expect(pose().support).toBe("survey:land");
            const seen = surfaces.inspect(pose().centre, [0, -1, 0], 1.5);
            expect(seen?.owner).toBeNull();
            if (seen?.part === "bridge-deck" || seen?.part === "deck-plank") crossed.push(c);
            else expect(seen?.part).toBe("path");
            const feet = pose().centre[1] - siteWalker.height / 2 - siteWalker.skinMetres;
            const planned =
              index(c) === index(wet) ? 0.12 : Number(plan.tiles[index(c)]?.y) + 0.045;
            expect(Math.abs(feet - planned)).toBeLessThan(0.002);
          }
          expect(crossed).toEqual([wet]);
        };
        travel(path.slice(1));
        visit(exit, end);
        travel(path.slice(0, -1).reverse());
        visit(from, start);
      }
    });
  }
  ticks += await excursion(plan, surfaces, signal, side.left, 0, ({ move, point, pose }) => {
    for (const c of [side.wet, side.right, side.wet, side.left]) {
      move(point(c));
      expect(pose().support).toBe("survey:land");
      const part = surfaces.inspect(pose().centre, [0, -1, 0], 1.5)?.part;
      if (index(c) === index(side.wet)) expect(["deck-plank", "bridge-deck"]).toContain(part);
      else expect(part).toBe("path");
    }
  });
  const traversed = paths.reduce(
    (sum, p) => sum + p.branches.reduce((n, b) => n + 2 * (b.path.length - 1), 0),
    4,
  );
  expect(ticks).toBeGreaterThan((traversed * plan.cellSize) / siteWalker.stepMetres);
  expect(world.cold.captureRootCheckpoint()).toEqual(world.saved);
}

it.each(cohorts)(
  "walks the dry fork and assigned transport for $seed",
  async (sample) => {
    const world = await open(sample);
    expect(world.record.request.populations).toEqual([
      { role: "ward", min: 2, max: 2, members: ["post"], ids: ["post", "ward"] },
    ]);
    const { xy } = survey(sample);
    await physical(world, xy);
    tempt(world, xy);
  },
  40_000,
);

/** @param world - Real assignment with two identical territories.
 * @param xy - Designated aperture locations independent of worker labels.
 * @returns A different legal assignment and its legally changed author demand.
 * Each half alone must fail. With no users either assignment is physically sound. */
function tempt({ record: { request, plan }, other }: Scene, xy: Rotate) {
  const [arch, bay, side] = plan.crossings ?? [];
  if (!arch || !bay || !side) throw Error("Missing bridge controls");
  const rotated = {
    ...plan,
    crossings: [
      { ...arch, start: bay.start, end: bay.end },
      { ...bay, start: arch.start, end: arch.end },
      side,
    ],
  };
  const changed = {
    ...request,
    links: branchPairs.map((l) => ({ ...l, via: l.via === "ash" ? "bay" : "ash" })),
  };
  expect(observeRiverSpans({ ...request, links: [] }, rotated)?.size).toBe(3);
  expect(verifySite(request, rotated, other.stock)).toBe(false);
  expect(verifySite(changed, plan, other.stock)).toBe(false);
  expect(verifySite(changed, rotated, other.stock)).toBe(true);
  expect(observeRiverSpans(changed, rotated)?.get("ash")?.channel).toEqual(xy(21, 27));
  const reply = { kind: "Witness", work: 1, plan: rotated };
  expect(() => siteReply(reply, request)).toThrow();
  expect(siteReply(reply, changed).kind).toBe("Witness");
  // Release the side span and remove all approach restrictions. Both named
  // masks cover this physically real crossing. Only course membership is wrong.
  const anonymous = {
    ...request,
    links: [],
    features: (request.features ?? []).map((f) =>
      f.id === "south" ? { kind: "river" as const, id: f.id } : f,
    ),
  };
  const available = { ...plan, crossings: [arch, bay] };
  expect(observeRiverSpans(anonymous, available)?.size).toBe(2);
  for (const id of [arch.id, bay.id]) {
    const shifted = {
      ...available,
      crossings: available.crossings.map((c) =>
        c.id === id ? { ...c, start: side.start, end: side.end } : c,
      ),
    };
    expect(observeRiverSpans(anonymous, shifted)).toBeUndefined();
    expect(() => siteReply({ ...reply, plan: shifted }, anonymous)).toThrow();
  }
  return { request: changed, plan: rotated };
}

it("retains the physical fork under permuted declarations and hand-expanded household obligations", async () => {
  const sample = cohorts[0],
    { sketch, xy } = survey(sample);
  const ordinary = await open(sample, sketch);
  const permuted: SiteSketch = {
    ...sketch,
    items: [...sketch.items].reverse(),
    links: [...sketch.links].reverse(),
    zones: [...(sketch.zones ?? [])].reverse(),
    features: [...(sketch.features ?? [])].reverse(),
    samples: [...sketch.samples].reverse(),
    decks: [...(sketch.decks ?? [])].reverse(),
  };
  const hand: SiteSketch = {
    ...sketch,
    items: [
      ...sketch.items.filter((i) => !homes.some((h) => h === i.id)),
      { id: "ward", form: "built:Housing", floors: 1, zones: ["terrace"] },
      { id: "post", form: "built:Housing", floors: 1, zones: ["terrace"], pin: xy(8, 18) },
    ],
    links: branchPairs,
  };
  for (const control of [permuted, hand]) {
    const next = await open(sample, control);
    expect(next.saved.batches[0]?.outcome.hash).not.toBe(ordinary.saved.batches[0]?.outcome.hash);
    if (control === hand) expect(next.record.request.populations).toBeUndefined();
    else expect(next.record.request.populations).toEqual(ordinary.record.request.populations);
    expect(await canonicalHash(next.record.plan)).toBe(await canonicalHash(ordinary.record.plan));
    expect(assign(next, xy)).toEqual(assign(ordinary, xy));
  }
}, 40_000);

it("refuses changed role and deck pairs on cold read even if their new geometry certificate is valid", async () => {
  const sample = cohorts[1],
    { xy } = survey(sample);
  const scene = await open(sample);
  const changed = tempt(scene, xy);
  const { saved, head, other } = scene;
  const batch = saved.batches[0];
  if (!batch) throw Error("Missing fork source");
  let replaced = 0;
  const events = await Promise.all(
    batch.events.map(async (e) => {
      if (e.kind !== "Asset.Bind" || e.binding.recipe.outputType !== "site:Surface") return e;
      const { digest, ...old } = e.binding.recipe;
      replaced++;
      const source = "siteSource" in old.construction ? old.construction.siteSource : undefined;
      if (!source || typeof source !== "object" || !("ir" in source))
        throw Error("Missing original ticket");
      expect(await canonicalHash(source.ir)).toBe(batch.outcome.hash);
      const recipe = { ...old, construction: { ...old.construction, ...changed } };
      const next = await hashAssetRecipe(recipe);
      expect(next).not.toBe(digest);
      return { ...e, binding: { ...e.binding, recipe: { ...recipe, digest: next } } };
    }),
  );
  expect(replaced).toBe(1);
  const cold = WorldJournal.recover(head, { ...saved, batches: [{ ...batch, events }] });
  // Reject at typed-source reprojection, not because of a damaged checkpoint
  // or an unsupported physical transition in the otherwise valid alternative.
  await expect(restoreSite(cold, undefined, other)).rejects.toMatchObject({
    reason: "Unsupported",
  });
  expect(scene.cold.captureRootCheckpoint()).toEqual(saved);
}, 20_000);

it("rejects a third traversal on the same physical river and never publishes an isolated branch", async () => {
  const sample = cohorts[2],
    { sketch, xy } = survey(sample);
  const { head, other, record } = await open(sample);
  // This exact survey is feasible, but a cap below the component scan
  // cannot certify its branches. Never classify that as a failed request.
  expect(solveSite(record.request, { stock: other.stock, maxWork: 2 })).toMatchObject({
    kind: "Unresolved",
    reason: "BudgetExceeded",
  });
  const cycle: SiteSketch = {
    ...sketch,
    links: [...sketch.links, link("grocer", "freight", "ash")],
  };
  // The only legal ports on the consumer side are the two wet gates.
  // A transverse exclusion already separates the two target districts;
  // closing one gate now makes even the optimistic dry-port graph fail.
  const cut: SiteSketch = {
    ...sketch,
    samples: [...sketch.samples, { at: xy(21, 9), layer: "road", value: 0 }],
  };
  for (const trial of [cycle, cut]) {
    const writer = new WorldJournal(head),
      prior = writer.snapshot();
    const refusals = new Set<string>();
    const host = await siteGeneration(
      writer,
      (request, signal) => {
        const answer = solveSite(request, { signal, stock: other.stock });
        if (answer.kind === "Unresolved") refusals.add(answer.detail);
        return Promise.resolve(answer);
      },
      { installation: other },
    );
    const result = await host.handle(canonicalJson(siteDraft(head, trial)), signal);
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(refusals).toEqual(
      new Set([
        trial === cycle
          ? "Cannot alternate banks on the requested crossing cycle: basalt"
          : "Contradictory spatial bounds, route components or pinned support",
      ]),
    );
    expect(writer.read()).toBe(prior.view);
    expect(writer.head()).toEqual(prior.head);
    expect(writer.batches(undefined, 1)).toHaveLength(0);
  }
}, 30_000);
