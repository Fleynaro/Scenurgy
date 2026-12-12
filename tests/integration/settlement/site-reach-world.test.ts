import { expect, it } from "vitest";
import { hashAssetRecipe } from "@scenurgy/asset-sdk";
import { siteBuildings } from "@scenurgy/buildings-pack/site";
import {
  author,
  canonicalHash,
  canonicalJson,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import { WorldJournal, type WorldReplayCheckpoint } from "@scenurgy/world";
import { Telemetry } from "@scenurgy/telemetry";
import {
  observeRiverSpans,
  verifySite,
  type Cell,
  type SiteSketch,
  type SiteSample,
} from "@scenurgy/settlement-pack";
import {
  type SiteInstallation,
  type SiteRecord,
  installSiteProviders,
  reachSitePack,
  districtSitePack,
  traverseSitePack,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import { payload, siteReply } from "../../../apps/client/compute/site/packet";
import { planSite, materializeSite } from "../../../apps/client/compute/site";
import { readSiteSurfaces } from "../../../apps/client/rendering/site/physical-surfaces";
import { siteWalker } from "../../../apps/client/rendering/site/native-ground";
import { transport } from "../assets/site-transport";
import { excursion, front, route, pavedFront } from "./site-footpath";

const n = 31;
const signal = new AbortController().signal;
const packs = [siteBuildings, reachSitePack, districtSitePack];
const index = ([x, z]: Cell) => z * n + x;
const trips = [
  ["bakery", "rectory", "arch"],
  ["orchard", "cabins", "timber"],
] as const;
/** @param flip - Exchange all survey axes and try another pitch.
 * @returns One named river and two real journeys that cannot share a road.
 * The selected channel shape is left to the terrain within the dry banks. */
function country(flip: boolean) {
  const xy = (x: number, z: number): Cell => (flip ? [z, x] : [x, z]);
  const zone = (id: string, x: number, z: number, u: number, v: number) => ({
    id,
    vertices: [xy(x, z), xy(u, z), xy(u, v), xy(x, v)],
  });
  const samples: SiteSample[] = [];
  for (let t = 0; t < n; t++) {
    for (const x of [13, 15]) samples.push({ at: xy(x, t), layer: "water", value: 0 });
    samples.push({ at: xy(t, 15), layer: "road", value: 0 });
  }
  const house = (id: string, x: number, z: number) => ({
    id,
    form: "built:Housing" as const,
    pin: xy(x, z),
    floors: 1,
    zones: [x < 14 ? "west" : "east"],
  });
  const sketch: SiteSketch = {
    size: n,
    cellSize: flip ? 3.9 : 4.125,
    style: { hue: 135, richness: 0.59, period: 0.38 },
    vegetation: 0,
    relief: 0,
    lakes: 0,
    rivers: 0,
    samples,
    zones: [
      zone("basin", 10, 8, 20, 20),
      zone("banks", 13, 2, 16, 29),
      zone("head", 11, 6, 19, 7),
      zone("tail", 12, 22, 18, 23),
      zone("west", 0, 0, 12, n),
      zone("east", 17, 0, n, n),
    ],
    features: [{ id: "estuary", kind: "river", zones: ["basin"] }],
    courses: [{ id: "quay", layer: "road", vertices: [xy(10, 6), xy(12, 6)] }],
    decks: [
      { id: "timber", river: "estuary", zones: ["banks", "tail"] },
      { id: "arch", river: "estuary", zones: ["head", "banks"] },
    ],
    items: [
      house("bakery", 5, 6),
      house("rectory", 24, 6),
      house("cabins", 5, 22),
      house("orchard", 24, 22),
    ],
    links: trips.map(([from, to, via]) => ({ from, to, via, kind: "connect", distance: 1 })),
  };
  return { sketch, xy };
}
const root = (catalog: string, flip = false) => ({
  world: parseDurableId("travel:estuary", ""),
  timeline: parseDurableId("travel:main", ""),
  writerEpoch: 1,
  revision: 0,
  nextSequence: 1,
  catalog,
  seed: parseWorldSeed(flip ? 1806063017 : 13600417),
});

/** @param flip - Transpose all layers and change metrical resolution.
 * @returns A cold scene with plan and native geometry sent over the real worker envelopes. */
async function journey(flip: boolean) {
  const kit = await installSiteProviders(packs);
  const head = root(kit.metadata.lock, flip);
  const writer = new WorldJournal(head);
  const { sketch, xy } = country(flip);
  const draft = siteDraft(head, sketch);
  const t = new Telemetry("reach.world", false),
    span = t.start("reach.open");
  const linked = await installSiteProviders([...packs].reverse());
  expect(linked.metadata.lock).toBe(head.catalog);
  const client = transport(t, linked);
  let ok = false;
  try {
    const host = await siteGeneration(
      writer,
      (r, s, o) => planSite(client.pool, r, t, t.inject(span), s, o, head.catalog),
      { installation: kit },
    );
    const message = canonicalJson(draft);
    const result = await host.handle(message, signal);
    if (result.kind !== "Committed") throw Error(canonicalJson(result));
    const saved = writer.captureRootCheckpoint();
    const cold = WorldJournal.recover(head, structuredClone(saved));
    let inspected: unknown;
    const record = await restoreSite(
      cold,
      (e) => {
        inspected = e.entities.find((v) => v.type === "site:Surface")?.detail;
      },
      linked,
    );
    expect(inspected).toMatchObject({
      crossings: [
        { id: "arch", river: "estuary", regionCells: 3, span: { channel: xy(14, 6) } },
        { id: "timber", river: "estuary", regionCells: 3, span: { channel: xy(14, 22) } },
      ],
    });
    const { request, plan } = record;
    expect(verifySite(request, plan, linked.stock)).toBe(true);
    expect(request.crossings?.map((d) => [d.id, d.allowedCells])).toEqual([
      ["arch", [13, 14, 15].map((x) => index(xy(x, 6)))],
      ["timber", [13, 14, 15].map((x) => index(xy(x, 22)))],
    ]);
    expect(plan.rivers).toHaveLength(1);
    expect(plan.placed.filter((p) => p.form === "built:Dwelling")).toHaveLength(4);
    const spans = observeRiverSpans(request, plan);
    expect(spans?.get("arch")).toMatchObject({ river: "estuary", channel: xy(14, 6), routes: 1 });
    expect(spans?.get("timber")).toMatchObject({
      river: "estuary",
      channel: xy(14, 22),
      routes: 1,
    });
    const mesh = await materializeSite(
      client.pool,
      request,
      plan,
      t,
      t.inject(span),
      signal,
      "near",
      head.catalog,
    );
    expect(client.detached()).toBe(true);
    expect(client.sent.length).toBeGreaterThan(1);
    const surfaces = await readSiteSurfaces(mesh, plan, signal);
    if (!surfaces) throw Error("Missing physical scene");
    const street = (id: string) => {
      const p = plan.placed.find((x) => x.id === id);
      if (!p) throw Error("Missing door");
      return front(p);
    };
    for (const [from, to, id] of trips) {
      const crossing = spans?.get(id);
      if (!crossing) throw Error("Missing retained span");
      const a = street(from),
        b = street(to);
      const path = [a, ...route(plan, a, b)];
      expect(path.filter((c) => plan.tiles[index(c)]?.water)).toEqual([crossing.channel]);
      const ticks = await excursion(plan, surfaces, signal, a, 0, ({ pose, point, move }) => {
        const visit = (role: string, at: Cell) => {
          move(pavedFront(mesh, role));
          expect(pose().support).toBe("site:" + role);
          expect(surfaces.inspect(pose().centre, [0, -1, 0], 1.5)).toMatchObject({
            owner: role,
            part: "frontage.walk",
          });
          move(point(at));
        };
        const walk = (p: Cell[]) => {
          const wet: Cell[] = [];
          for (const c of p) {
            move(point(c));
            expect(pose().support).toBe("survey:land");
            const below = surfaces.inspect(pose().centre, [0, -1, 0], 1.5);
            if (index(c) === index(crossing.channel)) {
              expect(["bridge-deck", "deck-plank"]).toContain(below?.part);
              expect(
                Math.abs(pose().centre[1] - siteWalker.height / 2 - siteWalker.skinMetres - 0.12),
              ).toBeLessThan(0.002);
              wet.push(c);
            } else expect(below?.part).toBe("path");
          }
          expect(wet).toEqual([crossing.channel]);
        };
        visit(from, a);
        walk(path.slice(1));
        visit(to, b);
        walk(path.slice(0, -1).reverse());
      });
      expect(ticks).toBeGreaterThan(
        (2 * (path.length - 1) * plan.cellSize) / siteWalker.stepMetres,
      );
    }
    expect(cold.captureRootCheckpoint()).toEqual(saved);
    ok = true;
    return { head, record, saved };
  } finally {
    client.pool.dispose();
    t.finish(span, ok ? "ok" : "error");
  }
}
it.each([false, true])(
  "restores two separately claimed routes over one stream (rotated=%s)",
  async (flip) => {
    await journey(flip);
  },
  30_000,
);

/** @param kit - Trusted explicit deployment. @param sketch - Source layers, not
 * solver output. @returns Original World and its independently inspected recipe. */
async function publish(kit: SiteInstallation, sketch = country(false).sketch) {
  const head = root(kit.metadata.lock),
    writer = new WorldJournal(head);
  const host = await siteGeneration(writer, undefined, { installation: kit });
  const message = canonicalJson(siteDraft(head, sketch));
  const result = await host.handle(message, signal);
  if (result.kind !== "Committed") throw Error(canonicalJson(result));
  const saved = writer.captureRootCheckpoint();
  const record = await restoreSite(
    WorldJournal.recover(head, structuredClone(saved)),
    undefined,
    kit,
  );
  return { head, writer, record, saved, host, message };
}

it("changes exactly one reach, not its sibling or the quantified approach inventory", async () => {
  const kit = await installSiteProviders(packs);
  const { sketch, xy } = country(false);
  const counted: SiteSketch = {
    ...sketch,
    items: [
      ...sketch.items,
      {
        id: "lights",
        form: "light",
        amount: [2, 3],
        region: [0, 26, 11, 30],
      },
    ],
  };
  const { record, head, writer, host, message } = await publish(kit, counted);
  expect(record.request.populations?.[0]).toMatchObject({ role: "lights", min: 2, max: 3 });
  expect(record.request.populations?.[0]?.ids.length).toBeGreaterThanOrEqual(2);
  const revised = await publish(kit, {
    ...counted,
    zones: (counted.zones ?? []).map((z) =>
      z.id !== "tail"
        ? z
        : {
            ...z,
            vertices: z.vertices.map(([x, v]) => xy(x, v + 1)),
          },
    ),
  });
  const next = revised.record;
  expect(next.plan.crossings?.[0]).toEqual(record.plan.crossings?.[0]);
  expect(next.plan.crossings?.[1]).toEqual({
    id: "timber",
    river: "estuary",
    start: [13, 23],
    end: [15, 23],
  });
  expect(next.request.populations).toEqual(record.request.populations);
  const prior = writer.snapshot();
  expect(await host.handle(message, signal)).toMatchObject({ kind: "GenerationFinalized" });
  const addition = siteDraft(head, {
    ...sketch,
    items: [{ id: "later", form: "lamp" }],
    links: [],
  });
  expect(
    await host.handle(canonicalJson({ ...addition, commandId: "travel:extend" }), signal),
  ).toMatchObject({ kind: "Unresolved", reason: "Unsupported" });
  expect(writer.head()).toEqual(prior.head);
  expect(writer.read()).toBe(prior.view);
}, 20_000);

it("refuses an overlap and a one-cell cut without substituting the other bridge", async () => {
  const kit = await installSiteProviders(packs);
  const head = root(kit.metadata.lock);
  const { sketch, xy } = country(false);
  const overlap = {
    ...sketch,
    decks: (sketch.decks ?? []).map((d) => ({ ...d, zones: ["head", "banks"] })),
  };
  const cut = {
    ...sketch,
    samples: [...sketch.samples, { at: xy(14, 15), layer: "water" as const, value: 0 }],
  };
  for (const impossible of [overlap, cut]) {
    const writer = new WorldJournal(head),
      before = writer.snapshot();
    const host = await siteGeneration(writer, undefined, { installation: kit });
    expect(await host.handle(canonicalJson(siteDraft(head, impossible)), signal)).toMatchObject({
      kind: "Unresolved",
      reason: "SearchExhausted",
    });
    expect(writer.read()).toBe(before.view);
    expect(writer.head()).toEqual(before.head);
    expect(writer.batches(undefined, 10)).toEqual([]);
  }
});

it("requires the opt-in implementation, not lookalike metadata, and bounds the typed carrier before work", async () => {
  const actual = await installSiteProviders(packs);
  const imitation = await installSiteProviders([
    siteBuildings,
    districtSitePack,
    { ...reachSitePack },
  ]);
  expect(imitation.metadata.lock).toBe(actual.metadata.lock);
  expect(imitation.reaches).toBeUndefined();
  for (const kit of [imitation, actual]) {
    const head = root(kit.metadata.lock),
      writer = new WorldJournal(head);
    const draft = siteDraft(head, country(false).sketch);
    const oversized = {
      ...draft,
      constraints: [
        ...draft.constraints,
        ...Array.from({ length: 580 }, (_, i) =>
          author.require("spacing." + String(i), "site:resolution", 4.125),
        ),
      ],
    };
    let count = 0;
    const host = await siteGeneration(
      writer,
      () => {
        count++;
        throw Error("No worker allowed");
      },
      { installation: kit },
    );
    const result = await host.handle(canonicalJson(kit === actual ? oversized : draft), signal);
    expect(result).toMatchObject({
      kind: "Unresolved",
      reason: kit === actual ? "BudgetExceeded" : "Unsupported",
    });
    expect(count).toBe(0);
    expect(writer.batches(undefined, 1)).toEqual([]);
  }
});

it("checks each compact proposal against its caller, not merely a valid-looking pair of wet stations", async () => {
  const kit = await installSiteProviders(packs);
  const { head, record } = await publish(kit);
  const { request, plan } = record;
  const [one, two] = request.crossings ?? [],
    [left, right] = plan.crossings ?? [];
  if (!one || !two || !left || !right) throw Error("No nominators");
  const packet = {
    op: "geometry",
    request,
    plan,
    begin: 0,
    end: n,
    firstSurface: 0,
    detail: "near",
  };
  const result = { kind: "Witness" as const, plan, work: 1 };
  expect(payload(packet)).toMatchObject({ op: "geometry" });
  expect(siteReply(result, request)).toEqual(result);
  expect(() => siteReply(result)).toThrow();
  expect(() => siteReply({ ...result, plan: { ...plan, siteSource: {} } }, request)).toThrow();
  expect(() => payload({ op: "plan", request: { ...request, siteSource: {} } })).toThrow();
  for (const bad of [
    [one, one],
    [{ ...one, id: one.river }, two],
    [one, { ...two, river: "missing" }],
    [{ ...one, allowedCells: [199, 199, 201] }, two],
    [one, { ...two, additional: true }],
    [{ ...one, id: "arch " }, two],
    Array.from({ length: 17 }, () => one),
  ])
    expect(() => payload({ op: "plan", request: { ...request, crossings: bad } })).toThrow();
  for (const bad of [
    [left, left],
    [right, left],
    [{ ...left, river: "missing" }, right],
    [{ ...left, start: left.end, end: left.start }, right],
    [left, { ...right, duplicate: 1 }],
    [
      { ...left, start: right.start, end: right.end },
      { ...right, start: left.start, end: left.end },
    ],
  ]) {
    const changed = { ...plan, crossings: bad };
    expect(() => siteReply({ ...result, plan: changed }, request)).toThrow();
    expect(() => payload({ ...packet, plan: changed })).toThrow();
    expect(() =>
      payload({ op: "plan", request, observation: { plan: changed, blocked: [] } }),
    ).toThrow();
  }
  const writer = new WorldJournal(head),
    before = writer.snapshot();
  let sent = 0;
  const host = await siteGeneration(
    writer,
    () => {
      sent++;
      return Promise.resolve({ ...result, plan: { ...plan, crossings: [right, left] } });
    },
    { installation: kit },
  );
  expect(
    await host.handle(canonicalJson(siteDraft(head, country(false).sketch)), signal),
  ).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(sent).toBeGreaterThan(0);
  expect(writer.read()).toBe(before.view);
  expect(writer.batches(undefined, 1)).toEqual([]);
}, 20_000);

/** @param saved - Single initial survey. @param change - One change to the
 * construction only. @returns A physically loadable envelope with a consistent
 * recipe digest. The original receipt and its intent remain independent. */
async function altered(saved: WorldReplayCheckpoint, change: (record: SiteRecord) => SiteRecord) {
  const batch = saved.batches[0];
  if (!batch) throw Error("Missing terrain batch");
  let changed = 0;
  const events = await Promise.all(
    batch.events.map(async (e) => {
      if (e.kind !== "Asset.Bind" || e.binding.recipe.outputType !== "site:Surface") return e;
      changed++;
      const { digest, ...prior } = e.binding.recipe;
      const original = prior.construction as SiteRecord;
      if (!original.siteSource) throw Error("Missing source");
      expect(await canonicalHash(original.siteSource.ir)).toBe(batch.outcome.hash);
      const recipe = { ...prior, construction: change(original) };
      const next = await hashAssetRecipe(recipe);
      expect(next).not.toBe(digest);
      return { ...e, binding: { ...e.binding, recipe: { ...recipe, digest: next } } };
    }),
  );
  expect(changed).toBe(1);
  return { ...saved, batches: [{ ...batch, events }] };
}

it("remeasures the original projected masks even when a wider territory and real seats still verify", async () => {
  const kit = await installSiteProviders(packs);
  const { head, record, saved } = await publish(kit);
  const wider = {
    ...record.request,
    crossings: (record.request.crossings ?? []).map((row, i) =>
      i
        ? row
        : {
            ...row,
            allowedCells: [198, ...row.allowedCells],
          },
    ),
  };
  expect(verifySite(wider, record.plan, kit.stock)).toBe(true);
  const edits: ((r: SiteRecord) => SiteRecord)[] = [
    ({ request, decisions, edges, plan }) => ({ request, decisions, edges, plan }),
    (r) => ({ ...r, request: wider }),
    (r) => {
      const { siteSource: s } = r;
      if (!s) throw Error();
      return { ...r, siteSource: { ...s, ground: "cabins" } };
    },
    (r) => {
      const { siteSource: s } = r;
      if (!s) throw Error();
      return { ...r, siteSource: { ...s, priorRevision: 1 } };
    },
    (r) => {
      const { siteSource: s } = r;
      if (!s) throw Error();
      return {
        ...r,
        siteSource: {
          ...s,
          ir: {
            ...s.ir,
            shapes: { ...s.ir.shapes, extra: { kind: "point", position: [1, 0, 1] } },
          },
        },
      };
    },
  ];
  for (const change of edits) {
    const cold = WorldJournal.recover(head, await altered(saved, change));
    await expect(restoreSite(cold, undefined, kit)).rejects.toThrow();
  }
  const old = await installSiteProviders([siteBuildings, districtSitePack]);
  await expect(restoreSite(WorldJournal.recover(head, saved), undefined, old)).rejects.toThrow(
    "Unsupported site edition",
  );
}, 20_000);

it("preserves a shared traverse obligation and a separate reach without making their operations aliases", async () => {
  const kit = await installSiteProviders([...packs, traverseSitePack]);
  const { sketch } = country(false);
  const mixed: SiteSketch = {
    ...sketch,
    features: [{ kind: "river", id: "estuary", crossing: true, zones: ["banks", "head"] }],
    decks: (sketch.decks ?? []).filter((d) => d.id === "timber"),
    links: sketch.links.map((link) => (link.via === "arch" ? { ...link, via: "estuary" } : link)),
  };
  const { record, head } = await publish(kit, mixed);
  expect(record.plan.crossings?.map((c) => c.id)).toEqual(["estuary", "timber"]);
  const draft = siteDraft(head, mixed);
  for (const [op, from, to, wrong] of [
    ["reach:via", "bakery", "rectory", "estuary"],
    ["traverse:via", "orchard", "cabins", "timber"],
  ] as const) {
    const writer = new WorldJournal(head);
    const changed = {
      ...draft,
      constraints: [
        ...draft.constraints,
        author.require("alias", op, author.ref(from), author.ref(to), wrong),
      ],
    };
    const host = await siteGeneration(writer, undefined, { installation: kit });
    expect(await host.handle(canonicalJson(changed), signal)).toMatchObject({
      kind: "Unresolved",
      reason: "RejectedAssignment",
    });
    expect(writer.head().revision).toBe(0);
  }
}, 20_000);
