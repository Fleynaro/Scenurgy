import { parseDurableId } from "@scenurgy/contracts";
import { SubtractiveVolumeBuilder } from "@scenurgy/nature-pack";
import type { SubtractiveVolume } from "@scenurgy/nature-pack";
import { expect, it } from "vitest";
import { reduceSheet } from "../../apps/client/rendering/static-surfaces/compact";
import { checkSheetBoundary } from "../../apps/client/rendering/static-surfaces/lattice";

function field(scale: number, x: number, gate = 2): SubtractiveVolume {
  return {
    frame: parseDurableId("test:cell-cover", ""),
    sourcePin: "a".repeat(64),
    originMm: [x, -125, 12500],
    cellMm: scale,
    size: [9, 7, 7],
    columns: Array.from({ length: 9 * 7 }, (_, i) => (i % 9 < 2 ? 1 : 7)),
    voids: [{ min: [gate, 1, 2], max: [8, 5, 5] }],
    protected: [],
    protectedComplete: true,
  };
}
function build(q: SubtractiveVolume) {
  const built = new SubtractiveVolumeBuilder().build(q);
  if (built.kind !== "Built") throw Error("Expected a real exposed field");
  return built.mesh.geometry;
}
function sample(q: SubtractiveVolume) {
  const source = build(q),
    coarse = reduceSheet(q, source);
  if (!coarse) throw Error("No surface reduction");
  return { source, coarse };
}

it.each([
  [125, -10625],
  [500, 0],
  [2000, 9000],
])("compacts %d mm cells around an actual aperture without touching its perimeter", (scale, x) => {
  const q = field(scale, x),
    { source, coarse } = sample(q);
  expect(coarse.indices.length).toBeLessThan(source.indices.length * 0.7);
  expect(coarse.positions.length).toBeLessThan(source.positions.length * 0.5);
  checkSheetBoundary(q, source, coarse);
  checkSheetBoundary(q, coarse, source);
  const opposite = structuredClone(source);
  opposite.indices.set([0, 1, 3, 1, 2, 3]);
  checkSheetBoundary(q, opposite, coarse);
  // An independently generated cap is valid geometry in its own right;
  // it is not a permissible visual replacement for the open approach.
  const sealed = sample(field(scale, x, 3));
  expect(() => {
    checkSheetBoundary(q, source, sealed.coarse);
  }).toThrow(/lattice/u);
  expect(() => {
    checkSheetBoundary(q, sealed.source, coarse);
  }).toThrow(/lattice/u);
});
it("rejects a hole, excess face, reversed face, displaced vertex and unreferenced storage", () => {
  const q = field(250, 875),
    { source, coarse } = sample(q);
  const { indices, positions, normals } = coarse;
  const flip = indices.slice();
  flip.set([Number(flip[2]), Number(flip[1]), Number(flip[0])]);
  const extra = new Uint16Array(indices.length + 3);
  extra.set(indices);
  extra.set(indices.subarray(0, 3), indices.length);
  const moved = positions.slice();
  moved[0] = Number(moved[0]) + 0.125;
  const reserve = new Float32Array(positions.length + 1);
  reserve.set(positions);
  for (const altered of [
    { ...coarse, indices: indices.slice(3) },
    { ...coarse, indices: flip },
    { ...coarse, indices: extra },
    { ...coarse, positions: moved },
    { ...coarse, normals: new Float32Array(normals.length) },
    { ...coarse, positions: reserve.subarray(0, positions.length) },
  ])
    expect(() => {
      checkSheetBoundary(q, source, altered);
    }).toThrow(/lattice/u);
});

it("does not pretend a single cube merits a second tier and caps adversarial work before decoding", () => {
  const q: SubtractiveVolume = { ...field(250, -875), size: [1, 1, 1], columns: [1], voids: [] };
  const source = build(q);
  expect(reduceSheet(q, source)).toBeUndefined();
  expect(() => reduceSheet({ ...q, size: [33, 1, 1] }, source)).toThrow(/lattice/u);
  expect(() => reduceSheet(q, { ...source, indices: new Uint16Array(12294) })).toThrow(/lattice/u);
  expect(() => reduceSheet(q, { ...source, indices: new Uint32Array(source.indices) })).toThrow(
    /lattice/u,
  );
});
