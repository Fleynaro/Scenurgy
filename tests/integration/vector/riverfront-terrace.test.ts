import { expect, it } from "vitest";
import type { Area, Line, VectorMap } from "@scenurgy/generation-pack";
import { surfaceFor, surfaceMeshes } from "@scenurgy/generation-pack/terrain";

const p = (x: number, z: number) => ({ x, z });
const river: Line = {
  kind: "line",
  id: "Sikora",
  role: "river",
  width: 64,
  points: [p(0, -256), p(0, 148), p(21, 248)],
};
const strip: Area = {
  kind: "area",
  id: "West-bank-works",
  role: "context",
  context: { riverfront: 1, density: 0 },
  points: [p(-100, -92), p(-16, -92), p(-16, 92), p(-100, 92)],
};
const map = (seed: number, ...features: VectorMap["features"]): VectorMap => ({
  version: 1,
  mode: "exterior",
  seed,
  context: { era: "modern", density: 0 },
  features,
});

it("grades a dry lower shelf on the authored bank without shifting water or the upper street", () => {
  for (const seed of [23041, 40491]) {
    const native = surfaceFor(map(seed, river));
    const fitted = surfaceFor(map(seed, river, strip));
    const paletteReset = surfaceFor(map(seed, river, { ...strip, context: { riverfront: 0 } }));
    for (let z = -56; z <= 56; z += 16) {
      expect(fitted.riverfrontAt(p(-42, z))).toBe(1);
      expect(fitted.groundAt(p(-40, z))).toBe(3.75);
      expect(native.groundAt(p(-40, z))).toBeGreaterThan(4.4);
      for (const x of [-90, -55, -32, -28, 32, 40]) {
        expect(fitted.groundAt(p(x, z))).toBe(native.groundAt(p(x, z)));
        expect(fitted.wetDistance(p(x, z))).toBe(native.wetDistance(p(x, z)));
      }
      // Witness both sides of the actual 4 m triangle clipped at stage.
      for (const x of [-33.2, -32.01, -32, -31.99, -29.8]) {
        expect(fitted.waterAt(p(x, z + 0.8))).toBe(native.waterAt(p(x, z + 0.8)));
      }
      expect(paletteReset.knot(-40, z)).toEqual(native.knot(-40, z));
    }
    expect(fitted.riverfrontAt(p(-40, 87))).toBeCloseTo(0.33, 2);
    expect(fitted.riverfrontAt(p(-40, 105))).toBe(0);
  }
});

it("never treats a lake, marine contact, hard road or global setting as the bank-work strip", () => {
  const seed = 23041;
  const bounds = [p(-34, -86), p(28, -86), p(28, 86), p(-34, 86)];
  const lake: Area = { id: "Pond", kind: "area", role: "lake", points: bounds };
  const sea: Area = { ...lake, id: "Tide", role: "sea" };
  const road: Line = {
    id: "Road-shoulder",
    kind: "line",
    role: "road",
    width: 10,
    points: [p(-45, -120), p(-45, 120)],
  };
  for (const features of [[lake], [river, lake], [river, sea], [river, road]]) {
    const native = surfaceFor(map(seed, ...features));
    const fitted = surfaceFor(map(seed, ...features, strip));
    expect(fitted.riverfrontAt(p(-40, 0))).toBe(0);
    expect(fitted.knot(-40, 0)).toEqual(native.knot(-40, 0));
  }
  const global = { ...map(seed, river), context: { riverfront: 1 } };
  expect(surfaceFor(global).knot(-40, 0)).toEqual(surfaceFor(map(seed, river)).knot(-40, 0));
});

it("keeps the same signed mesh seam and mesh counts in a native river reach", () => {
  const north = { min: p(-128, -128), max: p(0, 0) };
  const south = { min: p(-128, 0), max: p(0, 128) };
  const stage = (seed: number, zone: Area, first: typeof north, distant = false) =>
    surfaceMeshes(first, surfaceFor(map(seed, river, zone)), () => false, undefined, undefined, distant);
  const seed = 23041;
  const a = stage(seed, strip, north);
  const b = stage(seed, { ...strip, points: [...strip.points].reverse() }, south, true);
  const reference = stage(seed, { ...strip, context: {} }, north);
  const parts = (items: typeof a) =>
    items.flatMap((o) => o.meshes.map((m) => [m.part, m.positions.length, m.indices.length]));
  expect(parts(a)).toEqual(parts(reference));
  expect(a[0]?.meshes[0]?.colors).not.toEqual(reference[0]?.meshes[0]?.colors);
  const edge = (items: typeof a, z: number) => {
    const mesh = items[0]?.meshes[0];
    if (!mesh?.positions || !mesh.colors || !mesh.normals) throw new Error("missing native soil");
    const found = new Map<number, number[]>();
    for (let i = 0; i < mesh.positions.length; i += 3) {
      if (mesh.positions[i + 2] !== z) continue;
      const c = (i / 3) * 4;
      found.set(Number(mesh.positions[i]), [
        Number(mesh.positions[i + 1]),
        ...mesh.normals.slice(i, i + 3),
        ...mesh.colors.slice(c, c + 4),
      ]);
    }
    return found;
  };
  expect(edge(a, 128).size).toBe(33);
  expect(edge(b, 0)).toEqual(edge(a, 128));
});
