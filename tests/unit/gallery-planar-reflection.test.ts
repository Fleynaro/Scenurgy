import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Scene } from "@babylonjs/core/scene";
import { FloorReflection } from "../../apps/client/gallery/rendering/floor-reflection";
import { galleryPlanarReflection, type GalleryMesh } from "@scenurgy/asset-sdk";
import { describe, expect, it } from "vitest";
import { measure } from "../../apps/client/gallery/catalog";

const floor: GalleryMesh = {
  part: "floor",
  material: "alloy",
  color: [0.2, 0.2, 0.2],
  // Fourth vertex is outside the indexed top skin; it cannot reflect.
  positions: Float32Array.of(0, 0, 0, 0, 0, 1, 1, 0, 0, 0, -1, 0),
  indices: Uint16Array.of(0, 1, 2),
  planarReflection: { y: 0, strength: 0.8 },
};

describe("Gallery planar reflection", () => {
  it("admits only a dedicated upward receiver, without changing geometry counts", () => {
    const { planarReflection: _reflection, ...plain } = floor;
    expect(galleryPlanarReflection(floor)).toEqual({ y: 0, strength: 0.8 });
    expect(galleryPlanarReflection(plain)).toBeUndefined();
    expect(measure({ meshes: [floor] })).toEqual(measure({ meshes: [plain] }));
    expect(
      measure({ meshes: [{ ...floor, planarReflection: { y: 0, strength: 0 } }] }).triangles,
    ).toBe(1);
  });

  it("rejects mixed undersides/sidewalls, bad planes and non-opaque appearance", () => {
    const bad: readonly GalleryMesh[] = [
      { ...floor, indices: Uint16Array.of(0, 2, 1) },
      { ...floor, indices: Uint16Array.of(0, 1, 2, 0, 1, 3) },
      { ...floor, planarReflection: { y: 0.015, strength: 0.8 } },
      { ...floor, planarReflection: { y: 0, strength: Infinity } },
      { ...floor, planarReflection: { y: 0, strength: 1.02 } },
      { ...floor, opacity: 0.7 },
      { ...floor, unlit: true },
    ];
    for (const mesh of bad) {
      expect(galleryPlanarReflection(mesh)).toBeUndefined();
      expect(() => measure({ meshes: [mesh] })).toThrow("Invalid planar reflection receiver");
    }
  });

  it("does not allow a second pass in a projection, or a plane on space preview geometry", () => {
    expect(() => measure({ meshes: [floor, { ...floor, part: "floor2" }] })).toThrow(
      "Invalid planar reflection receiver",
    );
    expect(() => measure({ meshes: [floor], presentation: "space" })).toThrow(
      "Invalid planar reflection receiver",
    );
  });
});

it("disposes resized targets and preserves the exact original material reflection", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const material = new PBRMaterial("test floor", scene);
  const baseline = new Texture(null, scene);
  material.reflectionTexture = baseline;
  Object.assign(engine.getCaps(), {
    textureLOD: true,
    maxTextureSize: 512,
    maxRenderTextureSize: 512,
  });
  const lease = new FloorReflection(scene, material, { y: 0.2, strength: 0.8 }, []);
  try {
    lease.set("standard", 1, true);
    const small = material.reflectionTexture;
    expect(lease.edge).toBe(256);
    expect(small).not.toBe(baseline);
    lease.set("standard", 0.1, true);
    expect(lease.edge).toBe(0);
    expect(material.reflectionTexture).toBe(baseline);
    expect(scene.textures).toContain(small);
    lease.set("ultra", 1, true);
    expect(lease.edge).toBe(512);
    expect(scene.textures).not.toContain(small);
    const large = material.reflectionTexture;
    lease.set("eco", 1, true);
    expect(material.reflectionTexture).toBe(baseline);
    expect(scene.textures).not.toContain(large);
  } finally {
    lease.dispose();
    scene.dispose();
    engine.dispose();
  }
});
