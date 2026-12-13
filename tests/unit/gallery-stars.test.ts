import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { describe, expect, it } from "vitest";
import { createStars } from "../../apps/client/gallery/rendering/stars";

describe("camera-relative inspection sky", () => {
  it("owns a bounded, unpickable shell and releases all of its surface resources", () => {
    const engine = new NullEngine();
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const key = new DirectionalLight("Independent key", Vector3.Down(), scene);
      const counts = () =>
        [scene.meshes.length, scene.materials.length, scene.textures.length] as const;
      const baseline = counts();
      // A bare star field needs no tile; the limb cannot invent illumination
      // when a stage has no key. Rebuilding may not retain the old material.
      for (const [orbit, light, tiles] of [
        [false, key, 0],
        [true, undefined, 0],
        [true, key, 1],
        [false, key, 0],
      ] as const) {
        const sky = createStars(scene, orbit, light);
        expect(sky.isPickable).toBe(false);
        expect(sky.material?.disableDepthWrite).toBe(true);
        expect(sky.getTotalVertices()).toBe(8);
        expect(sky.getTotalIndices()).toBe(36);
        expect(sky.getBoundingInfo().boundingSphere.radius).toBeCloseTo(1, 5);
        expect(scene.textures.length).toBe(baseline[2] + tiles);
        if (tiles)
          expect(scene.textures.at(-1)?.getSize()).toMatchObject({ width: 64, height: 64 });
        sky.dispose(false, true);
        expect(counts()).toEqual(baseline);
        expect(key.isDisposed()).toBe(false);
      }
    } finally {
      engine.dispose();
    }
  });
});
