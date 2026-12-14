import { describe, expect, it } from "vitest";
import { author, canonicalJson, parseDurableId, parseWorldSeed } from "@scenurgy/contracts";
import type { ConstraintDraft } from "@scenurgy/contracts";
import { buildSiteGeometry, siteNeed, supportRelation } from "@scenurgy/settlement-pack";
import type {
  Cell,
  SiteForm,
  SiteLink,
  SitePlacement,
  SitePlan,
  SiteSample,
  SiteSketch,
  SketchItem,
} from "@scenurgy/settlement-pack";
import { installedSite, restoreSite, siteDraft, siteGeneration } from "@scenurgy/settlement-pack/specialists";
import { WorldJournal } from "@scenurgy/world";

/** Independent acceptance domains. Expected functional suppliers do not read the production registry. */
const primary = [
  ["trade", ["stall"], "light"],
  ["landing", ["pad"], "light"],
  ["work", ["table"], "rest"],
  ["shelter", ["tower"], null],
  ["explore", ["cave"], null],
] as const;
const secondary = [
  ["moor", ["boat"]],
  ["rest", ["seat", "bench"]],
  ["sleep", ["bed"]],
  ["storage", ["shelf"]],
  ["shade", ["tree"]],
] as const;
const terrain = [
  "stream",
  "basin",
  "painted water cut",
  "reserved gate",
  "surveyed upland",
] as const;
const scales = [1.25, 2.7, 1.5, 3.75, 4.2] as const;
const signal = new AbortController().signal;
const cases = primary.flatMap((_, a) =>
  secondary.flatMap((_, b) =>
    terrain.map((name, c) => ({ a, b, c, name, ordinal: (a * 5 + b) * 5 + c })),
  ),
);
const id = (s: string) => parseDurableId("site:" + s, "");
const delta = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

/** Cross service pairs with independent spatial conditions. Rotated known-feasible station
 * envelopes retain enough room for approaches; the requests contain no target solution.
 * @param row - Stable cohort address. @returns Portable controls plus externally checked intent. */
function variant(row: (typeof cases)[number]) {
  const { a, b, c, ordinal } = row,
    left = primary[a],
    right = secondary[b];
  if (!left || !right) throw Error("Invalid matrix index");
  const n = 15 + ((a + b + c) % 3),
    step = scales[(a + 2 * b + c) % scales.length] ?? 2.7,
    code = ((ordinal * 7919 + 1039) % 65521).toString(16),
    rot = (a + 2 * b + 3 * c) % 4,
    turn = ([x, z]: Cell): Cell =>
      rot === 0
        ? [x, z]
        : rot === 1
          ? [n - 1 - z, x]
          : rot === 2
            ? [n - 1 - x, n - 1 - z]
            : [z, n - 1 - x],
    from = turn([3 + (b % 2), 3 + (c % 2)]),
    to = turn([n - 4, n - 4 - (a % 2)]),
    first = "d" + code,
    second = "v" + code,
    assistant = "x" + code;
  const style = {
      period: ((ordinal * 17) % 101) / 100,
      richness: ((ordinal * 61 + 9) % 101) / 100,
      hue: (ordinal * 113) % 360,
    },
    accent = { period: 1 - style.period, richness: 0.86, hue: (style.hue + 151) % 360 };
  const box = (at: Cell, r: number): readonly [number, number, number, number] => [
    at[0] - r,
    at[1] - r,
    at[0] + r,
    at[1] + r,
  ];
  // Some roots receive only a region. A pinned alternative at the centre witnesses feasibility
  // of the input without compelling the worker to use our prospective position.
  const regionOnly = ordinal % 4 === 2 && left[0] !== "work",
    leftRegion = box(from, 2);
  const items: SketchItem[] = [
    {
      id: first,
      form: left[0],
      style: accent,
      ...(regionOnly ? { region: leftRegion } : { pin: from }),
      ...(left[0] === "shelter" ? { floors: 6 + (ordinal % 4) } : {}),
    },
    { id: second, form: right[0], pin: to },
  ];
  const extra: ConstraintDraft[] = [],
    namedHelper = left[2] !== null && (a + b + c) % 2 === 0;
  if (namedHelper) {
    items.push({ id: assistant, form: left[2] });
    extra.push(
      author.require("declared.service", supportRelation, author.ref(first), author.ref(assistant)),
    );
  }
  const well = c === 0 || c === 3;
  if (well) extra.push(author.require("unbound.source", siteNeed("waterSource")));
  const k = (a + b + c) % 2 === 0 ? 0 : 1;
  const negativeDirection = k === 0 ? "west" : "north",
    forward = from[k] < to[k];
  const links: SiteLink[] = [
    { from: first, to: second, kind: "connect", distance: 1 },
    {
      from: forward ? first : second,
      to: forward ? second : first,
      kind: negativeDirection,
      distance: Math.abs(from[k] - to[k]) - (regionOnly ? 2 : 0),
    },
    { from: first, to: second, kind: "apart", distance: delta(from, to) - (regionOnly ? 4 : 0) },
  ];
  const samples: SiteSample[] = [],
    mark = (layer: SiteSample["layer"], x: number, z: number, value = 1) => {
      samples.push({ at: turn([x, z]), layer, value });
    };
  const middle = Math.floor(n / 2),
    gate = 2 + ((a + b) % (n - 4));
  if (c === 2 || c === 3)
    for (let z = 0; z < n; z++) {
      if (c === 2) mark("water", middle, z);
      else if (z !== gate && z !== gate + 1) mark("exclude", middle, z);
    }
  // The paint addresses below are outside either lot, including after rotation. The clear
  // and density channels inside each column have deliberately different strengths.
  mark("clear", 1, n - 2);
  mark("forest", 0, n - 2, 0.22 + 0.1 * (a % 3));
  mark("height", 0, n - 1, c === 4 ? 0.9 : 0.15);
  mark("rock", 1, n - 1, 0.2 + 0.1 * (b % 3));
  const sketch: SiteSketch = {
    size: n,
    cellSize: step,
    style,
    relief: c === 4 ? 9 : 2.5,
    vegetation: ((ordinal * 7) % 11) / 10,
    rivers: c === 0 ? 1 : 0,
    lakes: c === 1 ? 1 : 0,
    items: ordinal % 2 ? items.reverse() : items,
    samples: ordinal % 3 ? samples.reverse() : samples,
    links: ordinal % 2 ? links.reverse() : links,
  };
  return {
    sketch,
    extra,
    first,
    second,
    assistant,
    left,
    right,
    from,
    to,
    leftRegion,
    regionOnly,
    namedHelper,
    well,
    accent,
    middle,
    gate,
    turn,
  };
}

/** New request address for each delivery. Only the public host owns and validates the write. */
async function submit(sketch: SiteSketch, extra: readonly ConstraintDraft[], ordinal: number) {
  const root = {
    world: parseDurableId("cohort:world" + String(ordinal), ""),
    timeline: parseDurableId("cohort:timeline" + String(ordinal), ""),
    revision: 0,
    nextSequence: 1,
    writerEpoch: 1,
    seed: parseWorldSeed(String(54321987 + ordinal * 3889)),
    catalog: (await installedSite()).metadata.lock,
  };
  const journal = new WorldJournal(root),
    gateway = await siteGeneration(journal);
  const plain = siteDraft(root, sketch),
    constraints = [...plain.constraints, ...extra];
  const draft = { ...plain, constraints: ordinal % 2 ? constraints.reverse() : constraints };
  const result = await gateway.handle(canonicalJson(draft), signal);
  return { root, journal, result };
}

/** Independent connection oracle. Flood the cold road pixels, measure each wet station's
 * contiguous run to real dry road bearings, and derive the two front stations from rotation. */
function measuredConnection(p: SitePlan, first: SitePlacement, second: SitePlacement) {
  const n = p.size,
    index = (x: number, z: number) => (x >= 0 && z >= 0 && x < n && z < n ? z * n + x : -1);
  const mouth = (o: SitePlacement) => {
    const d = (o.depth + 1) / 2,
      [x, z] = o.at;
    return o.turn === 0
      ? index(x, z + d)
      : o.turn === 1
        ? index(x + d, z)
        : o.turn === 2
          ? index(x, z - d)
          : index(x - d, z);
  };
  const start = mouth(first),
    goal = mouth(second),
    todo = [start],
    seen = new Set(todo);
  expect(p.tiles[start]?.road).toBe(true);
  for (let q = 0; q < todo.length; q++) {
    const i = todo[q] ?? 0,
      x = i % n,
      z = Math.floor(i / n),
      t = p.tiles[i];
    if (!t || t.excluded || !t.road || t.bridge !== t.water)
      throw Error("Unusable route surface at " + String(i));
    if (t.water) {
      const lands = (dx: number, dz: number) => {
        for (let s = 1; s < n; s++) {
          const next = p.tiles[index(x + dx * s, z + dz * s)];
          if (!next?.road) return false;
          if (!next.water) return true;
          if (!next.bridge) return false;
        }
        return false;
      };
      expect((lands(-1, 0) && lands(1, 0)) || (lands(0, -1) && lands(0, 1))).toBe(true);
    }
    for (const j of [index(x - 1, z), index(x + 1, z), index(x, z - 1), index(x, z + 1)])
      if (p.tiles[j]?.road && !seen.has(j)) {
        seen.add(j);
        todo.push(j);
      }
  }
  expect(seen.has(goal)).toBe(true);
  return seen;
}

/** Read the stock's own indexed triangles in a demand-loaded row. The geometric check uses
 * metric vertices, independent of the plan's claimed object bounds and generated scope. */
function readBody(
  p: SitePlan,
  stock: SitePlacement,
  region: readonly [number, number, number, number],
) {
  const geometry = buildSiteGeometry(p, "far", stock.at[1], stock.at[1] + 1),
    half = (p.size * p.cellSize) / 2,
    rotated = stock.turn % 2 !== 0,
    hx = ((rotated ? stock.depth : stock.width) - 1) / 2,
    hz = ((rotated ? stock.width : stock.depth) - 1) / 2;
  let count = 0,
    minX = Infinity,
    minY = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;
  for (const b of geometry.batches)
    for (const run of b.parts)
      if (run.owner === stock.id) {
        for (let i = 3 * run.firstFace, end = i + run.faceCount * 3; i < end; i++) {
          const v = Number(b.indices[i]) * 3,
            x = Number(b.positions[v]) + half,
            y = Number(b.positions[v + 1]),
            z = Number(b.positions[v + 2]) + half;
          minX = Math.min(minX, x);
          minY = Math.min(minY, y);
          minZ = Math.min(minZ, z);
          maxX = Math.max(maxX, x);
          maxY = Math.max(maxY, y);
          maxZ = Math.max(maxZ, z);
          count++;
        }
      }
  expect(count).toBeGreaterThanOrEqual(6);
  expect(maxY - minY).toBeGreaterThan(0.05);
  expect(minX).toBeGreaterThanOrEqual(Math.max(region[0], stock.at[0] - hx) * p.cellSize - 1e-4);
  expect(minZ).toBeGreaterThanOrEqual(Math.max(region[1], stock.at[1] - hz) * p.cellSize - 1e-4);
  expect(maxX).toBeLessThanOrEqual((Math.min(region[2], stock.at[0] + hx) + 1) * p.cellSize + 1e-4);
  expect(maxZ).toBeLessThanOrEqual((Math.min(region[3], stock.at[1] + hz) + 1) * p.cellSize + 1e-4);
}

/** Check actual mesh membership, events, public service direction and measured coverage after
 * complete recovery. The independent oracles never call the specialist or its verifier. */
describe("independent cohort of 125 source, partner and survey recombinations", () => {
  it.each(cases)("combination $ordinal with $name", async (row) => {
    const v = variant(row),
      { sketch } = v,
      { journal, root, result } = await submit(sketch, v.extra, row.ordinal);
    expect(result, "World.Generate combination " + String(row.ordinal)).toMatchObject({
      kind: "Committed",
      outcome: { revision: 1 },
    });
    const state = structuredClone(journal.captureRootCheckpoint()),
      cold = WorldJournal.recover(root, state),
      { plan } = await restoreSite(cold),
      get = (name: string) => {
        const item = plan.placed.find((p) => p.id === name);
        if (!item) throw Error("Missing authored role " + name);
        return item;
      };
    expect(cold.head().revision).toBe(1);
    expect(state.batches).toHaveLength(1);
    const a = get(v.first),
      b = get(v.second);
    expect(v.left[1] as readonly SiteForm[]).toContain(a.form);
    expect(v.right[1] as readonly SiteForm[]).toContain(b.form);
    if (v.left[0] === "shelter") expect(a.floors).toBe(6 + (row.ordinal % 4));
    if (!v.regionOnly) expect(a.at).toEqual(v.from);
    expect(b.at).toEqual(v.to);
    expect(a.style).toEqual(v.accent);
    expect(b.style).toEqual(sketch.style);
    const actual = (o: SitePlacement) => {
      const binding = cold.read().asset(id(o.id)),
        previous = journal.read().asset(id(o.id));
      if (!binding || !previous) throw Error("Missing retained asset " + o.id);
      expect(binding).toEqual(previous);
      expect(cold.read().entity(id(o.id))?.status).toBe("live");
      expect(binding.owner).toBe(id(o.id));
      expect(binding.recipe).toMatchObject({
        provider: "site:build." + o.form,
        construction: { style: o.style, floors: o.floors, cellSize: sketch.cellSize },
      });
      const [x, y, z] = binding.pose.position;
      expect(y).toBeCloseTo(o.y, 7);
      if (o.pin || !o.joint) {
        expect(x).toBeCloseTo((o.at[0] + 0.5) * sketch.cellSize, 7);
        expect(z).toBeCloseTo((o.at[1] + 0.5) * sketch.cellSize, 7);
      }
      return [x / sketch.cellSize - 0.5, z / sketch.cellSize - 0.5] as Cell;
    };
    const pa = actual(a),
      pb = actual(b);
    for (const rule of sketch.links) {
      const [source, target] = rule.from === v.first ? [pa, pb] : [pb, pa];
      if (rule.kind === "west")
        expect(target[0] - source[0] + 1e-6).toBeGreaterThanOrEqual(rule.distance);
      if (rule.kind === "north")
        expect(target[1] - source[1] + 1e-6).toBeGreaterThanOrEqual(rule.distance);
      if (rule.kind === "apart")
        expect(delta(source, target) + 1e-6).toBeGreaterThanOrEqual(rule.distance);
    }
    for (const p of [a, b])
      expect(plan.tiles[p.at[1] * plan.size + p.at[0]]).toMatchObject({
        y: p.y,
        water: p.support === "water",
        road: false,
        excluded: false,
      });
    const service = cold.read().relations(id(v.first), supportRelation, "out", undefined, 4);
    expect(service).toHaveLength(v.left[2] ? 1 : 0);
    if (v.left[2]) {
      const edge = service[0];
      if (!edge) throw Error("Expected supported service");
      const child = plan.placed.find((p) => id(p.id) === edge.to);
      if (!child) throw Error("Unmaterialized helper");
      if (v.namedHelper) expect(child.id).toBe(v.assistant);
      expect(v.left[2] === "light" ? ["lamp"] : ["bench", "seat"]).toContain(child.form);
      expect(
        cold.read().relations(id(child.id), supportRelation, "in", undefined, 4),
      ).toContainEqual(edge);
      if (v.left[2] === "rest")
        expect(delta(pa, actual(child)) * sketch.cellSize).toBeCloseTo(0.94, 6);
    }
    expect(plan.placed.filter((p) => p.form === "well")).toHaveLength(v.well ? 1 : 0);
    const path = measuredConnection(plan, a, b);
    if (row.c === 2) expect([...path].some((i) => plan.tiles[i]?.bridge)).toBe(true);
    if (row.c === 3)
      expect(
        [v.gate, v.gate + 1].some((z) => {
          const [x, b] = v.turn([v.middle, z]);
          return path.has(b * plan.size + x);
        }),
      ).toBe(true);
    if (row.c === 0) {
      const stream = plan.rivers[0] ?? [],
        start = stream[0],
        end = stream.at(-1);
      expect(plan.rivers).toHaveLength(1);
      if (!start || !end) throw Error("Missing channel");
      expect(Math.max(Math.abs(start[0] - end[0]), Math.abs(start[1] - end[1]))).toBe(
        plan.size - 1,
      );
      expect(
        stream.every(
          (c, i) =>
            plan.tiles[c[1] * plan.size + c[0]]?.water &&
            (i === 0 || delta(c, stream[i - 1] ?? c) === 1),
        ),
      ).toBe(true);
    }
    if (row.c === 1) {
      expect(plan.lakes).toHaveLength(1);
      expect(plan.lakes[0]?.length).toBeGreaterThanOrEqual(4);
    }
    for (const m of sketch.samples) {
      const t = plan.tiles[m.at[1] * plan.size + m.at[0]];
      if (m.layer === "height") expect(t?.y).toBeCloseTo(m.value * sketch.relief, 7);
      if (m.layer === "forest") expect(t?.vegetation).toBe(m.value);
      if (m.layer === "rock") expect(t?.rock).toBe(m.value);
      if (m.layer === "water") expect(t?.water).toBe(m.value > 0);
      if (m.layer === "clear") expect(t).toMatchObject({ vegetation: 0, rock: 0 });
      if (m.layer === "exclude") expect(t).toMatchObject({ excluded: true, road: false });
    }
    readBody(plan, a, v.regionOnly ? v.leftRegion : [0, 0, plan.size - 1, plan.size - 1]);
    readBody(plan, b, [0, 0, plan.size - 1, plan.size - 1]);
  });
});
describe("contradictions and unreachable transport across the same varied frames", () => {
  it.each([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])(
    "refuses negative control %i atomically",
    async (ordinal) => {
      const v = variant(
          cases[(ordinal * 13 + 22) % cases.length] ?? (cases[0] as (typeof cases)[number]),
        ),
        n = v.sketch.size;
      let items = v.sketch.items,
        samples = v.sketch.samples,
        links = v.sketch.links;
      const shape = { ...v.sketch, items, samples, links };
      if (ordinal % 3 === 0) {
        const strip = Array.from({ length: n }, (_, z) => ({
          at: v.turn([Math.floor(n / 2), z]),
          layer: "exclude" as const,
          value: 1,
        }));
        samples = [
          ...samples,
          ...strip.filter(
            (s) => !samples.some((t) => t.layer === s.layer && delta(t.at, s.at) === 0),
          ),
        ];
      } else if (ordinal % 3 === 1) {
        items = [{ id: "moored", form: "moor", pin: v.to }];
        samples = [{ at: v.to, layer: "water", value: 0 }];
        links = [];
      } else {
        links = [...links, { from: v.first, to: v.second, kind: "near", distance: 1 }];
      }
      const { journal, result } = await submit(
        { ...shape, items, samples, links },
        [],
        900 + ordinal,
      );
      expect(result.kind).toBe("Unresolved");
      expect(journal.head().revision).toBe(0);
      expect(journal.batches(undefined, 2)).toHaveLength(0);
      for (const role of items) expect(journal.read().asset(id(role.id))).toBeUndefined();
    },
  );
});

describe.each([
  { form: "trade", sourceType: "site:Stall", serviceTypes: ["site:Lamp"], ordinal: 1010 },
  {
    form: "work",
    sourceType: "site:Table",
    serviceTypes: ["site:Seat", "site:Bench"],
    ordinal: 1011,
  },
] as const)(
  "unpinned $form requests at the site role limit",
  ({ form, sourceType, serviceTypes, ordinal }) => {
    const items = Array.from({ length: 41 }, (_, i) => ({ id: "unit" + String(i), form }));
    const sketch: SiteSketch = {
      size: 48,
      cellSize: 4.01,
      relief: 6,
      vegetation: 0.5,
      rivers: 0,
      lakes: 0,
      style: { hue: 210, period: 0.16, richness: 0.57 },
      items: items.slice(0, 40),
      samples: [],
      links: [],
    };

    it("recovers 40 distinct service bindings and 80 placed roles", async () => {
      const { journal, root, result } = await submit(sketch, [], ordinal);
      expect(result).toMatchObject({ kind: "Committed", outcome: { revision: 1 } });
      const cold = WorldJournal.recover(root, structuredClone(journal.captureRootCheckpoint())),
        { plan } = await restoreSite(cold),
        view = cold.read();
      expect(plan.placed).toHaveLength(80);
      const suppliers = sketch.items.map((item) => {
        const source = id(item.id),
          edges = view.relations(source, supportRelation, "out", undefined, 2),
          edge = edges[0];
        expect(edges).toHaveLength(1);
        if (!edge) throw Error("Missing service for " + item.id);
        expect(view.relations(edge.to, supportRelation, "in", undefined, 2)).toEqual([edge]);
        const primary = view.asset(source),
          service = view.asset(edge.to);
        if (!primary || !service) throw Error("Missing committed service endpoints for " + item.id);
        expect(primary.recipe.outputType).toBe(sourceType);
        expect(serviceTypes).toContain(service.recipe.outputType);
        const [x, , z] = primary.pose.position,
          [sx, , sz] = service.pose.position,
          distance = Math.abs(x - sx) + Math.abs(z - sz);
        if (form === "work") expect(distance).toBeCloseTo(0.94, 6);
        else expect(distance).toBeLessThanOrEqual(5 * sketch.cellSize + 1e-6);
        return edge.to;
      });
      expect(new Set(suppliers).size).toBe(40);
    });

    it("rejects a 41st request without publishing a partial site", async () => {
      const { journal, result } = await submit({ ...sketch, items }, [], ordinal);
      expect(result).toMatchObject({ kind: "Unresolved", reason: "BudgetExceeded" });
      expect(journal.head().revision).toBe(0);
      expect(journal.batches(undefined, 1)).toHaveLength(0);
    });
  },
);
