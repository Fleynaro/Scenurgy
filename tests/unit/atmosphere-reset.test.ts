import { expect, it, vi } from "vitest";
import { NullEngine, NullEngineOptions } from "@babylonjs/core/Engines/nullEngine";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { parseWorldSeed } from "@scenurgy/contracts";
import { mountAtmosphere } from "../../apps/client/rendering/atmosphere";

it("restores a signed view from its admitted controls, without remounting or losing the pacing budget", () => {
  const options = new NullEngineOptions();
  options.renderWidth = 1250;
  const engine = new NullEngine(options);
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new TargetCamera("observer", Vector3.Zero(), scene);
  const original = { hour: 13, daySeconds: 843, cloudResponse: 1, cloudScale: 331, cover: 0.55 };
  const lease = mountAtmosphere(scene, {
    seed: parseWorldSeed(9934),
    settings: original,
    origin: () => [-369599091.5, 40, 113084008.25],
  });
  try {
    const admitted = lease.settings,
      frame = lease.frame,
      sun = lease.sun.intensity;
    const meshes = [...scene.meshes],
      textures = [...scene.textures],
      materials = [...scene.materials];
    const clock = vi.spyOn(engine, "getDeltaTime").mockReturnValue(50);
    const firstBands = lease.bands;
    for (let i = 0; i < 150; i++) scene.onBeforeCameraRenderObservable.notifyObservers(camera);
    expect(lease.settings.hour).not.toBe(admitted.hour);
    const reduced = lease.bands;
    expect(reduced).toBeLessThan(firstBands);
    // A later mutation by the installing caller cannot change the reset target.
    original.hour = -99;
    lease.edit({ hour: 21, bearing: -130, cloudScale: 9310, daySeconds: 0, cloudResponse: 0 });
    expect(lease.sun.intensity).not.toBe(sun);
    for (let i = 0; i < 3; i++) {
      lease.reset();
      expect(lease.settings).toEqual(admitted);
      expect(lease.frame).toEqual(frame);
      expect(lease.sun.intensity).toBe(sun);
      expect(lease.bands).toBe(reduced);
    }
    expect(scene.meshes).toEqual(meshes);
    expect(scene.materials).toEqual(materials);
    expect(scene.textures).toEqual(textures);
    expect(scene.activeCamera).toBe(camera);
    clock.mockRestore();
    lease.dispose();
    expect(() => {
      lease.reset();
    }).toThrow("retired");
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
