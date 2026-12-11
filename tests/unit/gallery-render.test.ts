import { describe, expect, it } from "vitest";
import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import { measureModel } from "../../apps/client/gallery/rendering/bounds";
import { createThumbnail } from "../../apps/client/gallery/rendering/thumbnail";

/** A thin asymmetric indexed wedge with one spare position outside its bounds. */
const wedge: GalleryMesh = {
  part: "beam",
  material: "slate",
  color: [0.6, 0.2, 0.07],
  positions: Float32Array.of(-2, 0, -0.5, 2, 0, -0.5, -2, 0, 0.5, -1, 0.6, 0, 800, 0, 400),
  indices: Uint16Array.of(0, 1, 3, 1, 2, 3, 2, 0, 3, 0, 2, 1),
};

/** @param pixels - Tightly packed unpremultiplied image. @returns Opaque foreground pixel count. */
function foreground(pixels: Uint8ClampedArray): number {
  let count = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] === 255) count++;
  return count;
}

describe("gallery render projections", () => {
  it("fits referenced vertices, rejects an empty or invalid native projection", () => {
    expect(measureModel({ meshes: [wedge] })).toEqual({
      center: [0, expect.closeTo(0.3), 0],
      size: [4, expect.closeTo(0.6), 1],
      span: 4,
    });
    expect(() => measureModel({ meshes: [] })).toThrow();
    expect(() =>
      measureModel({ meshes: [{ ...wedge, indices: Uint16Array.of(3, 4, 5) }] }),
    ).toThrow();
  });
  it("retains its subject and transparent border through a complete, non-square turntable", () => {
    const draw = createThumbnail({ meshes: [wedge] });
    const first = draw(0, 128, 80);
    for (let n = 0; n < 12; n++) {
      const pixels = draw((2 * Math.PI * n) / 12, 128, 80);
      expect(foreground(pixels)).toBeGreaterThan(95);
      for (let x = 0; x < 128; x++) {
        expect(pixels[x * 4 + 3]).toBe(0);
        expect(pixels[(79 * 128 + x) * 4 + 3]).toBe(0);
      }
    }
    expect(draw(Math.PI / 2, 128, 80)).not.toEqual(first);
    expect(draw(2 * Math.PI, 128, 80)).toEqual(first);
    expect(() => draw(0, 2048, 80)).toThrow();
    expect(() => draw(NaN, 32, 32)).toThrow();
  });
  it("interpolates the actual linear vertex color and alpha over the transparent canvas", () => {
    const colored: GalleryMesh = {
      ...wedge,
      color: [1, 1, 1],
      opacity: 0.5,
      colors: Float32Array.from({ length: 20 }, (_, i) => (i % 4 === 1 || i % 4 === 3 ? 1 : 0)),
    };
    const pixels = createThumbnail({ meshes: [colored] })(0, 80, 80);
    expect(foreground(pixels)).toBe(0);
    expect(
      pixels.some((g, i) => i % 4 === 1 && g > 70 && pixels[i - 1] === 0 && pixels[i + 1] === 0),
    ).toBe(true);
    expect(pixels.some((v, i) => i % 4 === 3 && v > 127 && v < 255)).toBe(true);
  });
  it("adds self-light to the same indexed faces without changing coverage", () => {
    const dim = createThumbnail({ meshes: [wedge] })(0, 96, 96);
    const bright = createThumbnail({ meshes: [{ ...wedge, emission: 1.2 }] })(0, 96, 96);
    expect(foreground(bright)).toBe(foreground(dim));
    expect(bright.some((v, i) => i % 4 === 0 && v > (dim[i] ?? 0) + 20)).toBe(true);
  });
  it("gives the same image for translated geometry with renamed parts and material IDs", () => {
    const positions = wedge.positions.map((value, i) => value + ([3, 2, -4][i % 3] ?? 0));
    const shifted: GalleryModel = {
      meshes: [{ ...wedge, part: "other", material: "other", positions }],
    };
    const a = createThumbnail({ meshes: [wedge] })(1, 80, 48),
      b = createThumbnail(shifted)(1, 80, 48);
    // Float32 includes a small rounding error after translation. Compare occupied samples
    // and aggregate albedo within one channel level instead of rounding world positions.
    expect(foreground(b)).toBe(foreground(a));
    expect(a.every((v, i) => Math.abs(v - (b[i] ?? NaN)) <= 1)).toBe(true);
  });
});
