import { describe, expect, it } from "vitest";
import { GallerySurfaceMapBudget, type GalleryMesh } from "@scenurgy/asset-sdk";
import { measure } from "../../apps/client/gallery/catalog";
import { createThumbnail } from "../../apps/client/gallery/rendering/thumbnail";

const uv = new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]);
const paint = Uint8Array.of(240, 10, 20, 255, 14, 20, 239, 255, 240, 10, 20, 255, 14, 20, 239, 255);
const quad: GalleryMesh = {
  part: "panel",
  material: "paint",
  color: [1, 1, 1],
  unlit: true,
  positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
  indices: new Uint16Array([0, 1, 2, 0, 2, 3]),
  surfaceMap: { width: 2, height: 2, rgba: paint, uv },
};

describe("gallery texture transport and presentation", () => {
  it("charges exact map streams once and keeps triangle counts independent", () => {
    const colorBudget = new GallerySurfaceMapBudget();
    expect(colorBudget.bytes(quad.surfaceMap, 4)).toBe(48);
    expect(colorBudget.bytes(quad.surfaceMap, 4)).toBe(0);
    expect(measure({ meshes: [quad, quad] })).toMatchObject({ bytes: 168, triangles: 4 });
    const padded = new Uint8Array(64).subarray(4, 20);
    const isolated = new GallerySurfaceMapBudget();
    expect(isolated.bytes({ width: 2, height: 2, rgba: padded, uv }, 4)).toBe(96);
    expect(() => colorBudget.bytes({ width: 4, height: 1, rgba: paint, uv }, 4)).toThrow(
      /dimensions/u,
    );
  });

  it("charges one complete shared colour store even without a skeleton", () => {
    const shared = new Float32Array(36).fill(1);
    const meshes = [
      { ...quad, colors: shared.subarray(0, 16) },
      { ...quad, colors: shared.subarray(16, 32) },
    ];
    // Four unused floats still cross the worker boundary. Mip chains do
    // not; this measures transfer inputs, not native texture residency.
    expect(measure({ meshes }).bytes - measure({ meshes: [quad, quad] }).bytes).toBe(
      shared.byteLength,
    );
  });

  it("admits a 4K source only in explicit inspection and charges all bytes", () => {
    const rgba = new Uint8Array(4096 * 2048 * 4);
    const surfaceMap = { width: 4096, height: 2048, rgba, uv };
    const model = { meshes: [{ ...quad, surfaceMap }] };
    expect(() => measure(model)).toThrow(/Invalid gallery surface map/u);
    expect(measure(model, true).bytes).toBe(rgba.byteLength + 92);
    expect(() =>
      new GallerySurfaceMapBudget(true).bytes({ ...surfaceMap, height: 4096 }, 4),
    ).toThrow(/Invalid gallery surface map/u);
  });

  it("rejects unsupported maps before texture allocation", () => {
    const check = new GallerySurfaceMapBudget();
    expect(() => check.bytes({ width: 3, height: 2, rgba: new Uint8Array(24), uv }, 4)).toThrow();
    expect(() =>
      check.bytes({ width: 2, height: 2, rgba: paint, uv: Float32Array.of(0, NaN) }, 4),
    ).toThrow();
    expect(() => check.bytes({ width: 2048, height: 2048, rgba: paint, uv }, 4)).toThrow();
  });

  it("samples distinct subtriangle colors and honors explicit alpha in software cards", () => {
    const visible = createThumbnail({ meshes: [quad] })(0, 140, 96);
    let red = 0,
      blue = 0;
    for (let i = 0; i < visible.length; i += 4) {
      if ((visible[i] ?? 0) - (visible[i + 2] ?? 0) > 35) red++;
      if ((visible[i + 2] ?? 0) - (visible[i] ?? 0) > 35) blue++;
    }
    expect(red).toBeGreaterThan(300);
    expect(blue).toBeGreaterThan(300);
    const clear = paint.slice();
    for (let i = 3; i < clear.length; i += 4) clear[i] = 0;
    const hidden = createThumbnail({
      meshes: [{ ...quad, surfaceMap: { width: 2, height: 2, rgba: clear, uv, alpha: true } }],
    })(0, 140, 96);
    // The older thumbnail contact falloff may only write alpha, never RGB.
    expect(hidden.some((value, i) => i % 4 !== 3 && value > 0)).toBe(false);
  });
});

describe("linear gallery finish channels", () => {
  it("charges shared backing stores once and rejects a conflicting slot interpretation", () => {
    const shared = new Uint8Array(24);
    const normal = shared.subarray(0, 4),
      roughMetal = shared.subarray(16, 20);
    const map = { ...quad.surfaceMap!, physical: { width: 1, height: 1, normal, roughMetal } };
    const budget = new GallerySurfaceMapBudget();
    expect(budget.bytes(map, 4)).toBe(paint.byteLength + uv.byteLength + shared.byteLength);
    expect(budget.bytes(map, 4)).toBe(0);
    expect(() =>
      budget.bytes(
        { ...map, physical: { ...map.physical, normal: roughMetal, roughMetal: normal } },
        4,
      ),
    ).toThrow(/reuse/u);
    expect(() => budget.bytes({ width: 1, height: 1, rgba: normal, uv }, 4)).toThrow(/albedo/u);
  });

  it("rejects physical maps on coverage stock and malformed physical dimensions", () => {
    const map = {
      ...quad.surfaceMap!,
      physical: { width: 1, height: 1, normal: new Uint8Array(4), roughMetal: new Uint8Array(4) },
    };
    const budget = new GallerySurfaceMapBudget();
    expect(() => budget.bytes({ ...map, alpha: true }, 4)).toThrow(/physical/u);
    expect(() => budget.bytes({ ...map, physical: { ...map.physical, width: 4 } }, 4)).toThrow(
      /physical/u,
    );
    expect(() => budget.bytes({ ...map, physical: { ...map.physical, normal: paint } }, 4)).toThrow(
      /physical/u,
    );
    expect(budget.bytes(map, 4)).toBe(56);
  });
});
