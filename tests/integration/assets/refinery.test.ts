import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import {
  decodeRefinery,
  refineryPins,
  refineryPlan,
  type Refinery,
} from "@scenurgy/buildings-pack/refinery/parameters";
import { buildRefinery } from "@scenurgy/buildings-pack/refinery";
import cards from "@scenurgy/buildings-pack/gallery";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";

const card = cards.find((c) => c.id === "refinery");
if (!card) throw Error("Refinery not installed in Buildings");

function signature(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const m of model.meshes)
    hash.update(m.positions).update(m.indices).update(JSON.stringify(m.surfaces));
  return hash.digest("hex");
}

function layout(p: Refinery) {
  const { children, gate, bounds, crossing } = refineryPlan(p);
  expect(gate).toEqual({ x: 0, z: p.depth / 2, width: p.lane });
  expect(bounds).toEqual({
    min: { x: -p.width / 2, z: -p.depth / 2 },
    max: { x: p.width / 2, z: p.depth / 2 },
  });
  expect(children).toHaveLength(2 + p.tankColumns * p.tankRows + p.processRows + p.yardRacks);
  expect(new Set(children.map((c) => c.id)).size).toBe(children.length);
  for (const [i, c] of children.entries()) {
    expect(c.width).toBeGreaterThan(0);
    expect(c.depth).toBeGreaterThan(0);
    expect(Math.abs(c.x) - c.width / 2).toBeGreaterThanOrEqual(p.lane / 2 - 1e-6);
    expect(Math.abs(c.z - crossing) - c.depth / 2).toBeGreaterThanOrEqual(p.lane / 2 - 1e-6);
    expect(Math.abs(c.x) + c.width / 2).toBeLessThanOrEqual(p.width / 2 - p.lane);
    expect(Math.abs(c.z) + c.depth / 2).toBeLessThanOrEqual(p.depth / 2 - p.lane);
    for (const other of children.slice(i + 1)) {
      const gap = Math.max(
        Math.abs(c.x - other.x) - (c.width + other.width) / 2,
        Math.abs(c.z - other.z) - (c.depth + other.depth) / 2,
      );
      if (gap < -1e-6) throw Error("Overlapping lots " + c.id + " and " + other.id);
    }
  }
}

/** Geometry is checked against each reserved cell, not just the site bounds.
 * The gate and road strips are hard exclusions, including roof projections. */
function stock(p: Refinery, model: GalleryModel) {
  const site = refineryPlan(p);
  const claimed = new Set(site.children.map((c) => c.id));
  for (const m of model.meshes) {
    let end = 0;
    for (const s of m.surfaces ?? []) {
      if (!s.part || s.firstIndex !== end || !s.indexCount) throw Error("Lost refinery surface");
      end += s.indexCount;
      const cell = site.children.find((c) => s.part.startsWith(c.id + "."));
      if (cell) claimed.delete(cell.id);
      const rect = cell ?? { x: 0, z: 0, width: p.width, depth: p.depth };
      for (let i = s.firstIndex; i < end; i++) {
        const j = 3 * Number(m.indices[i]),
          x = Number(m.positions[j]),
          z = Number(m.positions[j + 2]);
        if (
          !(
            Math.abs(x - rect.x) <= rect.width / 2 + 0.001 &&
            Math.abs(z - rect.z) <= rect.depth / 2 + 0.001
          )
        )
          throw Error(s.part + " exceeds reservation at " + String(x) + "," + String(z));
      }
    }
    expect(end).toBe(m.indices.length);
  }
  expect([...claimed]).toEqual([]);
}

it("keeps the refinery shape independent of country and the entire gate lane open", () => {
  for (let seed = 1; seed <= 28; seed++) {
    const a = refineryPins(seed, "american", 0.12),
      b = refineryPins(seed, "russia", 0.12);
    expect(refineryPlan(a)).toEqual(refineryPlan(b));
    expect(a.cladding).not.toBe(b.cladding);
    layout(decodeRefinery({ ...a, width: 100 + seed * 4.25, depth: 100 + seed * 3.75 }));
  }
  const plots = [0, 1, 2].map((yardRacks) => refineryPlan(decodeRefinery({ yardRacks })));
  const court = plots.map((s) => s.tankYard.depth);
  expect(court).toEqual([...court].sort((a, b) => b - a));
  expect(new Set(court).size).toBe(3);
  expect(new Set(plots.map((s) => s.crossing)).size).toBe(1);
  const p = decodeRefinery({ band: 0, lighting: 0, companions: 0 });
  expect(p).toMatchObject({ band: 0, lighting: 0, companions: 0 });
  for (const pins of [
    { width: 99 },
    { lane: 0 },
    { columns: 1.5 },
    { tankRows: 5 },
    { interior: "true" },
    { outlets: 3 },
    { wear: NaN },
  ])
    expect(() => decodeRefinery(pins)).toThrow();
});

it.each(card.presets)(
  "mounts $name with stable hierarchy and decreasing costs",
  async (preset) => {
    const p = decodeRefinery(
      Object.fromEntries(
        Object.entries(preset.values).filter(
          ([key]) => !["lod", "cutaway", "destructible"].includes(key),
        ),
      ),
    );
    layout(p);
    let last = Infinity;
    const near = new Map<string, string>();
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedValues(card, { ...preset.values, lod }));
      const cost = measure(model);
      expect(cost.triangles).toBeLessThan(last);
      expect(cost.bytes).toBeLessThan(10 * 1024 * 1024);
      expect(model.meshes.length).toBeLessThanOrEqual(19);
      expect(model.facts).toMatchObject({
        Provider: "buildings:refinery",
        Tanks: p.tankRows * p.tankColumns,
        "Primary towers": p.processRows * p.columns,
      });
      stock(p, model);
      last = cost.triangles;
      for (const mesh of model.meshes)
        for (const s of mesh.surfaces ?? []) {
          if (lod === "near") near.set(s.slot, s.part);
          if (near.get(s.slot) !== s.part) throw Error("Unstable stock: " + s.slot);
        }
    }
  },
  20000,
);

it("fits extreme independent settings and the smallest and largest leases", () => {
  for (const n of [100, 280]) {
    const p = decodeRefinery({
      width: n === 100 ? 100 : 320,
      depth: n,
      processRows: 3,
      columns: 4,
      yardRacks: 2,
      tankRows: 4,
      tankColumns: 4,
      hallShare: 0.39,
      hallWidth: 1,
      lane: 10,
      profile: "taper",
      skyline: 1,
      companions: 1,
      platforms: 6,
      tankHeight: 19,
      tankRadius: 24,
      columnRadius: 4.2,
      columnHeight: 17,
      pipeCount: 7,
      rackWidth: 6,
    });
    layout(p);
    const model = buildRefinery(p, 0);
    stock(p, model);
    expect(measure(model).bytes).toBeLessThan(12 * 1024 * 1024);
  }
}, 20000);

it("repeats actual mesh bytes and changes local detail, not the lease, on a seed change", () => {
  const a = decodeRefinery({ seed: 37 }),
    b = decodeRefinery({ seed: 64 });
  expect(refineryPlan(a)).toEqual(refineryPlan(b));
  const model = buildRefinery(a, 0);
  expect(signature(buildRefinery(a, 0))).toBe(signature(model));
  expect(signature(buildRefinery(b, 0))).not.toBe(signature(model));
  expect(model.emissionControls?.length).toBeGreaterThan(0);
  expect(model.mechanisms?.controls.length).toBeGreaterThan(0);
  expect(
    buildRefinery(decodeRefinery({ ...a, lighting: 0 }), 0).emissionControls ?? [],
  ).toHaveLength(0);
}, 20000);

it("anchors moving gate stock outside the spawn lane and keeps actual drum normals radial", () => {
  const p = decodeRefinery({}),
    site = refineryPlan(p);
  const m = buildRefinery(p, 0, false, "high");
  const ctrl = m.mechanisms?.controls.find((c) => c.path?.join(".") === "yard.gate");
  if (!ctrl) throw Error("Missing yard gate");
  expect(ctrl.initial).toBe(1);
  const tank = site.children.find((c) => c.role === "tank");
  if (!tank) throw Error("No tank");
  const slides = new Map(ctrl.outputs.map((o) => [o.part, o]));
  let found = 0,
    closedMin = Infinity,
    closedMax = -Infinity;
  for (const b of m.meshes)
    for (const r of b.surfaces ?? []) {
      const slide = slides.get(r.part);
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const index = 3 * Number(b.indices[i]),
          x = Number(b.positions[index]);
        if (slide?.kind === "translate") {
          if (Math.abs(x) < p.lane / 2 - 1e-4) throw Error("Gate projects into the entry lane");
          if (r.part.endsWith(".leaf")) {
            closedMin = Math.min(closedMin, x - slide.delta[0]);
            closedMax = Math.max(closedMax, x - slide.delta[0]);
          }
        }
        if (r.part === tank.id + ".skin") {
          const z = Number(b.positions[index + 2]);
          const nx = Number(b.normals?.[index]),
            nz = Number(b.normals?.[index + 2]);
          if (
            !(
              Math.abs((x - tank.x) * nz - (z - tank.z) * nx) < 1e-4 &&
              nx * (x - tank.x) + nz * (z - tank.z) > 0
            )
          )
            throw Error("Faceted or inward tank skin");
          found++;
        }
      }
    }
  expect(found).toBeGreaterThan(60);
  expect(closedMin).toBeCloseTo(-p.lane / 2, 4);
  expect(closedMax).toBeCloseTo(p.lane / 2, 4);
  const noFence = buildRefinery(decodeRefinery({ fence: "none" }), 2);
  expect(noFence.mechanisms?.controls.some((c) => c.path?.join(".") === "yard.gate")).not.toBe(
    true,
  );
});

it("refinery stagger trades pitch inside the tanks, never the service entrance", () => {
  for (const storageSide of ["east", "west"]) {
    const shape = (rowStagger: number, tankRows = 3) =>
      refineryPlan(
        decodeRefinery({
          width: 100,
          depth: 100,
          lane: 10,
          storageSide,
          rowStagger,
          tankRows,
          tankColumns: 4,
          yardRacks: 2,
        }),
      );
    const straight = shape(0),
      offset = shape(0.55);
    expect(offset.gate).toEqual(straight.gate);
    expect(offset.tankYard).toEqual(straight.tankYard);
    const tanks = offset.children.filter((c) => c.role === "tank");
    expect(new Set(tanks.map((c) => c.x)).size).toBe(8);
    expect(new Set(straight.children.filter((c) => c.role === "tank").map((c) => c.x)).size).toBe(
      4,
    );
    expect(shape(0.55, 1)).toEqual(shape(0, 1));
    for (const c of tanks)
      expect(Math.abs(c.x - offset.tankYard.x) + c.width / 2).toBeLessThan(
        offset.tankYard.width / 2 - 1.5,
      );
  }
});

it.each(["american", "russia"] as const)(
  "refinery keeps the held-out compact %s lease even with staggered catwalks",
  (region) => {
    const regional = refineryPins(20931, region, 0.31);
    const p = decodeRefinery({
      ...regional,
      width: 109,
      depth: 103,
      lane: 8.5,
      tankRows: 3,
      tankColumns: 3,
      rowStagger: 0.52,
      secondaryLines: 4,
      yardRacks: 1,
      hoodVariation: 1,
      columns: 2,
      processRows: 2,
      walkways: true,
      ladders: true,
    });
    expect(p.cladding === "metal").toBe(region === "american");
    layout(p);
    const model = buildRefinery(p, 0);
    stock(p, model);
    expect(measure(model).bytes).toBeLessThan(10 * 1024 * 1024);
    const parts = new Set(model.meshes.flatMap((m) => (m.surfaces ?? []).map((s) => s.part)));
    expect([...parts].filter((k) => k.startsWith("tank") && k.endsWith(".walk"))).toHaveLength(9);
    expect([...parts].filter((k) => k.includes(".bridge.secondary"))).toHaveLength(12);
    expect([...parts].some((k) => k.startsWith("row") && k.endsWith(".return"))).toBe(true);
    const bare = decodeRefinery({ ...p, walkways: false, secondaryLines: 0, hoodVariation: 0 });
    expect(refineryPlan(bare)).toEqual(refineryPlan(p));
    const simpler = buildRefinery(bare, 0);
    expect(
      simpler.meshes
        .flatMap((m) => m.surfaces ?? [])
        .some(
          (s) =>
            s.part.includes(".bridge.secondary") ||
            (s.part.startsWith("tank") && s.part.includes(".walk")) ||
            (s.part.startsWith("row") && s.part.endsWith(".return")),
        ),
    ).toBe(false);
    expect(measure(simpler).triangles).toBeLessThan(measure(model).triangles);
  },
  20000,
);
