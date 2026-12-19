import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/buildings-pack/gallery";
import { buildThermal } from "@scenurgy/buildings-pack/thermal";
import {
  decodeThermal,
  thermalPins,
  thermalPlan,
  type Thermal,
} from "@scenurgy/buildings-pack/thermal/parameters";
import {
  buildChimney,
  decodeChimney,
  type IndustrialView,
} from "@scenurgy/buildings-pack/industrial/chimneys";
import { measure } from "../../../apps/client/gallery/catalog";

const installed = cards.filter((c) => c.id === "thermal" || c.id === "chimneys");

function signature(model: IndustrialView) {
  const hash = createHash("sha256");
  for (const m of model.meshes)
    hash.update(m.positions).update(m.indices).update(JSON.stringify(m.surfaces));
  return hash.digest("hex");
}

/** Check the actual upper ring against each outlet including all placements,
 * scales and repeated occurrences. No test reads the ring recipe to obtain
 * the expected centre; a stale nominal height or wrong parent yaw must fail. */
function outlets(model: IndustrialView, count: number) {
  const sources = model.plumeOutlets ?? [];
  expect(sources).toHaveLength(count);
  expect(new Set(sources.map((s) => s.part)).size).toBe(count);
  for (const source of sources) {
    const [x, y, z] = source.origin;
    let lip = -Infinity,
      radius = Infinity,
      left = Infinity,
      right = -Infinity,
      near = -Infinity,
      far = Infinity;
    for (const m of model.meshes)
      for (const range of m.surfaces ?? [])
        if ((range.sourcePart ?? range.part) === source.part) {
          for (let i = range.firstIndex; i < range.firstIndex + range.indexCount; i++) {
            const k = 3 * Number(m.indices[i]),
              xi = Number(m.positions[k]),
              yi = Number(m.positions[k + 1]),
              zi = Number(m.positions[k + 2]);
            lip = Math.max(lip, yi);
            if (Math.abs(yi - y) > 0.0001) continue;
            radius = Math.min(radius, Math.hypot(xi - x, zi - z));
            left = Math.min(left, xi);
            right = Math.max(right, xi);
            near = Math.max(near, zi);
            far = Math.min(far, zi);
          }
        }
    expect(lip).toBeCloseTo(y, 4);
    expect((left + right) * 0.5).toBeCloseTo(x, 4);
    expect((near + far) * 0.5).toBeCloseTo(z, 4);
    expect(source.radius).toBeCloseTo(radius * 0.84, 4);
    expect(source.rate).toBeGreaterThan(0);
    expect(source.rate).toBeLessThanOrEqual(1);
  }
}

function checkSite(p: Thermal, model?: IndustrialView) {
  const plan = thermalPlan(p);
  expect(plan.gate).toEqual({ x: 0, z: plan.depth / 2, width: p.lane });
  expect(plan.children).toHaveLength(1 + p.wings + p.stacks + p.towers);
  expect(new Set(plan.children.map((c) => c.id)).size).toBe(plan.children.length);
  for (const [i, a] of plan.children.entries()) {
    expect(Math.abs(a.x) + a.width / 2).toBeLessThanOrEqual(plan.width / 2 - p.lane + 0.001);
    expect(Math.abs(a.z) + a.depth / 2).toBeLessThanOrEqual(plan.depth / 2 - p.lane + 0.001);
    for (const b of plan.children.slice(i + 1)) {
      const gap = Math.max(
        Math.abs(a.x - b.x) - (a.width + b.width) / 2,
        Math.abs(a.z - b.z) - (a.depth + b.depth) / 2,
      );
      if (gap < -1e-6) throw Error("Overlapping thermal cells " + a.id + " and " + b.id);
    }
  }
  if (!model) return;
  const pending = new Set(plan.children.map((c) => c.id));
  for (const m of model.meshes) {
    let offset = 0;
    for (const r of m.surfaces ?? []) {
      if (!r.part || offset !== r.firstIndex || r.indexCount === 0)
        throw Error("Missing surface ownership");
      const local = plan.children.find((c) => r.part.startsWith(c.id + "."));
      if (local) pending.delete(local.id);
      const cell = local ?? { x: 0, z: 0, width: plan.width, depth: plan.depth };
      offset += r.indexCount;
      for (let i = r.firstIndex; i < offset; i++) {
        const k = 3 * Number(m.indices[i]),
          x = Number(m.positions[k]),
          z = Number(m.positions[k + 2]);
        if (
          !(
            Math.abs(x - cell.x) <= cell.width / 2 + 0.001 &&
            Math.abs(z - cell.z) <= cell.depth / 2 + 0.001
          )
        )
          throw Error(r.part + " outside cell at " + String(x) + "," + String(z));
      }
    }
    expect(offset).toBe(m.indices.length);
  }
  expect([...pending]).toEqual([]);
}

it("keeps the cold site plan reusable across countries and all tower-bank counts", () => {
  expect(installed).toHaveLength(2);
  for (let i = 0; i <= 32; i++) {
    const a = thermalPins(i, "russia", i / 32),
      b = thermalPins(i, "american", i / 32);
    expect(thermalPlan(a)).toEqual(thermalPlan(b));
    expect(a.soviet).toBeGreaterThan(b.soviet);
    checkSite(
      decodeThermal({
        ...a,
        towers: i % 9,
        wings: i % 3,
        stacks: 1 + (i % 5),
        doubleRow: i % 2 === 0,
      }),
    );
  }
  for (const p of [
    { seed: -1 },
    { towers: 9 },
    { stacks: 2.5 },
    { waist: 0 },
    { smoke: Infinity },
    { intensity: 1 },
    { shade: -0.01 },
    { beacons: "no" },
  ])
    expect(() => decodeThermal(p)).toThrow();
});

for (const card of installed)
  it.each(card.presets)(
    card.id + " · $name maps the real upper lips through the mounted gallery",
    async (preset) => {
      const raw = Object.fromEntries(
        Object.entries(preset.values).filter(([key]) => key !== "lod" && key !== "destructible"),
      );
      const p = card.id === "thermal" ? decodeThermal(raw) : undefined;
      const n = p ? (p.smoke ? p.stacks : 0) + (p.steam ? p.towers : 0) : raw.smoke ? 1 : 0;
      let previous = Infinity,
        first: IndustrialView | undefined;
      for (const lod of ["near", "mid", "far"]) {
        const m: IndustrialView = await card.build(
          checkedGalleryValues(card, { ...preset.values, lod }),
        );
        const cost = measure(m);
        expect(cost.triangles).toBeLessThan(previous);
        expect(cost.bytes).toBeLessThan(16 * 1024 * 1024);
        expect(m.meshes.length).toBeLessThanOrEqual(19);
        outlets(m, n);
        if (first) expect(m.plumeOutlets).toEqual(first.plumeOutlets);
        else first = m;
        if (p) checkSite(p, m);
        previous = cost.triangles;
      }
      const inspect = await card.buildGeometry?.(
        { ...preset.values, destructible: true },
        { geometryQuality: "ultra" },
      );
      if (!inspect) throw Error("Missing geometry controls");
      expect(inspect.fracture?.body).toBe("anchored");
      outlets(inspect, n);
      expect(inspect.plumeOutlets).toEqual(first?.plumeOutlets);
    },
    20000,
  );

it("dormant chimneys do not spend an emitter or alter the surface stream", () => {
  const p = decodeChimney({
    annex: false,
    stackRadius: 1,
    stackTaper: 1,
    stackHeight: 12,
    platforms: 4,
    stackBands: 8,
    smoke: 0,
  });
  const cold = buildChimney(p, 0);
  const active = buildChimney({ ...p, smoke: 1 }, 0);
  expect(cold.plumeOutlets).toBeUndefined();
  expect(signature(cold)).toBe(signature(active));
  outlets(active, 1);
  expect(active.plumeOutlets).toEqual(buildChimney({ ...p, smoke: 1 }, 0).plumeOutlets);
});

it("retains independent power-yard gate leaves and only the enabled sources", () => {
  const p = decodeThermal({
    towers: 7,
    stacks: 5,
    stackRadius: 8,
    diameter: 13,
    hallDepth: 20,
    hallSpan: 22,
    variation: 1,
    doubleRow: true,
    steam: 0,
  });
  const model = buildThermal(p, 0);
  checkSite(p, model);
  outlets(model, 5);
  const gate = model.mechanisms?.controls.find((c) => c.path?.join(".") === "yard.gate");
  if (!gate) throw Error("Missing perimeter control");
  const pivots = new Set(gate.outputs.flatMap((o) => (o.kind === "hinge" ? [o.pivot[0]] : [])));
  expect([...pivots].sort((a, b) => a - b)).toEqual([-p.lane / 2, p.lane / 2]);
  const wet = buildThermal({ ...p, smoke: 0, steam: 1, interior: true }, 2);
  outlets(wet, 7);
  expect(wet.plumeOutlets?.every((o) => o.part.startsWith("tower"))).toBe(true);
});

it("thermal roads meet the clear gate and skip reserved tower and stack pads", () => {
  const raw = decodeThermal({ services: 1, stacks: 2, wings: 2, diameter: 27, towers: 4 });
  const loaded = buildThermal(raw, 1);
  const empty = buildThermal({ ...raw, services: 0 }, 1);
  const plan = thermalPlan(raw);
  expect(loaded.plumeOutlets).toEqual(empty.plumeOutlets);
  const bays = (m: IndustrialView) =>
    m.meshes.flatMap(
      (mesh) =>
        mesh.surfaces?.map((s) => s.part).filter((k) => /^yard\.(east|west)Bank/.test(k)) ?? [],
    );
  expect(bays(loaded).length).toBeGreaterThan(0);
  expect(bays(empty)).toHaveLength(0);
  for (const p of [
    raw,
    decodeThermal({ wings: 0, stacks: 5, towers: 7, doubleRow: true, lane: 6 }),
    decodeThermal({ wings: 1, towers: 0, lane: 14 }),
  ]) {
    const survey = thermalPlan(p);
    const out = buildThermal(p, 2);
    const asphalt = out.meshes.find((m) => m.stock === "asphalt");
    if (!asphalt) throw Error("Missing loop");
    const ids = new Set<string>();
    for (const s of asphalt.surfaces ?? []) {
      ids.add(s.part);
      let left = Infinity,
        right = -Infinity,
        front = -Infinity,
        back = Infinity;
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const k = 3 * Number(asphalt.indices[i]),
          x = Number(asphalt.positions[k]),
          z = Number(asphalt.positions[k + 2]);
        left = Math.min(left, x);
        right = Math.max(right, x);
        front = Math.max(front, z);
        back = Math.min(back, z);
      }
      if (s.part === "yard.lane.throat") {
        expect((left + right) * 0.5).toBeCloseTo(0);
        expect(front).toBeCloseTo(survey.gate.z, 4);
        expect(right - left).toBeLessThan(survey.gate.width);
      }
      for (const c of survey.children) {
        const gap = Math.max(
          left - c.x - c.width / 2,
          c.x - c.width / 2 - right,
          back - c.z - c.depth / 2,
          c.z - c.depth / 2 - front,
        );
        expect(gap).toBeGreaterThan(-0.0001);
      }
    }
    expect(ids.size).toBe(p.towers ? 6 : 5);
    expect(ids.has("yard.lane.throat")).toBe(true);
  }
  expect(thermalPlan({ ...raw, services: 0 })).toEqual(plan);
});

/** Asset-space bounds measured from the owned triangles, independent of cell fitting. */
interface PipeBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

function compareFootprints(a: PipeBounds, b: PipeBounds) {
  return Math.max(a.minX - b.maxX, b.minX - a.maxX, a.minZ - b.maxZ, b.minZ - a.maxZ);
}

function visibleStock(model: IndustrialView) {
  const boxes = new Map<string, PipeBounds>();
  const clouds = new Map<string, Set<string>>();
  let triangles = 0;
  for (const mesh of model.meshes) {
    for (const s of mesh.surfaces ?? []) {
      const id = s.sourcePart ?? s.part;
      const pipes = id.startsWith("yard.servicePipe.");
      if (!pipes && !/^yard\.(lane\.|(?:east|west)Bank)/.test(id)) continue;
      let box = boxes.get(id);
      if (!box) {
        box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
        boxes.set(id, box);
      }
      if (pipes) triangles += s.indexCount / 3;
      const join = pipes && /\.(?:run|elbow|rise)$/.test(id);
      const set = join ? (clouds.get(id) ?? new Set<string>()) : undefined;
      if (set) clouds.set(id, set);
      for (let i = s.firstIndex; i < s.firstIndex + s.indexCount; i++) {
        const k = 3 * Number(mesh.indices[i]);
        const x = Number(mesh.positions[k]),
          y = Number(mesh.positions[k + 1]),
          z = Number(mesh.positions[k + 2]);
        box.minX = Math.min(box.minX, x);
        box.maxX = Math.max(box.maxX, x);
        box.minZ = Math.min(box.minZ, z);
        box.maxZ = Math.max(box.maxZ, z);
        if (set) set.add([x, y, z].map((n) => Math.round(n * 1e4)).join(","));
      }
    }
  }
  return { boxes, clouds, triangles };
}

it.each([
  { stacks: 1, towers: 0, racks: 0, wings: 0, lane: 7, stackRadius: 2.1 },
  { stacks: 3, towers: 4, racks: 3, wings: 2, lane: 8, stackRadius: 4 },
  { stacks: 5, towers: 8, racks: 5, wings: 2, lane: 6, doubleRow: true, stackRadius: 8 },
  { stacks: 2, towers: 7, racks: 0, wings: 1, lane: 14, doubleRow: true, stackRadius: 1 },
])("reserves ground pipework without obstructing cells, drive and cabinets (%j)", (pins) => {
  const p = decodeThermal({ ...pins, pipework: 1, services: 1, seed: 167 });
  const plan = thermalPlan(p);
  const intervals = plan.children.map((c) => ({
    minX: c.x - c.width / 2,
    maxX: c.x + c.width / 2,
    minZ: c.z - c.depth / 2,
    maxZ: c.z + c.depth / 2,
  }));
  const empty = buildThermal({ ...p, pipework: 0 }, 2);
  expect(plan).toEqual(thermalPlan({ ...p, pipework: 0 }));
  expect(visibleStock(empty).triangles).toBe(0);
  const hingePivots = (model: IndustrialView) => [
    ...new Set(
      model.mechanisms?.controls
        .find((c) => c.path?.join(".") === "yard.gate")
        ?.outputs.flatMap((o) => (o.kind === "hinge" ? [o.pivot[0]] : [])),
    ),
  ];
  let last = Infinity;
  let original: Set<string> | undefined;
  for (const lod of [0, 1, 2] as const) {
    const out = buildThermal(p, lod);
    expect(out.plumeOutlets).toEqual(empty.plumeOutlets);
    expect(hingePivots(out)).toEqual(hingePivots(empty));
    expect(hingePivots(out)).toHaveLength(2);
    const { boxes, clouds, triangles } = visibleStock(out);
    expect(triangles).toBeGreaterThan(0);
    expect(triangles).toBeLessThan(last);
    expect(triangles).toBeLessThanOrEqual(lod === 2 ? 660 : 6720);
    last = triangles;
    const owners = new Set<string>();
    const blocked = [...boxes.entries()]
      .filter(([id]) => !id.startsWith("yard.servicePipe."))
      .map(([, bounds]) => bounds);
    for (const [id, bounds] of boxes) {
      if (!id.startsWith("yard.servicePipe.")) continue;
      owners.add(id);
      if (Math.min(...[...blocked, ...intervals].map((o) => compareFootprints(o, bounds))) < -0.001)
        throw Error("Ground stock encroaches beyond its reservation: " + id);
    }
    if (!original) original = owners;
    for (const id of owners) expect(original.has(id)).toBe(true);
    for (const [id, cloud] of clouds) {
      if (!id.endsWith(".elbow")) continue;
      for (const suffix of ["run", "rise"]) {
        const join = clouds.get(id.replace(/elbow$/, suffix));
        if (!join) throw Error("Missing pipe terminus");
        expect([...join].filter((v) => cloud.has(v))).toHaveLength([12, 8, 4][lod] ?? 0);
      }
    }
  }
});
