import { describe, expect, it } from "vitest";
import { createSurfacePalette } from "@scenurgy/asset-runtime";
import type { SurfaceProfile } from "@scenurgy/asset-runtime";

const swatch: SurfaceProfile = {
  appearance: "test:swatch",
  version: 1,
  albedo: { space: "srgb8", hex: "#800aff" },
  roughness: 0.6,
  metallic: 0,
  emission: { space: "linear", rgb: [0.128, 0.5, 1] },
};

describe("linked metallic-roughness surface profiles", () => {
  it("uses the piecewise sRGB transfer once and leaves linear factors untouched", () => {
    const read = createSurfacePalette([swatch]);
    const surface = read(swatch.appearance);
    // Independent reference values include an eight-bit code below the sRGB
    // knee and middle grey well above it; gamma 2.2 cannot pass this oracle.
    expect(surface.albedo[0]).toBeCloseTo(0.2158605001, 9);
    expect(surface.albedo[1]).toBeCloseTo(0.0030352698, 9);
    expect(surface.albedo[2]).toBe(1);
    expect(surface.emission).toEqual([0.128, 0.5, 1]);
    expect(surface.roughness).toBe(0.6);
    expect(surface.metallic).toBe(0);
    expect(read(swatch.appearance)).toBe(surface);
    expect(() => read("toString")).toThrow(); // Not an object-property lookup.
  });

  it("detaches and freezes shared inputs so an edit cannot leak across instances", () => {
    const rgb: [number, number, number] = [0, 0.5, 1];
    const resolve = createSurfacePalette([{ ...swatch, albedo: { space: "linear", rgb } }]);
    rgb[1] = 1;
    const live = resolve(swatch.appearance);
    expect(live.albedo).toEqual([0, 0.5, 1]);
    expect(Object.isFrozen(live)).toBe(true);
    expect(Object.isFrozen(live.albedo)).toBe(true);
  });

  it("fails before GPU allocation instead of silently substituting or clamping", () => {
    expect(() => createSurfacePalette([swatch, swatch])).toThrow();
    expect(() => createSurfacePalette([{ ...swatch, roughness: Number.NaN }])).toThrow();
    expect(() => createSurfacePalette([{ ...swatch, metallic: 1.01 }])).toThrow();
    expect(() =>
      createSurfacePalette([{ ...swatch, albedo: { space: "srgb8", hex: "grey" } }]),
    ).toThrow();
    expect(() => createSurfacePalette([{ ...swatch, version: 0 }])).toThrow();
  });
});
