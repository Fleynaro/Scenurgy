import { readFile } from "node:fs/promises";
import { join } from "node:path";
import HavokPhysics from "@babylonjs/havok";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { HavokPlugin } from "@babylonjs/core/Physics/v2/Plugins/havokPlugin";
import "@babylonjs/core/Physics/v2/physicsEngineComponent";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import {
  frontierContacts,
  prepareFrontierSolids,
  type FrontierSolids,
  type FrontierReady,
} from "../../../apps/client/rendering/site/frontier-contact";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { expect, it } from "vitest";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import { canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import { WorldJournal } from "@scenurgy/world";
import {
  observeRiverSpans,
  verifySite,
  solveSite,
  type Cell,
  type SiteSketch,
  type SiteSample,
  type SiteGeometry,
} from "@scenurgy/settlement-pack";
import {
  districtSitePack,
  foothillSitePack,
  installSiteProviders,
  reachSitePack,
  regionalSitePack,
  feederSitePack,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import {
  checkDistricts,
  planSiteFrontier,
  frontierSide as side,
} from "@scenurgy/settlement-pack/frontier";
import { Telemetry } from "@scenurgy/telemetry";
import { planSite, materializeSite, openFrontierReader } from "../../../apps/client/compute/site";
import { transport } from "../assets/site-transport";
import { altered } from "./site-source";
import { createSolidRayQuery } from "../../../apps/client/physics/physical-ray";
import { front, dirs, pavedFront } from "./site-footpath";

const n = 19,
  signal = new AbortController().signal;
const samples = [
  { seed: 91240721, pitch: 4.12, rotate: false },
  { seed: 1642001377, pitch: 5.48, rotate: true },
] as const;
type Survey = (typeof samples)[number];
const packs = [
  regionalSitePack,
  feederSitePack,
  districtSitePack,
  reachSitePack,
  siteBuildings,
  foothillSitePack,
];
/** @param station - Local station. @returns Row-major survey tile index. */
const index = ([x, z]: Cell) => z * n + x;
/** @param survey - Change the world seed, station spacing and longitudinal
 * axis together. @returns A named upland stream, two local destinations and
 * two opposite signed housing districts, without any painted road or outlet. */
function sketch({ pitch, rotate }: Survey) {
  const uv = (x: number, z: number): Cell => (rotate ? [z, x] : [x, z]);
  const zone = (id: string, x: number, z: number, right: number, end: number) => ({
    id,
    vertices: [uv(x, z), uv(right, z), uv(right, end), uv(x, end)],
  });
  const frontage = (id: string, x: number, right: number) => ({
    id,
    type: "built:Housing",
    count: [1, 1] as const,
    floors: [1, 1] as const,
    min: uv(x, -4),
    end: uv(right, 23),
  });
  // Keep dry banks continuous but leave the span to the solver. The shared
  // journey must fit one true projected 5x5-page physics window, including
  // two-sided approaches, and cannot borrow a second river crossing.
  const samples: SiteSample[] = [];
  for (let t = 0; t < n; t++)
    for (const x of [8, 10]) samples.push({ at: uv(x, t), layer: "water", value: 0 });
  const input: SiteSketch = {
    size: n,
    cellSize: pitch,
    relief: 1.36,
    vegetation: 0.21,
    rivers: 0,
    lakes: 0,
    style: { period: 0.55, richness: 0.51, hue: 212 },
    samples,
    zones: [zone("pool", 8, 3, 11, 16), zone("straddle", 8, 7, 11, 12)],
    features: [{ kind: "river", id: "jade", zones: ["pool"] }],
    decks: [{ id: "hump", river: "jade", zones: ["straddle"] }],
    items: [
      { id: "toll", form: "built:Housing", pin: uv(4, 6), floors: 1 },
      { id: "post", form: "built:Housing", pin: uv(14, 12), floors: 1 },
    ],
    links: [{ kind: "connect", from: "toll", to: "post", via: "hump", distance: 1 }],
    frontages: [frontage("citrus", -9, 0), frontage("cedars", 19, 31)],
  };
  return { input, uv };
}
/** @param s - Predeclared holdout. @returns Verified cold readback plus
 * an independently solved closed substrate under the same active stock. */
async function open(s: Survey) {
  const { input, uv } = sketch(s);
  const kit = await installSiteProviders(packs);
  const coldKit = await installSiteProviders([...packs].reverse());
  const head = {
    world: parseDurableId("range:terrace", ""),
    timeline: parseDurableId("range:survey", ""),
    catalog: kit.metadata.lock,
    seed: parseWorldSeed(s.seed),
    writerEpoch: 1,
    nextSequence: 1,
    revision: 0,
  };
  const journal = new WorldJournal(head),
    t = new Telemetry("survey.inland", false),
    span = t.start("survey.plan");
  const stream = transport(t, coldKit);
  let complete = false;
  try {
    const message = canonicalJson(siteDraft(head, input));
    const host = await siteGeneration(
      journal,
      (r, signal, o) => planSite(stream.pool, r, t, t.inject(span), signal, o, head.catalog),
      { installation: kit },
    );
    const result = await host.handle(message, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    expect(stream.detached()).toBe(true);
    const saved = journal.captureRootCheckpoint(),
      cold = WorldJournal.recover(head, structuredClone(saved));
    const { plan, request } = await restoreSite(cold, undefined, coldKit);
    const field = planSiteFrontier(request, plan, coldKit.stock, coldKit);
    if (field.kind !== "Planned" || !field.growth) throw Error("Missing regional proof");
    expect(checkDistricts(request, plan, coldKit)).toBe(true);
    expect(verifySite(request, plan, coldKit.stock)).toBe(true);
    const { frontages, ...local } = request;
    expect(frontages).toHaveLength(2);
    expect(request.samples.some((mark) => mark.layer === "road")).toBe(false);
    const base = solveSite(local, { stock: coldKit.stock });
    if (base.kind !== "Witness") throw Error(base.detail);
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    complete = true;
    return { uv, head, field, saved, cold, request, plan, kit: coldKit, base: base.plan, message };
  } finally {
    stream.pool.dispose();
    t.finish(span, complete ? "ok" : "error");
  }
}

type Area = Awaited<ReturnType<typeof open>>;
/** @param station - Signed global address. @returns Its owning mesh page, including negative columns. */
const block = ([x, z]: Cell): Cell => [Math.floor(x / side), Math.floor(z / side)];
/** @param at - Page or station pair. @returns An unambiguous signed key, never a folded local offset. */
const key = (at: Cell) => at.join(":");
/** @param p - Global address. @returns Whether the original survey owns it. */
const local = (p: Cell) => p.every((x) => x >= 0 && x < n);

/** @param a - Cold authority and original orientation.
 * @returns A route independently reconstructed from real cardinal road
 * neighbours. Only after this walk exists are retained feeder labels or
 * local route obligations considered as evidence for its physical identity. */
function corridor(a: Area) {
  const { plan, field, uv, request, base } = a;
  const start = plan.districts?.find((d) => d.zone === "citrus"),
    end = plan.districts?.find((d) => d.zone === "cedars");
  if (!start || !end) throw Error("Lost remote plot");
  const queue = [start.front],
    prev = new Map([[key(start.front), start.front]]);
  for (const p of queue) {
    if (key(p) === key(end.front)) break;
    for (const [dx, dz] of dirs) {
      const next: Cell = [p[0] + dx, p[1] + dz];
      // The certified 5x5 window addresses pages -1 through 3 per axis;
      // leave a whole station at each rim for shared terrain quads.
      if (next.some((q) => q < -7 || q > 30) || prev.has(key(next))) continue;
      const tile = field.sample(...next);
      if (tile.road && tile.water === tile.bridge) {
        queue.push(next);
        prev.set(key(next), p);
      }
    }
  }
  const path = [end.front];
  for (let p = end.front; key(p) !== key(start.front); ) {
    const last = prev.get(key(p));
    if (!last) throw Error("No continuous road");
    path.push(last);
    p = last;
  }
  path.reverse();
  const wet = path.filter((c) => field.sample(...c).water);
  const crossing = observeRiverSpans(request, plan)?.get("hump");
  expect(crossing).toMatchObject({ river: "jade", routes: 1 });
  expect(wet).toEqual([crossing?.channel]);
  expect(Array.from({ length: 5 }, (_, i) => uv(9, 7 + i))).toContainEqual(wet[0]);
  const core = path.filter(local).map(index);
  const { feeders, districts, ...survey } = plan;
  if (!feeders || !districts) throw Error("No authorized outward links");
  expect(feeders).toHaveLength(2);
  expect(districts).toHaveLength(2);
  const added = new Set<number>();
  for (const [lot, id] of [
    [start, "toll"],
    [end, "post"],
  ] as const) {
    const endpoint = base.placed.find((p) => p.id === id);
    const arm = feeders.find((f) => f.port === lot.port);
    if (!endpoint || !arm) throw Error("Missing local approach");
    const heading = lot === start ? [...core].reverse() : core;
    expect(arm.cells).toEqual(heading.slice(-arm.cells.length));
    expect(arm.cells[0]).toBe(index(front(endpoint)));
    for (const i of arm.cells.slice(1)) {
      expect(added.has(i)).toBe(false);
      expect(base.tiles[i]).toMatchObject({ road: false, water: false, bridge: false });
      added.add(i);
    }
  }
  // The inferred arms are the sole authorized difference: no flattened bank,
  // moved placement, relabelled crossing or silently rerolled water gradient.
  expect(survey).toEqual({
    ...base,
    tiles: base.tiles.map((tile, i) =>
      added.has(i) ? { ...tile, road: true, vegetation: 0, rock: 0 } : tile,
    ),
  });
  const slopes = field.ports.filter((p) => p.kind === "river");
  expect(slopes.map((p) => p.feature)).toEqual(["jade", "jade"]);
  expect(slopes[0]?.y).toBeGreaterThan(0);
  expect(slopes[1]?.y).toBe(0);
  return { start, end, path, core, wet: wet[0] };
}
/** @param a - One independently linked checkpoint.
 * Transfer every page, including covered/empty retainers. Passing a custom
 * worker installation exercises source-miss recovery, not a warm-cache timer.
 * Release native bodies before the borrowed shape leases and the query scene. */
async function physical(a: Area) {
  const { plan, request, field, kit } = a;
  const binary = await readFile(
    join(process.cwd(), "node_modules/@babylonjs/havok/lib/esm/HavokPhysics.wasm"),
  );
  const native = await HavokPhysics({ wasmBinary: new Uint8Array(binary).buffer });
  const engine = new NullEngine(),
    scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  scene.enablePhysics(Vector3.Zero(), new HavokPlugin(false, native));
  const t = new Telemetry("test.region.contact", false),
    span = t.start("test.region.contact");
  const stream = transport(t, kit);
  let ok = false;
  const pages = new Map<string, SiteGeometry>();
  const blocks: FrontierSolids[] = [];
  let held: FrontierSolids | undefined, backend: ReturnType<typeof frontierContacts> | undefined;
  try {
    const retained = await materializeSite(
      stream.pool,
      request,
      plan,
      t,
      t.inject(span),
      signal,
      "near",
      kit.metadata.lock,
    );
    held = await prepareFrontierSolids(scene, field, retained, signal);
    backend = frontierContacts(scene, field, held, () => true);
    const read = await openFrontierReader(
      stream.pool,
      request,
      field,
      t,
      t.inject(span),
      kit.metadata.lock,
    );
    for (let z = -1; z <= 3; z++)
      for (let x = -1; x <= 3; x++) {
        const at: Cell = [x, z];
        const { geometry } = await read(at, signal);
        if (geometry) pages.set(key(at), geometry);
        blocks.push(await prepareFrontierSolids(scene, field, geometry, signal, at));
      }
    expect(stream.detached()).toBe(true);
    expect(backend.admit([1, 1], blocks), backend.rejection).toBe(true);
    const live = backend.ready;
    if (!live) throw Error("Missing physical proof");
    expect(live.joined).toBe(4);
    expect(live.premises).toBe(2);
    expect(live.districtOwners.every((d) => d.measured)).toBe(true);
    await walk(a, live, retained, pages, scene);
    ok = true;
  } finally {
    backend?.dispose();
    for (const b of blocks) b.dispose();
    held?.dispose();
    scene.dispose();
    engine.dispose();
    stream.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}
/** @param a - Reopened survey. @param live - Bound native coverage, no
 * reset after initial placement. @param retained - Actual transferred original.
 * @param pages - Signed mesh pages by address. @param scene - Havok query host.
 * Follow the same path in both directions with one continuous body. */
async function walk(
  a: Area,
  live: FrontierReady,
  retained: SiteGeometry,
  pages: ReadonlyMap<string, SiteGeometry>,
  scene: Scene,
) {
  const { start, end, path, wet } = corridor(a);
  const { plan, field } = a,
    { ground, origin } = live,
    pitch = plan.cellSize;
  const point = ([x, z]: Cell): Cell => [
    (x + 0.5 - n / 2) * pitch - origin[0],
    (z + 0.5 - n / 2) * pitch - origin[1],
  ];
  const base = await readSiteSurfaces(retained, plan, signal);
  if (!base) throw Error("No local optics");
  const here = () => {
    const current = ground.controller.snapshot();
    if (!current) throw Error("Lost support");
    return current;
  };
  // Convert each actual metre displacement to equal legal analogue inputs;
  // never advance a route index after a hold, stale lease or blocked sweep.
  const move = (to: Cell) => {
    const p = here().centre,
      dx = to[0] - p[0],
      dz = to[1] - p[2];
    const steps = Math.ceil(Math.hypot(dx, dz) / siteWalker.stepMetres);
    for (let i = 0; i < steps; i++) {
      ground.advance();
      const r = ground.controller.step(ground.current(), [
        dx / (steps * siteWalker.stepMetres),
        dz / (steps * siteWalker.stepMetres),
      ]);
      if (r.kind !== "Moved") throw Error(JSON.stringify({ to, i, steps, r, pose: here() }));
    }
    expect(here().centre[0]).toBeCloseTo(to[0], 5);
    expect(here().centre[2]).toBeCloseTo(to[1], 5);
  };
  const ray = createSolidRayQuery(
    scene,
    () => ground.current(),
    3 * pitch,
    siteWalker.endpointError,
  );
  const apron = async (plot: typeof start) => {
    const at = block(plot.item.at),
      page = pages.get(key(at));
    if (!page) throw Error("Missing signed mesh");
    const [x, z] = pavedFront(page, plot.item.id);
    // The optical mesh is page-local. The same point in physics is relative
    // to the signed window's (integer metre) native origin, not the camera.
    const convert = (v: number, axis: 0 | 1) =>
      v + ((at[axis] + 0.5) * side - n / 2) * pitch - origin[axis];
    move([convert(x, 0), convert(z, 1)]);
    const owner = "district:" + plot.item.id;
    expect(here().support).toBe(owner);
    // Sight and collision must both be on this address, not an equal-height
    // neighbour or a bare earth strip behind the intended door.
    const surfaces = await readSiteSurfaces(
      page,
      { size: side, cellSize: pitch, placed: [plot.item] },
      signal,
    );
    const height = here().centre[1],
      [u, v] = point(plot.item.at);
    expect(surfaces?.inspect([x, height, z], [0, -1, 0], 1.5)).toMatchObject({
      owner: plot.item.id,
      part: "frontage.walk",
    });
    const [dx, dz] = dirs[plot.item.turn];
    const face = surfaces?.inspect([x, height, z], [-dx, 0, -dz], 3 * pitch);
    expect(face?.owner).toBe(plot.item.id);
    expect(face?.part).toContain(".door.leaf.");
    expect(ray({ ...ground.current(), from: here().centre, to: [u, height, v] })).toMatchObject({
      kind: "Hit",
      owner,
    });
    move(point(plot.front));
    expect(here().support).toBe("frontier:" + key(block(plot.front)));
  };
  const visit = (points: Cell[]) => {
    const decks: Cell[] = [];
    for (const at of points) {
      move(point(at));
      const cell = field.sample(...at),
        pose = here();
      expect(pose.support).toBe(local(at) ? "survey:land" : "frontier:" + key(block(at)));
      const feet = pose.centre[1] - siteWalker.height / 2 - siteWalker.skinMetres;
      expect(Math.abs(feet - (cell.bridge ? 0.12 : cell.y + 0.045))).toBeLessThan(0.003);
      if (local(at)) {
        const [x, y, z] = pose.centre;
        const seen = base.inspect([x + origin[0], y, z + origin[1]], [0, -1, 0], 1.5);
        if (seen?.part === "bridge-deck" || seen?.part === "deck-plank") decks.push(at);
        else expect(seen?.part).toBe("path");
      }
    }
    expect(decks).toEqual([wet]);
  };
  const [x, z] = point(start.front);
  const landed = ground.controller.reset(ground.current(), [x, start.item.y + 1.15, z]);
  if (landed.kind !== "Placed") throw Error(JSON.stringify({ landed, start, origin }));
  await apron(start);
  visit(path.slice(1));
  await apron(end);
  visit(path.slice(0, -1).reverse());
  await apron(start);
  expect(here().centre[1]).toBeCloseTo(landed.pose.centre[1], 4);
  expect(ground.current().tick).toBeGreaterThan(
    (2 * (path.length - 1) * pitch) / siteWalker.stepMetres,
  );
}
it.each(samples)(
  "links assigned reach to generated outlets for $seed",
  async (s) => {
    const a = await open(s);
    await physical(a);
    expect(a.cold.captureRootCheckpoint()).toEqual(a.saved);
  },
  40000,
);

it("does not reinterpret the real cross-river trip as a single dry approach", async () => {
  const a = await open(samples[0]);
  const { request, plan, kit, head, message } = a;
  const { core, end } = corridor(a);
  const feeders = plan.feeders;
  if (!feeders) throw Error("No spurs");
  // Replace the east arm by a continuous, actually walkable path beginning
  // at the opposite local door. It is not a free dry extension of this grant.
  const first = plan.placed.find((p) => p.id === "toll");
  if (!first) throw Error("Missing west local owner");
  const cells = core.slice(core.indexOf(index(front(first))));
  expect(cells.filter((i) => plan.tiles[i]?.bridge)).toHaveLength(1);
  const wrong = {
    ...plan,
    feeders: feeders.map((f) => (f.port === end.port ? { ...f, cells } : f)),
  };
  expect(verifySite(request, wrong, kit.stock)).toBe(true);
  expect(observeRiverSpans(request, wrong)?.get("hump")?.routes).toBe(1);
  expect(checkDistricts(request, wrong, kit)).toBe(false);
  const writer = new WorldJournal(head),
    before = writer.snapshot();
  let tries = 0;
  const host = await siteGeneration(
    writer,
    (r) => {
      expect(r).toEqual(request);
      tries++;
      return Promise.resolve({ kind: "Witness", work: 1, plan: wrong });
    },
    { installation: kit },
  );
  expect(await host.handle(message, signal)).toMatchObject({
    kind: "Unresolved",
    reason: "RejectedAssignment",
  });
  expect(tries).toBeGreaterThan(0);
  expect(writer.read()).toBe(before.view);
  expect(writer.head()).toEqual(before.head);
  expect(writer.batches(undefined, 1)).toEqual([]);
}, 20000);

it("keeps both signed authority edges exact despite plausible wider growth and real supports", async () => {
  const { request, plan, kit, head, uv, cold, saved } = await open(samples[1]);
  if (!request.frontages) throw Error("No outside grants");
  for (const id of ["citrus", "cedars"]) {
    const frontages = request.frontages.map((f) =>
      f.id !== id ? f : id === "citrus" ? { ...f, min: uv(-10, -4) } : { ...f, end: uv(32, 23) },
    );
    const wider = { ...request, frontages };
    expect(checkDistricts(wider, plan, kit)).toBe(true);
    expect(verifySite(wider, plan, kit.stock)).toBe(true);
    const changed = await altered(saved, (record) => ({ ...record, request: wider }));
    await expect(
      restoreSite(WorldJournal.recover(head, changed), undefined, kit),
    ).rejects.toMatchObject({ reason: "Unsupported" });
  }
  expect(cold.captureRootCheckpoint()).toEqual(saved);
}, 20000);
