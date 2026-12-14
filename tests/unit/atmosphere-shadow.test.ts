import { describe, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { TargetCamera } from "@babylonjs/core/Cameras/targetCamera";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { RenderTargetTexture } from "@babylonjs/core/Materials/Textures/renderTargetTexture";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { parseWorldSeed } from "@scenurgy/contracts";
import { mountAtmosphere } from "../../apps/client/rendering/atmosphere";

/** @returns A real directional projection and rendering clock, without emulating
 * individual matrix entries or asking a fake depth map to prove pixel fidelity. */
function rig() {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const camera = new TargetCamera("observer", new Vector3(0, 2, -3), scene);
  const box = { center: new Vector3(0, 3, 0), span: 42 };
  const lease = mountAtmosphere(scene, {
    seed: parseWorldSeed(4098),
    shadow: box,
    settings: { latitude: 30, declination: 18, hour: 14, daySeconds: 1800 },
  });
  const sun = lease.sun;
  sun.shadowMinZ = 1;
  sun.shadowMaxZ = 300;
  sun.shadowFrustumSize = 120;
  const shadows = new ShadowGenerator(128, sun);
  const map = shadows.getShadowMap();
  if (!map) throw Error("No directional map");
  map.refreshRate = RenderTargetTexture.REFRESHRATE_RENDER_ONCE;
  const reset = vi.spyOn(map, "resetRefreshCounter");
  const clock = vi.spyOn(engine, "getDeltaTime");
  const matrix = () => {
    scene.incrementRenderId();
    return Array.from(shadows.getTransformMatrix().m);
  };
  const step = (ms: number) => {
    clock.mockReturnValue(ms);
    scene.onBeforeCameraRenderObservable.notifyObservers(camera);
  };
  return {
    box,
    sun,
    lease,
    reset,
    step,
    matrix,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

describe("cached solar projection", () => {
  it("keeps the shadow matrix still while the actual beam advances between refreshes", () => {
    const r = rig();
    try {
      const before = r.matrix(),
        direction = r.sun.direction.clone();
      for (let i = 0; i < 10; i++) r.step(16);
      expect(r.reset).not.toHaveBeenCalled();
      expect(r.sun.direction.equals(direction)).toBe(false);
      expect(r.matrix()).toEqual(before);
      for (let i = 0; i < 30; i++) r.step(16);
      expect(r.reset).toHaveBeenCalledTimes(1);
      expect(r.matrix()).not.toEqual(before);
    } finally {
      r.dispose();
    }
  });
  it("reframes a paused light on a changed aperture without waiting for solar movement", () => {
    const r = rig();
    try {
      r.lease.edit({ daySeconds: 0 });
      const before = r.matrix(),
        position = r.sun.position.clone();
      r.reset.mockClear();
      r.box.span *= 2;
      r.box.center.set(-103, 12, 87);
      r.step(0);
      expect(r.reset).toHaveBeenCalledTimes(1);
      expect(r.sun.position.equals(position)).toBe(false);
      expect(r.matrix()).not.toEqual(before);
      const moved = r.matrix();
      for (let i = 0; i < 20; i++) r.step(17);
      expect(r.reset).toHaveBeenCalledTimes(1);
      expect(r.matrix()).toEqual(moved);
      r.box.span /= 2;
      r.box.center.set(0, 3, 0);
      r.step(0);
      expect(r.matrix()).toEqual(before);
    } finally {
      r.dispose();
    }
  });
  it("bounds fast clock refresh and updates immediately on a user scrub", () => {
    const r = rig();
    try {
      r.lease.edit({ daySeconds: 60 });
      r.reset.mockClear();
      for (let i = 0; i < 125; i++) r.step(8);
      expect(r.reset.mock.calls.length).toBeGreaterThan(5);
      expect(r.reset.mock.calls.length).toBeLessThanOrEqual(9);
      const fast = r.matrix();
      r.reset.mockClear();
      r.lease.edit({ daySeconds: 0, hour: 20 });
      expect(r.reset).toHaveBeenCalledTimes(1);
      expect(r.matrix()).not.toEqual(fast);
    } finally {
      r.dispose();
    }
  });
});
