import { rotateVector } from "@scenurgy/asset-sdk";
import { expect, it, describe } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { GenerationDraft, ShapeDraft, ConstraintDraft } from "@scenurgy/contracts";
import {
  buildSiteGeometry,
  siteNeed,
  siteType,
  solveSite,
  supportRelation,
  verifySite,
} from "@scenurgy/settlement-pack";
import type {
  SiteSketch,
  SiteLink,
  SitePlan,
  SiteSample,
  SketchItem,
  Cell,
} from "@scenurgy/settlement-pack";
import {
  installedSite,
  siteDraft,
  siteGeneration,
  restoreSite,
} from "@scenurgy/settlement-pack/specialists";
import type { SiteOperation } from "@scenurgy/settlement-pack/specialists";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { WorldJournal } from "@scenurgy/world";
import type { RelationRecord } from "@scenurgy/world";

const style = { period: 0.16, hue: 32, richness: 0.38 },
  modern = { period: 0.95, hue: 201, richness: 0.87 };
const abort = new AbortController().signal;
const item = (id: string, form: SketchItem["form"], pin?: Cell): SketchItem => ({
  id,
  form,
  ...(pin && { pin }),
});
const link = (from: string, kind: SiteLink["kind"], to: string, distance = 1): SiteLink => ({
  from,
  to,
  kind,
  distance,
});
const sample = (at: Cell, layer: SiteSample["layer"], value = 1): SiteSample => ({
  at,
  layer,
  value,
});
const run = Array.from({ length: 20 }, (_, i) => i);
const river = run.map((z) => sample([10, z], "water"));
const source = async (seed: string | number = 49203) => ({
  world: parseDurableId("director:survey", ""),
  timeline: parseDurableId("director:root", ""),
  seed: parseWorldSeed(seed),
  catalog: (await installedSite()).metadata.lock,
  writerEpoch: 1,
  nextSequence: 1,
  revision: 0,
});
type Inputs = Partial<SiteSketch> & {
  extra?: readonly ConstraintDraft[];
  shapes?: Readonly<Record<string, ShapeDraft>>;
  rules?: GenerationDraft["rules"];
  seed?: number | string;
};
type Inspect = NonNullable<Parameters<typeof restoreSite>[1]>;
async function submit(input: Inputs, operation?: SiteOperation, inspect?: Inspect) {
  const root = await source(input.seed);
  const journal = new WorldJournal(root);
  const base = siteDraft(root, {
    size: 20,
    cellSize: 4,
    style,
    items: [],
    samples: [],
    links: [],
    relief: 0,
    rivers: 0,
    lakes: 0,
    vegetation: 0,
    ...input,
  });
  const draft: GenerationDraft = {
    ...base,
    constraints: [...base.constraints, ...(input.extra ?? [])],
    shapes: { ...base.shapes, ...input.shapes },
    ...(input.rules && { rules: input.rules }),
  };
  const host = await siteGeneration(journal, operation, inspect ? { inspect } : {});
  const result = await host.handle(canonicalJson(draft), abort);
  return { root, journal, result, draft, host };
}
/** Every example reopens the paired event/receipt prefix in another writer. */
async function generate(input: Inputs, inspect?: Inspect) {
  const { root, journal, result } = await submit(input, undefined, inspect);
  expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
  const replay = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint()));
  const { request, plan, decisions, edges } = await restoreSite(replay);
  expect(verifySite(request, plan)).toBe(true);
  const get = (id: string) => {
    const placed = plan.placed.find((i) => i.id === id);
    if (!placed) throw Error("Missing " + id);
    return placed;
  };
  const dist = (a: string, b: string) =>
    Math.abs(get(a).at[0] - get(b).at[0]) + Math.abs(get(a).at[1] - get(b).at[1]);
  const tile = (x: number, z: number) => plan.tiles[z * plan.size + x];
  const serviceEdges: readonly RelationRecord[] = edges;
  return { plan, request, get, dist, tile, decisions, edges: serviceEdges };
}
function forms(p: SitePlan) {
  return p.placed.map((s) => s.form).sort();
}
const use = (a: string, b: string) =>
  author.require("serve." + a, supportRelation, author.ref(a), author.ref(b));
const course = (name: string, layer: string) =>
  author.require("line." + name, "site:course", author.shape(name), layer);

describe("Director requirements through production admission, goal closure and replay", () => {
  it("01 supplies functions without any authored roles", async () => {
    const { plan } = await generate({
      extra: [
        author.require("tools", siteNeed("work")),
        author.require("water", siteNeed("waterSource")),
      ],
    });
    expect(forms(plan)).toEqual(["bench", "table", "well"]);
  });
  it("02 selects a compatible shelter in the only allowed cell", async () => {
    const { get } = await generate({ items: [{ ...item("a", "shelter"), region: [4, 8, 4, 8] }] });
    expect(get("a")).toMatchObject({ form: "tent", at: [4, 8] });
  });
  it("03 connects the two banks without moving either public centre", async () => {
    const { get, plan } = await generate({
      items: [item("west", "gather", [4, 9]), item("east", "trade", [16, 8])],
      samples: river,
      links: [link("west", "connect", "east")],
    });
    expect(get("west").at).toEqual([4, 9]);
    expect(get("east").at).toEqual([16, 8]);
    expect(plan.tiles.some((t) => t.bridge)).toBe(true);
  });
  it("04 discovers a light for an unnamed landing use", async () => {
    const { plan, dist } = await generate({ extra: [author.require("open", siteNeed("landing"))] });
    expect(forms(plan)).toEqual(["lamp", "pad"]);
    expect(dist(plan.placed[0]?.id ?? "", plan.placed[1]?.id ?? "")).toBeLessThanOrEqual(5);
  });
  it("05 makes a clearing along a bent forest path", async () => {
    const { tile, plan } = await generate({
      vegetation: 0.82,
      samples: [sample([7, 7], "clear")],
      extra: [course("track", "road")],
      shapes: {
        track: {
          kind: "path",
          vertices: [
            [2, 2],
            [30, 30],
            [62, 30],
          ],
        },
      },
    });
    expect(tile(7, 7)).toMatchObject({ road: true, vegetation: 0 });
    expect(tile(15, 7)?.road).toBe(true);
    expect(plan.tiles.some((t) => t.vegetation > 0)).toBe(true);
  });
  it("06 imposes height and a directional separation on an abstract shelter", async () => {
    const { get } = await generate({
      items: [{ ...item("watch", "shelter"), floors: 7 }, item("pump", "well")],
      links: [link("watch", "north", "pump", 6)],
    });
    expect(get("watch").floors).toBe(7);
    expect(get("pump").at[1] - get("watch").at[1]).toBeGreaterThanOrEqual(6);
  });
  it("07 changes the workplace style without changing the neighbourhood", async () => {
    const { get } = await generate({
      items: [{ ...item("tools", "work"), style: modern }, item("inn", "house")],
    });
    expect(get("tools").style).toEqual(modern);
    expect(get("inn").style).toEqual(style);
  });
  it("08 respects independently bounded parcels", async () => {
    const { get } = await generate({
      items: [
        { ...item("a", "shelter"), region: [0, 0, 5, 5] },
        { ...item("b", "work"), region: [11, 11, 19, 19] },
      ],
    });
    expect(get("a").at[0]).toBeLessThanOrEqual(4);
    expect(get("b").at[0]).toBeGreaterThanOrEqual(11);
  });
  it("09 places a vessel on its exact wet pin", async () => {
    const { get, tile } = await generate({
      samples: river,
      items: [item("dock", "moor", [10, 8])],
    });
    expect(get("dock")).toMatchObject({ at: [10, 8], support: "water" });
    expect(tile(10, 8)?.water).toBe(true);
  });
  it("10 solves two opposing distance inequalities", async () => {
    const { dist } = await generate({
      items: [item("bed", "sleep"), item("tools", "storage"), item("vendor", "trade")],
      links: [link("bed", "apart", "vendor", 9), link("tools", "near", "bed", 2)],
    });
    expect(dist("bed", "vendor")).toBeGreaterThanOrEqual(9);
    expect(dist("bed", "tools")).toBeLessThanOrEqual(2);
  });
  it("11 realizes graph edges around excluded ground", async () => {
    const { plan, request } = await generate({
      items: [item("a", "well", [3, 8]), item("b", "lamp", [15, 8]), item("c", "bench", [12, 12])],
      samples: run.slice(2, 12).map((z) => sample([8, z], "exclude")),
      shapes: {
        route: {
          kind: "graph",
          nodes: ["a", "b", "c"],
          directed: false,
          edges: [
            { id: "one", from: "a", to: "b" },
            { id: "two", from: "b", to: "c" },
          ],
        },
      },
      extra: [author.require("stops", "site:network", author.shape("route"))],
    });
    expect(request.links).toHaveLength(2);
    expect(plan.tiles.some((t) => t.excluded && t.road)).toBe(false);
    expect(plan.tiles.some((t) => t.road)).toBe(true);
  });
  it("12 projects coarse survey cells onto the finer surface", async () => {
    const { tile } = await generate({
      relief: 12,
      samples: [sample([0, 0], "height", 0), sample([6, 6], "rock", 1)],
      extra: [author.require("high", "site:paint", author.shape("ridge"))],
      shapes: {
        ridge: {
          kind: "field",
          channel: "site:paint.height",
          unit: "1",
          origin: [0, 0],
          cellSize: 12,
          bounds: [0, 0, 6, 6],
          interpolation: "cellConstant",
          samples: [[2, 2, 1]],
        },
      },
    });
    for (let z = 6; z < 9; z++) for (let x = 6; x < 9; x++) expect(tile(x, z)?.y).toBe(12);
    expect(tile(6, 6)?.rock).toBe(1);
    expect(tile(0, 0)?.y).toBe(0);
  });
  it("13 shares a supplied light across two independent slots", async () => {
    const { plan, dist } = await generate({
      items: [item("a", "trade", [5, 7]), item("b", "trade", [9, 7]), item("light", "lamp")],
      extra: [use("a", "light"), use("b", "light")],
    });
    expect(forms(plan)).toEqual(["lamp", "stall", "stall"]);
    expect(Math.max(dist("a", "light"), dist("b", "light"))).toBeLessThanOrEqual(5);
  });
  it("14 constrains the complete footprint to a triangular reserve", async () => {
    const { get } = await generate({
      items: [item("lodge", "house")],
      extra: [author.require("parcel", "site:inside", author.ref("lodge"), author.shape("border"))],
      shapes: {
        border: {
          kind: "region",
          vertices: [
            [0, 0],
            [48, 0],
            [0, 48],
          ],
        },
      },
    });
    const [x, z] = get("lodge").at;
    expect(x + z + 3).toBeLessThanOrEqual(12);
  });
});
describe("independent recombinations", () => {
  it("15 groups exploration and supplies in wooded hills with a natural lake", async () => {
    const { plan, dist } = await generate({
      items: [item("mouth", "explore"), item("supplies", "storage")],
      relief: 9,
      vegetation: 0.65,
      lakes: 1,
      links: [link("mouth", "near", "supplies", 5)],
    });
    expect(plan.lakes).toHaveLength(1);
    expect(dist("mouth", "supplies")).toBeLessThanOrEqual(5);
    expect(plan.tiles.some((t) => t.vegetation > 0)).toBe(true);
  });
  it("16 orders three distinct services around an anchored mooring", async () => {
    const { get } = await generate({
      items: [item("beacon", "light"), item("dock", "moor", [10, 7]), item("rest", "rest")],
      samples: river,
      links: [link("beacon", "west", "dock", 2), link("dock", "west", "rest", 3)],
    });
    expect(get("beacon").at[0]).toBeLessThanOrEqual(8);
    expect(get("rest").at[0]).toBeGreaterThanOrEqual(13);
  });
  it("17 applies a typed local finish to the inferred users of a work surface", async () => {
    const { plan, get } = await generate({
      items: [item("reading", "work")],
      rules: [
        {
          id: "local:contrast",
          match: {
            type: siteType("rest"),
            as: "visitor",
            within: { ref: "reading" },
            via: supportRelation,
          },
          derive: [
            author.require(
              "colour",
              "site:finish",
              author.variable("visitor"),
              modern.period,
              modern.richness,
              modern.hue,
            ),
          ],
        },
      ],
    });
    expect(plan.placed.find((i) => i.id !== "reading")?.style).toEqual(modern);
    expect(get("reading").style).toEqual(style);
  });
  it("18 crosses a winding centreline between shelters with unequal heights and finishes", async () => {
    const { get, plan } = await generate({
      items: [
        item("hut", "shelter", [3, 9]),
        { ...item("high", "shelter", [16, 12]), floors: 8, style: modern },
      ],
      extra: [course("bend", "water")],
      shapes: {
        bend: {
          kind: "path",
          vertices: [
            [38, 2],
            [45, 32],
            [31, 55],
            [37, 78],
          ],
        },
      },
      links: [link("hut", "connect", "high")],
    });
    expect(plan.tiles.some((t) => t.bridge)).toBe(true);
    expect(get("high")).toMatchObject({ floors: 8, style: modern });
    expect(get("hut").style).toEqual(style);
  });
  it("19 reserves a garden next to a protected rectangle and a clear strip", async () => {
    const { dist, tile, get } = await generate({
      vegetation: 0.7,
      items: [{ ...item("shade", "shade"), region: [5, 7, 8, 9] }, item("seat", "rest")],
      samples: [
        ...run.map((x) => sample([x, 3], "clear")),
        ...run.slice(9, 14).flatMap((x) => run.slice(5, 13).map((z) => sample([x, z], "exclude"))),
      ],
      links: [link("shade", "near", "seat", 2)],
    });
    expect(dist("shade", "seat")).toBeLessThanOrEqual(2);
    for (const x of run) expect(tile(x, 3)?.vegetation).toBe(0);
    expect(tile(...get("seat").at)?.excluded).toBe(false);
  });
  it("20 combines implicit seating and an explicit expedition entrance", async () => {
    const { plan, get, dist } = await generate({
      items: [
        item("entry", "explore", [6, 7]),
        item("roof", "shelter"),
        item("sleep", "sleep"),
        item("tools", "work"),
        item("beacon", "light"),
      ],
      links: [
        link("entry", "near", "beacon", 5),
        link("entry", "near", "roof", 8),
        link("sleep", "near", "roof", 6),
        link("tools", "near", "sleep", 4),
      ],
    });
    expect(plan.placed).toHaveLength(6);
    expect(get("entry").at).toEqual([6, 7]);
    expect(dist("entry", "beacon")).toBeLessThanOrEqual(5);
  });
});
describe("anti-memorization controls", () => {
  it("changes names, input order, seed, spacing and pins without altering obligations", async () => {
    for (const [n, seed] of ["1", "7654321", "340282366920938463463374607431768211455"].entries()) {
      const a = "any" + String(n),
        b = "other" + String(n),
        items = [item(a, "work", [4 + n, 4]), item(b, "trade", [12 + n, 10])];
      const { get, plan } = await generate({
        seed,
        cellSize: 1.5 + n,
        items: n === 1 ? items.reverse() : items,
        links: [link(a, "connect", b)],
        samples: river,
      });
      expect(get(a).at).toEqual([4 + n, 4]);
      expect(get(b).at).toEqual([12 + n, 10]);
      expect(forms(plan)).toEqual(["bench", "lamp", "stall", "table"]);
    }
  });
  it("tries another registered construction after a rejected physical alternative", async () => {
    const attempts: string[] = [];
    const { journal, result } = await submit(
      { items: [item("object", "shelter", [6, 7])] },
      (r) => {
        attempts.push(r.items[0]?.form ?? "");
        return Promise.resolve(
          r.items[0]?.width === 1
            ? solveSite(r)
            : { kind: "Unresolved", reason: "RejectedAssignment", detail: "Unavailable footprint" },
        );
      },
    );
    expect(result.kind).toBe("Committed");
    expect(attempts.length).toBeGreaterThan(1);
    expect((await restoreSite(journal)).plan.placed[0]?.form).toBe("tent");
  });
  it("does not commit conflicting pins, a dry boat, impossible floors or a weakened line", async () => {
    for (const input of [
      { items: [item("a", "lamp", [6, 6]), item("b", "seat", [6, 6])] },
      { items: [item("c", "moor", [4, 6])], samples: [sample([4, 6], "water", 0)] },
      { items: [{ ...item("d", "shelter"), floors: 14 }] },
      {
        samples: [sample([2, 2], "water", 0)],
        shapes: {
          line: {
            kind: "path",
            vertices: [
              [10, 2],
              [10, 22],
            ],
          },
        },
        extra: [course("line", "water")],
      },
    ] satisfies Inputs[]) {
      const { result, journal } = await submit(input);
      expect(result.kind).toBe("Unresolved");
      expect(journal.head().revision).toBe(0);
    }
  });
  it("rejects a worker witness which moves a named pin and publishes nothing", async () => {
    const { journal, result } = await submit({ items: [item("a", "bench", [4, 5])] }, (request) => {
      const out = solveSite(request);
      if (out.kind !== "Witness") throw Error("Missing control witness");
      return Promise.resolve({
        ...out,
        plan: { ...out.plan, placed: out.plan.placed.map((p) => ({ ...p, at: [7, 7] as Cell })) },
      });
    });
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head().revision).toBe(0);
  });
});

it("keeps physical use distance and facing when a pinned work surface is placed on a coarse grid", async () => {
  for (const cellSize of [1, 1.5, 4, 10]) {
    const { journal, result } = await submit({
      size: 10,
      cellSize,
      items: [item("counter", "work", [5, 5])],
      relief: 2,
    });
    expect(result.kind).toBe("Committed");
    const { plan, request } = await restoreSite(journal);
    const worker = plan.placed.find((p) => p.id !== "counter");
    if (!worker) throw Error("Missing derived rest point");
    const seat = journal.read().asset(parseDurableId("site:" + worker.id, ""))?.pose;
    const counter = journal.read().asset(parseDurableId("site:counter", ""))?.pose;
    if (!seat || !counter) throw Error("Missing native construction poses");
    expect(counter.position[0]).toBe(5.5 * cellSize);
    expect(counter.position[2]).toBe(5.5 * cellSize);
    const [x, , z] = rotateVector([0, 0, 1], seat.rotation);
    const dx = counter.position[0] - seat.position[0],
      dz = counter.position[2] - seat.position[2];
    expect(x * dx + z * dz).toBeCloseTo(0.94, 6);
    expect(seat.position[1]).toBe(counter.position[1]);
    // Check that both render levels and the World position agree on the two sides of the joint.
    for (const level of ["near", "far"] as const) {
      const bodies = buildSiteGeometry(plan, level).owners;
      const top = bodies.find((o) => o.id === "counter")?.bounds,
        base = bodies.find((o) => o.id === worker.id)?.bounds;
      if (!top || !base) throw Error("Geometry owner missing");
      const along = (b: typeof top) => [b.min[0] * x + b.min[2] * z, b.max[0] * x + b.max[2] * z];
      const gap = Math.min(...along(top)) - Math.max(...along(base));
      expect(gap).toBeGreaterThan(0.05);
      expect(gap).toBeLessThan(0.55);
    }
    expect(
      verifySite(request, {
        ...plan,
        placed: plan.placed.map((p) =>
          p.id === worker.id ? { ...p, turn: ((p.turn + 1) % 4) as typeof p.turn } : p,
        ),
      }),
    ).toBe(false);
  }
});

it("intersects two parcels at fractional scale without allocating a cell list per rectangle", async () => {
  for (const cellSize of [1.1, 1.3, 2.7]) {
    const { get } = await generate({
      cellSize,
      size: 23,
      items: [{ ...item("window", "gather", [5, 6]), region: [2, 4, 7, 8] }],
      shapes: {
        second: {
          kind: "volume",
          min: [4 * cellSize, -64, cellSize],
          max: [7 * cellSize, 256, 10 * cellSize],
        },
      },
      extra: [
        author.require("second", "site:inside", author.ref("window"), author.shape("second")),
      ],
    });
    expect(get("window")).toMatchObject({ at: [5, 6], region: [4, 4, 6, 8] });
    expect(get("window").turn % 2).toBe(1);
    expect(get("window").allowedCells).toBeUndefined();
  }
});
it("checks conflicting uses against the actual pose, occupied envelope and port capacity", async () => {
  const a = item("a", "work", [4, 4]),
    b = item("b", "rest");
  const extra = [use("a", "b")];
  for (const settings of [
    { cellSize: 10, items: [a, { ...b, pin: [4, 6] as Cell }], extra },
    { cellSize: 10, items: [a, b], extra, links: [link("a", "apart", "b", 1)] },
    { cellSize: 1.8, items: [a, { ...b, region: [4, 5, 4, 5] as const }], extra },
    { cellSize: 2, items: [a, b, item("c", "work")], extra: [...extra, use("c", "b")] },
  ]) {
    const { result, journal } = await submit({ ...settings, size: 9 });
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
  const { plan } = await generate({
    cellSize: 1,
    size: 9,
    items: [a, { ...b, pin: [4, 5] }],
    extra,
  });
  expect(plan.placed.every((p) => p.joint?.inset === 0)).toBe(true);
});

it("fences cold recovery against a substituted receipt even when the two history prefixes agree", async () => {
  const { journal, root } = await submit({ items: [item("unit", "well")] });
  const saved = journal.captureRootCheckpoint();
  const hash = "0".repeat(64);
  const changed = {
    ...saved,
    batches: saved.batches.map((batch) => ({ ...batch, outcome: { ...batch.outcome, hash } })),
    receipts: saved.receipts.map((r) =>
      r.kind === "Committed" ? { ...r, outcome: { ...r.outcome, hash } } : r,
    ),
  };
  const recovered = WorldJournal.recover(root, changed);
  await expect(restoreSite(recovered)).rejects.toThrow("intent mismatch");
});

it("expands a newly required service on the original role before matching scope slots", async () => {
  const role = item("venue", "shelter");
  const service = author.require("purpose", "site:use.gather", author.ref(role.id));
  for (const extra of [[service], [service, author.require("entire", siteNeed("gather"))]]) {
    const { plan, get, decisions } = await generate({ items: [role], extra });
    expect(decisions.find((d) => d.id === "venue")).toMatchObject({
      requested: "site:Shelter",
      uses: ["site:Gather"],
    });
    expect(decisions.find((d) => d.id !== "venue")?.supports).toEqual([
      { rule: "site:require.gather.rest", source: "venue", via: "purpose" },
    ]);
    expect(forms(plan)).toEqual(["bench", "hall"]);
    expect(get("venue").form).toBe("hall");
  }
  const explicit = await generate({
    items: [role, item("reserve", "seat")],
    extra: [use("venue", "reserve"), service],
  });
  expect(forms(explicit.plan)).toEqual(["hall", "seat"]);
  const without = await generate({ items: [role] });
  expect(forms(without.plan)).toEqual(["house"]);
});

it("rejects a false service edge even when a separate generated role could fulfil the use", async () => {
  for (const [from, to] of [
    ["work", "rock"],
    ["trade", "bench"],
    ["lamp", "stall"],
  ] as const) {
    const { result, journal } = await submit({
      items: [item("need", from), item("supply", to)],
      links: [{ from: "need", to: "supply", kind: "servedBy" }],
    });
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
  }
});

it.each([
  "8b0aa1c4454a9325e221b855443fa7823f5a6c143cc7374140c5a419290a28fa",
  "aba229019d0b07cb14045cf54dcac168069420abdba4a935e3352c878e63563c",
  "356519ecdc05143c5e77e703bdf6ead7d41e977a4bd3460e745c4106a1a19128",
])("refuses to silently upgrade historical service and road evidence (%s)", async (catalog) => {
  const legacy = new WorldJournal({ ...(await source()), catalog });
  await expect(siteGeneration(legacy)).rejects.toThrow("Unsupported site edition");
});

it("bounds background cover independently, while exact paint overrides its own channel", async () => {
  for (const cover of [{ vegetation: 1 }, { rock: 1 }]) {
    const { journal, result } = await submit({}, (request) => {
      const out = solveSite(request);
      if (out.kind !== "Witness") throw Error("Missing bare terrain");
      return Promise.resolve({
        ...out,
        plan: {
          ...out.plan,
          tiles: out.plan.tiles.map((t, i) => (i === 0 ? { ...t, ...cover } : t)),
        },
      });
    });
    expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
    expect(journal.head().revision).toBe(0);
  }
  const { tile } = await generate({ samples: [sample([0, 0], "forest"), sample([1, 1], "rock")] });
  expect(tile(0, 0)).toMatchObject({ vegetation: 1, rock: 0 });
  expect(tile(1, 1)).toMatchObject({ vegetation: 0, rock: 1 });
});

describe("necessary projection bounds before terrain search", () => {
  it.each(["west", "north"] as const)(
    "propagates a reversed %s chain and rejects only its inconsistent variants",
    async (axis) => {
      const at = (n: number): Cell => (axis === "west" ? [n, 8] : [8, n]);
      const ids = Array.from({ length: 7 }, (_, i) => "station" + String(i));
      const items = ids.map((id, i) =>
        item(id, i % 2 ? "bench" : "light", i === 0 ? at(2) : undefined),
      );
      const sequence = ids
        .slice(1)
        .flatMap((to, i) => {
          const from = ids[i];
          if (!from) throw Error("Missing neighbour");
          return [link(from, axis, to, 2), link(from, "near", to, 2)];
        })
        .reverse();
      const good = await submit({ items, links: sequence });
      expect(good.result.kind).toBe("Committed");
      const { plan } = await restoreSite(good.journal);
      for (const [index, id] of ids.entries()) {
        expect(plan.placed.find((p) => p.id === id)?.at).toEqual(at(2 + 2 * index));
      }
      for (const conflict of [
        link("station6", axis, "station2"),
        link("station6", "near", "station0", 11.99),
        link("station0", axis, "station6", 19),
      ]) {
        const { result, journal } = await submit(
          { size: 20, items: [...items].reverse(), links: [...sequence, conflict] },
          (request) =>
            // The allowance fits propagation but is smaller than a single terrain pass.
            Promise.resolve(solveSite(request, { maxWork: 300 })),
        );
        expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
        expect(journal.head().revision).toBe(0);
      }
    },
  );
  it("reserves exhaustion for incomplete propagation and classifies fixed habitat conflicts", async () => {
    const items = [item("vine", "shade"), item("rest", "bench"), item("source", "well")];
    const links = [
      link("vine", "west", "rest"),
      link("rest", "west", "source"),
      link("source", "west", "vine"),
    ];
    for (const [maxWork, reason] of [
      [8, "BudgetExceeded"],
      [30, "RejectedAssignment"],
    ] as const) {
      const { result, journal } = await submit({ items, links }, (request) =>
        Promise.resolve(solveSite(request, { maxWork })),
      );
      expect(result).toMatchObject({ kind: "Unresolved", reason });
      expect(journal.head().revision).toBe(0);
    }
    for (const [form, value] of [
      ["boat", 0],
      ["bench", 1],
    ] as const) {
      const pin: Cell = [11, 4];
      const { result, journal } = await submit(
        { items: [item("supply", form, pin)], samples: [sample(pin, "water", value)] },
        (request) => Promise.resolve(solveSite(request, { maxWork: 4 })),
      );
      expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
      expect(journal.head().revision).toBe(0);
    }
  });
});

describe("declared coverage of whole-site uses", () => {
  it("retains exact pins and distinct role identities across equivalent scope goals", async () => {
    const from = item("signal", "lamp", [3, 4]);
    const to = item("return", "light", [14, 9]);
    const service = item("press", "work", [6, 10]);
    const supply = item("spring", "well", [2, 12]);
    for (const items of [
      [from, to, service, supply],
      [supply, service, to, from],
    ]) {
      const { plan, decisions, get } = await generate({
        items,
        extra: [
          author.require("area", siteNeed("light")),
          author.require("also", siteNeed("light")),
          author.require("craft", siteNeed("work")),
          author.require("water", siteNeed("waterSource")),
        ],
      });
      expect(forms(plan)).toEqual(["bench", "lamp", "lamp", "table", "well"]);
      for (const i of items) expect(get(i.id).at).toEqual(i.pin);
      expect(decisions.find((d) => d.id === service.id)?.uses).toEqual(["site:Work"]);
      expect(decisions.find((d) => d.requested === "site:Rest")?.supports).toEqual([
        { rule: "site:require.work.rest", source: service.id },
      ]);
    }
  });

  it("honours an explicit scope witness while a separate consumer can reuse an eligible light", async () => {
    const { plan, decisions, edges } = await generate({
      items: [item("a", "lamp"), item("b", "light"), item("c", "trade")],
      extra: [
        author.require("requested", siteNeed("light")),
        author.require("chosen", "site:use.light", author.ref("b")),
      ],
    });
    expect(decisions.find((d) => d.id === "a")?.uses).toEqual([]);
    expect(decisions.find((d) => d.id === "b")?.uses).toEqual(["site:Light"]);
    expect(forms(plan)).toEqual(["lamp", "lamp", "stall"]);
    expect(edges).toHaveLength(1);
    expect(edges[0]).toMatchObject({ from: "site:c", relation: supportRelation });
    expect(["site:a", "site:b"]).toContain(edges[0]?.to);
  });

  it("can admit a named terrain root while retaining the scope's ground requirement", async () => {
    const root = await source();
    const journal = new WorldJournal(root);
    const { draft } = await submit({});
    const input = { ...draft, entities: [{ id: "survey", type: "site:Surface", reuse: "new" }] };
    const host = await siteGeneration(journal);
    expect((await host.handle(canonicalJson(input), abort)).kind).toBe("Committed");
    expect(
      journal
        .read()
        .byType("site:Surface", undefined, 2)
        .map((e) => e.id),
    ).toEqual(["site:survey"]);
    expect((await restoreSite(journal)).plan.placed).toHaveLength(0);
  });
});

it("keeps exact bounds after translating two working positions across a river", async () => {
  const { plan, get } = await generate({
    size: 12,
    cellSize: 1.3,
    items: [
      { ...item("first", "work"), region: [1, 4, 2, 4] },
      item("westSeat", "seat", [1, 4]),
      { ...item("second", "work"), region: [8, 4, 9, 4] },
      item("eastSeat", "seat", [8, 4]),
    ],
    samples: Array.from({ length: 12 }, (_, z) => sample([5, z], "water")),
    links: [
      { from: "first", to: "westSeat", kind: "servedBy" },
      { from: "second", to: "eastSeat", kind: "servedBy" },
      link("first", "near", "second", 7),
      link("first", "west", "second", 7),
      link("first", "connect", "second"),
    ],
  });
  expect(plan.tiles.some((tile) => tile.bridge)).toBe(true);
  expect(get("first").at).toEqual([2, 4]);
  expect(get("second").at).toEqual([9, 4]);
  expect(get("first").joint?.inset).toBeCloseTo(0.36, 12);
  expect(get("second").joint?.inset).toBe(get("first").joint?.inset);
});

it("checks the final grade of the full support patch on a worker proposal", async () => {
  const { result, journal } = await submit(
    { size: 9, relief: 8, items: [item("exhibit", "storage", [4, 4])] },
    (r) => {
      const solved = solveSite(r);
      if (solved.kind !== "Witness") throw Error("Missing valid support");
      const { plan } = solved;
      const tiles = plan.tiles.map((t, i) =>
        i === 3 * r.size + 3 ? { ...t, y: t.y > 4 ? 0 : 8 } : t,
      );
      return Promise.resolve({ ...solved, plan: { ...plan, tiles } });
    },
  );
  expect(result).toMatchObject({ kind: "Unresolved", reason: "RejectedAssignment" });
  expect(journal.head().revision).toBe(0);
});

describe("activity requirements and inactive forms", () => {
  it.each([
    ["table", "work", "bench"],
    ["stall", "trade", "lamp"],
    ["pad", "landing", "lamp"],
    ["hall", "gather", "bench"],
  ] as const)("keeps %s idle until its use is required", async (form, goal, support) => {
    const items = [item("owner", form, [6, 7])];
    expect(forms((await generate({ items })).plan)).toEqual([form]);
    for (const extra of [
      [author.require("assigned", "site:use." + goal, author.ref("owner"))],
      [author.require("activity", siteNeed(goal))],
    ]) {
      const active = await generate({ items, extra });
      expect(forms(active.plan)).toEqual([form, support].sort());
      expect(active.get("owner").at).toEqual([6, 7]);
      expect(active.decisions.find((d) => d.id !== "owner")?.supports).toMatchObject([
        {
          source: "owner",
          rule: "site:require." + goal + "." + (support === "lamp" ? "light" : "rest"),
        },
      ]);
    }
  });

  it("equips one eligible surface and reuses the independently named compatible bench", async () => {
    const bare = [item("a", "table"), item("b", "table"), item("spare", "bench")];
    const ask = author.require("activity", siteNeed("work"));
    const existential = await generate({ items: bare, extra: [ask] });
    expect(existential.edges).toHaveLength(1);
    expect(existential.edges[0]?.to).toBe("site:spare");
    expect(
      [existential.get("a"), existential.get("b")].filter((piece) => piece.joint),
    ).toHaveLength(1);
    expect(forms(existential.plan)).toEqual(["bench", "table", "table"]);
    const chosen = await generate({
      items: bare,
      extra: [ask, author.require("purpose", "site:use.work", author.ref("b"))],
    });
    expect(chosen.get("a").joint).toBeUndefined();
    expect(chosen.get("spare").joint?.peer).toBe("b");
    expect(chosen.get("b").joint?.peer).toBe("spare");
    expect(forms(chosen.plan)).toEqual(["bench", "table", "table"]);
    const mixed = await generate({ items: [...bare, item("active", "work")], extra: [ask] });
    expect(mixed.get("active").joint?.peer).toBe("spare");
    for (const name of ["a", "b"]) expect(mixed.get(name).joint).toBeUndefined();
    expect(mixed.plan.placed).toHaveLength(4);
  });
});

describe("directed service guards on the chosen branch", () => {
  const reach = author.ref("desk"),
    partner = author.variable("user");
  const match = {
    type: siteType("rest"),
    as: "user",
    within: { ref: "desk" },
    via: supportRelation,
  };
  const colour = author.require(
    "tone",
    "site:finish",
    partner,
    modern.period,
    modern.richness,
    modern.hue,
  );
  for (const reversed of [false, true]) {
    it("reads ordered relation membership with reversed = " + String(reversed), async () => {
      const guard = { op: supportRelation, args: reversed ? [partner, reach] : [reach, partner] };
      const observed: GenerationEvidence[] = [];
      const { plan, get, edges } = await generate(
        {
          items: [item("desk", "work")],
          rules: [
            {
              id: "local:conditional",
              match,
              guard,
              derive: [colour, author.require("use", "site:use.rest", partner)],
            },
          ],
        },
        (report) => {
          observed.push(report);
        },
      );
      const seat = plan.placed.find((piece) => piece.id !== "desk");
      expect(get("desk").style).toEqual(style);
      expect(seat?.style).toEqual(reversed ? style : modern);
      expect(edges).toEqual([
        { from: "site:desk", relation: supportRelation, to: "site:" + String(seat?.id) },
      ]);
      expect(seat?.joint?.peer).toBe("desk");
      expect(observed).toHaveLength(1);
      const effects = observed[0]?.effects;
      if (reversed) expect(effects).toEqual([]);
      else {
        expect(effects?.map((e) => e.detail)).toMatchObject([
          { effect: "tone", arguments: [seat?.id, modern.period, modern.richness, modern.hue] },
          { effect: "use", arguments: [seat?.id] },
        ]);
        expect(
          effects?.every((e) => e.rule === "local:conditional" && e.roles.includes("desk")),
        ).toBe(true);
        const service = observed[0]?.expanded?.ir.constraints.find(
          (c) => c.expression.kind === "call" && c.expression.op === supportRelation,
        );
        expect(effects?.[0]?.premises).toEqual([{ kind: "constraint", id: service?.id }]);
        expect(effects?.[0]?.detail).toMatchObject({
          premises: [service?.id],
          membership: { from: "desk", relation: supportRelation, to: seat?.id },
        });
      }
    });
  }
  it("leaves an unmeasured spatial guard unresolved without publishing the membership as evidence", async () => {
    let placements = 0;
    const reports: GenerationEvidence[] = [];
    const { journal, result } = await submit(
      {
        items: [item("desk", "work")],
        rules: [
          {
            id: "local:needsMeasurement",
            match,
            guard: { op: "site:near", args: [reach, partner, 3] },
            derive: [colour],
          },
        ],
      },
      (request, signal) => {
        placements++;
        return Promise.resolve(solveSite(request, { signal }));
      },
      (report) => {
        reports.push(report);
      },
    );
    expect(result).toMatchObject({ kind: "Unresolved", reason: "IncompleteContext" });
    expect(placements).toBe(0);
    expect(journal.head().revision).toBe(0);
    expect(reports).toEqual([]);
  });
  it("links both directed premises when a different owner shares the matched service", async () => {
    const reports: GenerationEvidence[] = [];
    const helper = author.variable("light");
    await generate(
      {
        items: [item("market", "trade"), item("strip", "landing"), item("beacon", "lamp")],
        extra: [use("market", "beacon"), use("strip", "beacon")],
        rules: [
          {
            id: "local:shared",
            match: {
              type: siteType("light"),
              as: "light",
              within: { ref: "market" },
              via: supportRelation,
            },
            guard: { op: supportRelation, args: [author.ref("strip"), helper] },
            derive: [author.require("lightCheck", "site:use.light", helper)],
          },
        ],
      },
      (report) => {
        reports.push(report);
      },
    );
    expect(reports[0]?.effects).toMatchObject([
      {
        rule: "local:shared",
        roles: ["market", "beacon", "strip"],
        premises: [
          { kind: "constraint", id: "serve.market" },
          { kind: "constraint", id: "serve.strip" },
        ],
      },
    ]);
  });
});

it("reports just the committed service assignment after discarding a matched branch", async () => {
  const stations = ["potter", "painter"];
  const input: Inputs = {
    items: [...stations.map((id) => item(id, "table")), item("stool", "bench")],
    extra: [author.require("task", siteNeed("work"))],
    rules: stations.map((id) => ({
      id: "local:" + id,
      match: { type: siteType("rest"), as: "seat", within: { ref: id }, via: supportRelation },
      derive: [author.require("finish", "site:finish", author.variable("seat"), 0.5, 0.8, 14)],
    })),
  };
  let refused: string | undefined;
  const reports: GenerationEvidence[] = [];
  const { root, journal, result } = await submit(
    input,
    (request, signal) => {
      const station = request.items.find((i) => stations.includes(i.id) && i.joint)?.id;
      refused ??= station;
      if (station === refused)
        return Promise.resolve({
          kind: "Unresolved",
          reason: "RejectedAssignment",
          detail: "This owner has no placement",
        });
      return Promise.resolve(solveSite(request, { signal }));
    },
    (report) => {
      reports.push(report);
    },
  );
  expect(result.kind).toBe("Committed");
  expect(refused).toBeDefined();
  expect(reports).toHaveLength(1);
  const winner = stations.find((id) => id !== refused);
  expect(reports[0]?.effects).toMatchObject([
    { kind: "local", rule: "local:" + String(winner), roles: [winner, "stool"] },
  ]);
  expect(
    reports[0]?.expanded?.provenance.some((n) => n.supports.some((s) => s.source.id === "task")),
  ).toBe(true);
  const cold = WorldJournal.recover(root, journal.captureRootCheckpoint());
  const restored: GenerationEvidence[] = [];
  const record = await restoreSite(cold, (report) => {
    restored.push(report);
  });
  expect(record.edges).toEqual([
    { from: "site:" + String(winner), relation: supportRelation, to: "site:stool" },
  ]);
  expect(restored[0]?.partial).toBe(true);
  expect(restored[0]?.expanded).toBeUndefined();
  expect(restored[0]?.entities).toEqual(reports[0]?.entities);
  expect(restored[0]?.effects.every((e) => e.kind === "pack")).toBe(true);
  expect(restored[0]?.effects.length).toBeGreaterThan(0);
});

it.each(["throw", "reject"])(
  "keeps an observer %s outside commitment and checkpoint readback",
  async (failure) => {
    const input: Inputs = {
      items: [{ ...item("pear", "tree"), amount: [2, 2] }],
      features: [{ id: "grove", kind: "forest", area: 4 }],
    };
    const plain = await submit(input);
    const reports: GenerationEvidence[] = [];
    const broken = (report: GenerationEvidence) => {
      reports.push(report);
      if (failure === "reject") return Promise.reject(new Error("Detached inspector"));
      throw Error("Detached inspector");
    };
    const inspected = await submit(input, undefined, broken);
    expect(inspected.result.kind).toBe("Committed");
    expect(inspected.journal.captureRootCheckpoint()).toEqual(
      plain.journal.captureRootCheckpoint(),
    );
    const record = await restoreSite(inspected.journal, broken);
    expect(reports).toHaveLength(2);
    expect(
      reports[0]?.entities
        .filter((e) => e.group === "pear")
        .map((e) => e.role)
        .sort(),
    ).toEqual(record.plan.placed.map((e) => e.id).sort());
    expect(reports[0]?.entities.find((e) => !e.group)?.detail).toMatchObject({
      features: [{ id: "grove", kind: "forest", cells: 4 }],
    });
  },
);

describe("existential owner and member choices under exact physical pins", () => {
  it.each([
    ["aClosed", "zOpen", 49203, false],
    ["zClosed", "aOpen", 60491, true],
  ] as const)(
    "selects the usable owner when the blocked owner is %s",
    async (blocked, open, seed, reverse) => {
      const items = [
        item(blocked, "table", [0, 0]),
        item(open, "table", [7, 7]),
        item("reservedSeat", "bench", [7, 8]),
      ];
      const sketch = {
        items: reverse ? items.reverse() : items,
        seed,
        cellSize: 1,
        samples: [sample([1, 0], "exclude"), sample([0, 1], "exclude")],
      };
      const demand = author.require("workAnywhere", siteNeed("work"));
      const { plan, get, edges } = await generate({ ...sketch, extra: [demand] });
      expect(forms(plan)).toEqual(["bench", "table", "table"]);
      expect(get(blocked)).toMatchObject({ at: [0, 0] });
      expect(get(blocked).joint).toBeUndefined();
      expect(get(open)).toMatchObject({ at: [7, 7], joint: { peer: "reservedSeat" } });
      expect(get("reservedSeat")).toMatchObject({ at: [7, 8], joint: { peer: open } });
      expect(edges).toEqual([
        { from: "site:" + open, relation: supportRelation, to: "site:reservedSeat" },
      ]);
      const fixed = await submit({
        ...sketch,
        extra: [demand, author.require("onlyBlocked", "site:use.work", author.ref(blocked))],
      });
      expect(fixed.result.kind).toBe("Unresolved");
      expect(fixed.journal.head().revision).toBe(0);
    },
  );
  it("keeps a reserved partner at its owner and assigns the other work surface a reachable free partner", async () => {
    const { get, edges, plan } = await generate({
      cellSize: 1,
      seed: 38102,
      items: [
        item("second", "work", [13, 8]),
        item("secondSeat", "seat", [13, 9]),
        item("first", "work", [5, 6]),
        item("firstSeat", "bench", [5, 7]),
      ],
      extra: [use("first", "firstSeat")],
    });
    expect(plan.placed).toHaveLength(4);
    for (const id of ["first", "second"]) {
      expect(get(id).joint?.peer).toBe(id + "Seat");
      expect(get(id + "Seat").joint?.peer).toBe(id);
      expect(edges).toContainEqual({
        from: "site:" + id,
        relation: supportRelation,
        to: "site:" + id + "Seat",
      });
    }
  });
});

describe("conditional re-entry into the common goal agenda", () => {
  const active = (reverse = false): NonNullable<GenerationDraft["rules"]>[number] => {
    const light = author.variable("signal"),
      market = author.ref("vendor");
    return {
      id: "local:evening",
      match: {
        type: siteType("light"),
        as: "signal",
        within: { ref: "vendor" },
        via: supportRelation,
      },
      guard: { op: supportRelation, args: reverse ? [light, market] : [market, light] },
      derive: [
        author.require("open", "site:use.work", author.ref("counter")),
        author.require("cover", siteNeed("shelter")),
      ],
    };
  };
  const items = [item("vendor", "trade"), item("counter", "table")];
  it.each([45, 731, 1281])(
    "derives another activity, its contact and an independent scope goal at seed %i",
    async (seed) => {
      const { plan, get, edges } = await generate({ seed, items, rules: [active()] });
      expect(plan.placed).toHaveLength(5);
      expect(get("counter").joint?.peer).toBeDefined();
      expect(edges).toHaveLength(2);
      expect(
        plan.placed.some((piece) => ["house", "hall", "tent", "tower"].includes(piece.form)),
      ).toBe(true);
      const idle = await generate({ seed, items: items.slice().reverse(), rules: [active(true)] });
      expect(idle.plan.placed).toHaveLength(3);
      expect(idle.get("counter").joint).toBeUndefined();
    },
  );
  it("retains a hard prohibition on the newly activated service and writes nothing", async () => {
    const { journal, result } = await submit({
      items,
      rules: [active()],
      extra: [author.require("ban", "site:limit", "rest", 0)],
    });
    expect(result.kind).toBe("Unresolved");
    expect(journal.head().revision).toBe(0);
    expect(journal.batches(undefined, 2)).toEqual([]);
  });
});
