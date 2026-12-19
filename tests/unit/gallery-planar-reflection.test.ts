import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { Texture } from "@babylonjs/core/Materials/Textures/texture";
import { Scene } from "@babylonjs/core/scene";
import { galleryPlanarGroup, galleryPlanarReflection, type GalleryMesh } from "@scenurgy/asset-sdk";
import { describe, expect, it } from "vitest";
import { measure } from "../../apps/client/gallery/catalog";
import { FloorReflection } from "../../apps/client/gallery/rendering/floor-reflection";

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
  it("admits only dedicated upward receivers, without changing geometry counts", () => {
    const { planarReflection: _reflection, ...plain } = floor;
    expect(galleryPlanarReflection(floor)).toEqual({ y: 0, strength: 0.8 });
    expect(galleryPlanarReflection(plain)).toBeUndefined();
    expect(galleryPlanarGroup({ meshes: [plain] })).toBeUndefined();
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

  it("admits several independent mounted draws at the same nonzero Y and strength", () => {
    const mounts = Array.from(
      { length: 4 },
      (_, i): GalleryMesh => ({
        ...floor,
        material: i % 2 ? "alloy-a" : "alloy-b",
        part: "floor" + i,
        positions: floor.positions.map((p, j) =>
          j % 3 === 0 ? p + i * 4 : j % 3 === 1 ? p - 28 * 1.25 : p,
        ),
        planarReflection: { y: -35, strength: 0.8 },
      }),
    );
    const group = galleryPlanarGroup({ meshes: mounts });
    expect(group?.plane).toEqual({ y: -35, strength: 0.8 });
    expect(Array.from(group?.receivers ?? [])).toEqual(mounts);
    expect(measure({ meshes: mounts }).triangles).toBe(4);
  });

  it("rejects more than one live plane, more than one strength or excess draw domains", () => {
    const raised = {
      ...floor,
      positions: floor.positions.map((p, i) => (i % 3 === 1 ? p + 1 : p)),
      planarReflection: { y: 1, strength: 0.8 },
    };
    const weaker = { ...floor, planarReflection: { y: 0, strength: 0.6 } };
    expect(galleryPlanarGroup({ meshes: [raised] })).toBeTruthy();
    for (const meshes of [
      [floor, raised],
      [floor, weaker],
      Array.from({ length: 9 }, (_, i) => ({ ...floor, part: "floor" + i })),
    ]) {
      expect(galleryPlanarGroup({ meshes })).toBeNull();
      expect(() => measure({ meshes })).toThrow("Invalid planar reflection receiver");
    }
  });

  it("keeps ordinary PBR projection for moving or SpaceSim models", () => {
    const rigid = { meshes: [floor] };
    const moving = {
      ...rigid,
      mechanisms: {
        schemaVersion: 1,
        controls: [
          {
            id: "lift",
            label: "Lift",
            initial: 0,
            durationTicks: 60,
            outputs: [{ part: floor.part, kind: "translate", delta: [0, 1, 0] }],
          },
        ],
      },
    } as const;
    expect(galleryPlanarGroup({ ...rigid, presentation: "space" })).toBeUndefined();
    expect(galleryPlanarGroup(moving)).toBeUndefined();
    expect(measure(moving).triangles).toBe(1);
  });
});

it("shares one live target across receiver materials and restores each baseline", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  const a = new PBRMaterial("floor A", scene),
    b = new PBRMaterial("floor B", scene);
  const baseA = new Texture(null, scene),
    baseB = new Texture(null, scene);
  a.reflectionTexture = baseA;
  b.reflectionTexture = baseB;
  Object.assign(engine.getCaps(), {
    textureLOD: true,
    maxTextureSize: 512,
    maxRenderTextureSize: 512,
  });
  const lease = new FloorReflection(scene, [a, b, a], { y: 0.2, strength: 0.8 }, []);
  const registeredMirrors = () =>
    scene.textures.filter((t) => t.name === "Gallery floor reflection");
  try {
    lease.set("standard", 1, true);
    const small = a.reflectionTexture;
    expect(lease.edge).toBe(256);
    expect(small).not.toBe(baseA);
    expect(b.reflectionTexture).toBe(small);
    expect(registeredMirrors()).toEqual([small]);
    lease.set("standard", 0.1, true);
    expect(lease.edge).toBe(0);
    expect(a.reflectionTexture).toBe(baseA);
    expect(b.reflectionTexture).toBe(baseB);
    expect(registeredMirrors()).toEqual([small]);
    lease.set("ultra", 1, true);
    expect(lease.edge).toBe(512);
    const large = a.reflectionTexture;
    expect(b.reflectionTexture).toBe(large);
    expect(registeredMirrors()).toEqual([large]);
    lease.set("eco", 1, true);
    expect(a.reflectionTexture).toBe(baseA);
    expect(b.reflectionTexture).toBe(baseB);
    expect(registeredMirrors()).toEqual([]);
  } finally {
    lease.dispose();
    scene.dispose();
    engine.dispose();
  }
});
