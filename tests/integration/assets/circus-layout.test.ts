import { describe, expect, it } from "vitest";
import { buildCircus } from "@scenurgy/buildings-pack/circus";
import {
  circusEnvelope,
  radialPanels,
  ringPoint,
  roofAt,
} from "@scenurgy/buildings-pack/circus/layout";
import { decodeCircus } from "@scenurgy/buildings-pack/circus/parameters";

describe("permanent circus", () => {
  it("changes roof profile without moving the common eave or front footprint", () => {
    const a = decodeCircus({ dome: 0.2, width: 22, depth: 25 });
    const b = decodeCircus({ dome: 0.8, width: 22, depth: 25 });
    expect(roofAt(a, 1)).toBe(a.eaves);
    expect(roofAt(b, 0)).toBe(b.eaves + b.rise);
    expect(roofAt(b, 0.55)).toBeGreaterThan(roofAt(a, 0.55));
    expect(ringPoint(a, 0, 1, 0)).toEqual([0, 0, a.depth / 2]);
    expect(circusEnvelope(a)).toEqual(circusEnvelope(decodeCircus({ ...a, wallColour: 0xff0000 })));
  });

  it("builds separate roof/entry stock and cheaper geometry at distance", () => {
    const recipe = decodeCircus();
    expect(buildCircus(recipe, 0, true).fracture).toBeDefined();
    const results = ([0, 1, 2] as const).map((lod) => buildCircus(recipe, lod));
    const triangles = results.map((model) =>
      model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0),
    );
    for (const [i, model] of results.entries()) {
      expect(model.facts?.["Roof panels"]).toBe(radialPanels(i === 0 ? 0 : i === 1 ? 1 : 2, false));
      const names = model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]);
      expect(names).toContain("entry.lintel");
      expect(names).toContain("roof.panel.0");
      expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
    }
    expect(triangles[0] ?? 0).toBeGreaterThan(triangles[1] ?? 0);
    expect(triangles[1] ?? 0).toBeGreaterThan(triangles[2] ?? 0);
  });

  it("rejects a portal too wide for a compact shell", () => {
    expect(() => decodeCircus({ width: 18, doors: 8 })).toThrow(/does not fit/);
    expect(() => decodeCircus({ depth: Infinity })).toThrow(/range/);
  });
});

it("preserves closed recipes and a continuous stage envelope on extreme ovals", () => {
  expect(decodeCircus({ interior: false })).toEqual(decodeCircus());
  expect(() => decodeCircus({ interior: "on" })).toThrow(/interior/);
  for (const [width, depth, eaves] of [
    [18, 16, 4],
    [62, 16, 18],
    [18, 60, 7],
  ] as const) {
    const recipe = decodeCircus({ interior: true, width, depth, eaves, doors: 2 });
    const asset = buildCircus(recipe, 0, true);
    expect(asset.fracture).toBeDefined();
    const surfaces = asset.meshes.flatMap((m) => m.surfaces ?? []);
    expect(surfaces.some((s) => s.part === "entry.left.glazing")).toBe(false);
    expect(surfaces.find((s) => s.part === "service.party")?.partType).toContain("Partition");
    expect(surfaces.some((s) => s.part === "terrace.0")).toBe(true);
    expect(asset.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
  }
});
