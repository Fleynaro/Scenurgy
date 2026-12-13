import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import { GallerySurfaceMapBudget } from "@scenurgy/asset-sdk";
import type { GallerySurfaceMap } from "@scenurgy/asset-sdk";
import { resolveInterior } from "@scenurgy/star-wars-pack/levels/theed-palace-interiors";
import {
  makeStoneFinish,
  PalaceStoneAtlas,
} from "@scenurgy/star-wars-pack/levels/theed-palace-interiors/materials";

const walls = new Float32Array([0, 0, 0, 7.6, 0, 0, 7.6, 7.6, 0, 0, 7.6, 0]);
/** @param x - Face normal X. @param y - Y. @param z - Z. @returns Four independent corners like the palace writer. */
const normals = (x: number, y: number, z: number) =>
  Float32Array.from(
    Array(4)
      .fill(0)
      .flatMap(() => [x, y, z]),
  );
const front = normals(0, 0, 1);
/** @param map - Expected textured layer. @returns Actual bytes without a snapshot of megabytes of numeric text. */
function fingerprint(map: GallerySurfaceMap) {
  return createHash("sha256").update(map.rgba).digest("hex");
}
/** @param result - Worker surface channel. @returns Checked raster rather than an optional placeholder. */
function stone(result: { readonly surfaceMap?: GallerySurfaceMap }) {
  if (!result.surfaceMap) throw Error("Missing mineral map");
  return result.surfaceMap;
}

it("addresses marble by material and seed, not construction order or incidental room dimensions", () => {
  const coat = makeStoneFinish(resolveInterior(), 0);
  const first = stone(coat("vein", walls, front));
  const other = makeStoneFinish(resolveInterior({ depth: 34 }), 0);
  const field = stone(other("field", walls, front));
  const second = stone(other("vein", walls, front));
  const different = stone(
    makeStoneFinish(resolveInterior({ seed: 65535 }), 0)("vein", walls, front),
  );
  expect(first.rgba === second.rgba).toBe(false);
  expect(fingerprint(first)).toBe(fingerprint(second));
  expect(fingerprint(first)).not.toBe(fingerprint(field));
  expect(fingerprint(first)).not.toBe(fingerprint(different));
  expect(new Set(first.rgba).size).toBeGreaterThan(60);
});
it("uses a whole periodic quarry tile, with smooth seams instead of four identical copies", () => {
  const layer = stone(makeStoneFinish(resolveInterior(), 0)("vein", walls, front));
  const { width, height, rgba, uv } = layer;
  expect(layer.repeatV).toBe(true);
  expect(uv[2]).toBeCloseTo(7.6 / 5.12);
  expect(uv[5]).toBeCloseTo(7.6 / 5.12);
  expect(width).toBe(512);
  expect(height).toBe(width);
  // Wrapping the same pseudo-random control lattice should produce a seam
  // no stronger than a normal neighbouring texel step. Check both axes
  // independently: an atlas with a hard edge can look fine from far away.
  for (const horizontal of [true, false]) {
    const sample = (i: number, j: number) =>
      rgba[4 * (horizontal ? i + j * width : j + i * width) + 1] ?? NaN;
    let edge = 0,
      inside = 0,
      half = 0;
    for (let j = 0; j < height; j++) {
      edge += Math.abs(sample(0, j) - sample(width - 1, j));
      for (let i = 1; i < width; i++) inside += Math.abs(sample(i, j) - sample(i - 1, j));
      for (let i = 0; i < width / 2; i++) half += Math.abs(sample(i, j) - sample(i + width / 2, j));
    }
    expect(half).toBeGreaterThan(0);
    expect(edge).toBeLessThan((1.8 * inside) / (width - 1));
  }
});
it("uses the actual face normals for XY, ZY and XZ projections including negative coordinates and long walls", () => {
  const coat = makeStoneFinish(resolveInterior(), 1);
  const floor = new Float32Array([0, 2, 0, 7.6, 2, 0, 7.6, 2, 7.6, 0, 2, 7.6]);
  const side = new Float32Array([4, 0, 0, 4, 0, 7.6, 4, 7.6, 7.6, 4, 7.6, 0]);
  const target = stone(coat("base", walls, front)).uv;
  expect(stone(coat("base", floor, normals(0, 1, 0))).uv).toEqual(target);
  expect(stone(coat("base", side, normals(-1, 0, 0))).uv).toEqual(target);
  const oversize = new Float32Array([-19, 0, 1, 19, 0, 1, 19, 15.5, 1, -19, 15.5, 1]);
  const map = stone(coat("field", oversize, front));
  expect(new GallerySurfaceMapBudget().bytes(map, 4)).toBe(map.rgba.byteLength + 32);
  expect((map.uv[2] ?? 0) - (map.uv[0] ?? 0)).toBeGreaterThan(0.8);
  expect(() => coat("vein", walls, new Float32Array(3))).toThrow();
  expect(() => coat("vein", walls, normals(0, 0, 0))).toThrow();
});
it("shares pixels, not UV ownership, across composed rooms and regenerates detached worker buffers", () => {
  const atlas = new PalaceStoneAtlas(),
    c = resolveInterior();
  const a = makeStoneFinish(c, 0, atlas),
    b = makeStoneFinish({ ...c, polish: 0.01 }, 0, atlas);
  const first = stone(a("vein", walls, front)),
    second = stone(b("vein", walls, front));
  expect(first.rgba === second.rgba).toBe(true);
  expect(first.uv).not.toBe(second.uv);
  const budget = new GallerySurfaceMapBudget();
  expect(budget.bytes(first, 4)).toBe(first.rgba.byteLength + 32);
  expect(budget.bytes(second, 4)).toBe(32);
  const old = fingerprint(first);
  const delivered = structuredClone(first, { transfer: [first.rgba.buffer, first.uv.buffer] });
  expect(second.rgba.byteLength).toBe(0);
  expect(fingerprint(delivered)).toBe(old);
  const next = stone(b("vein", walls, front));
  expect(fingerprint(next)).toBe(old);
  expect(next.rgba === first.rgba).toBe(false);
  const repaint = stone(
    makeStoneFinish({ ...c, shaftColor: 0x112233 }, 0, atlas)("vein", walls, front),
  );
  expect(repaint.rgba === next.rgba).toBe(false);
});
it("bounds image memory separately from UVs and retains only scalar stone at far LOD", () => {
  const types = ["vein", "field", "base", "tile", "edge", "dark"] as const;
  const budget = new GallerySurfaceMapBudget();
  const sizes = ([0, 1, 2] as const).map((lod) => {
    const material = makeStoneFinish(resolveInterior(), lod);
    return types.reduce((sum, paint) => {
      const coat = material(paint, walls, front);
      const map = coat.surfaceMap;
      return sum + budget.bytes(map, 4) - (map?.uv.byteLength ?? 0);
    }, 0);
  });
  expect(sizes).toEqual([3145728, 786432, 0]);
  const zero = makeStoneFinish(resolveInterior({ veinStrength: 0, shaftColor: 0x55aa00 }), 0);
  expect(zero("vein", walls, front).surfaceMap).toBeUndefined();
  expect(zero("vein", walls, front).color).toEqual([1 / 3, 2 / 3, 0]);
});
it("keeps glazing opacity, the red signal and polished brass independent from the stone texture", () => {
  for (const lod of [0, 1, 2] as const) {
    const coat = makeStoneFinish(resolveInterior({ glassOpacity: 0.27 }), lod);
    const pane = coat("glazing", walls, front);
    expect(pane.opacity).toBe(0.27);
    expect(pane.surfaceMap).toBeUndefined();
    const signal = coat("lamp", walls, front);
    expect(signal.emission).toBeGreaterThan(1);
    expect(signal.color[0]).toBeGreaterThan(signal.color[1]);
    expect(coat("gold", walls, front).metallic).toBeGreaterThan(0.5);
    expect(coat("door", walls, front).emission).toBeUndefined();
  }
});
