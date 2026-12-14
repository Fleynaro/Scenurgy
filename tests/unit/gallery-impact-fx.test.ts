import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { DirectionalLight } from "@babylonjs/core/Lights/directionalLight";
import { PointLight } from "@babylonjs/core/Lights/pointLight";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createImpactFx } from "../../apps/client/gallery/range/impact-fx";

describe("Models impact effects", () => {
  let engine: NullEngine;
  let scene: Scene;
  beforeEach(() => {
    engine = new NullEngine();
    scene = new Scene(engine);
  });
  afterEach(() => {
    engine.dispose();
  });

  it("bounds overlapping hits to one unpickable draw and one light; exit releases only owned resources", () => {
    const key = new DirectionalLight("Key", Vector3.Down(), scene);
    const counts = () => [
      scene.meshes.length,
      scene.materials.length,
      scene.textures.length,
      scene.lights.length,
    ];
    const before = counts();
    const fx = createImpactFx(scene);
    const mesh = scene.meshes[0];
    expect(mesh?.isEnabled()).toBe(false);
    expect(mesh?.isPickable).toBe(false);
    expect(mesh?.material?.disableDepthWrite).toBe(true);
    expect(mesh?.renderingGroupId).toBe(1);
    expect(mesh?.getTotalIndices()).toBe(4 * (10 + 40 + 1) * 6);
    expect(scene.textures.at(-1)?.getSize()).toMatchObject({ width: 64, height: 64 });
    const allocated = counts();
    expect(allocated).toEqual(before.map((n) => n + 1));
    for (let i = 0; i < 1000; i++) {
      fx.burst([i, 0, -5], [2, 0, 0], 3, 0.75);
      fx.update(1 / 120);
    }
    expect(counts()).toEqual(allocated);
    expect(mesh?.isEnabled()).toBe(true);
    fx.dispose();
    fx.dispose();
    fx.reset();
    fx.burst([0, 0, 0], [0, 0, 1], 1, 1);
    expect(fx.update(0)).toBe(false);
    expect(counts()).toEqual(before);
    expect(key.isDisposed()).toBe(false);
  });

  it("normalises the surface offset and supports two fading colours without touching other lights", () => {
    const fx = createImpactFx(scene, 0);
    const lamp = scene.lights[0];
    if (!(lamp instanceof PointLight)) throw new Error("Missing impact light");
    expect(scene.meshes[0]?.renderingGroupId).toBe(0);
    expect(lamp.intensity).toBe(0);
    fx.burst([20, 19, 18], [0, -10, 0], 5, 0.5);
    expect(lamp.position.y).toBeCloseTo(15.8);
    expect(lamp.diffuse.r).toBeGreaterThan(lamp.diffuse.b);
    const peak = lamp.intensity;
    expect(peak).toBeGreaterThan(0);
    fx.update(0.27);
    expect(lamp.intensity).toBeCloseTo(peak / 8);
    fx.update(0.29);
    expect(lamp.intensity).toBe(0);
    fx.burst([1, 1, 1], [0, 0, -1], 5, 0.5, true);
    expect(lamp.intensity).toBe(peak);
    expect(lamp.diffuse.b).toBeGreaterThan(lamp.diffuse.r);
    fx.reset();
    expect(lamp.intensity).toBe(0);
    expect(fx.update(0)).toBe(false);
    fx.dispose();
  });

  it("preserves staggered lifetimes without a spare light and wakes again after the last slot fades", () => {
    for (let i = 0; i < 4; i++) new DirectionalLight("key" + String(i), Vector3.Down(), scene);
    const fx = createImpactFx(scene);
    fx.burst([0, 0, 1], [0, 0, 1], 2, 1);
    expect(fx.update(1)).toBe(true);
    fx.burst([0, 0, 2], [0, 1, 0], 2, 1);
    expect(fx.update(1.2)).toBe(true);
    expect(fx.update(1)).toBe(false);
    expect(scene.meshes[0]?.isEnabled()).toBe(false);
    fx.burst([0, 0, 4], [0, 0, 1], 2, 1);
    expect(fx.update(0.01)).toBe(true);
    expect(scene.lights).toHaveLength(4);
    fx.dispose();
    expect(scene.lights).toHaveLength(4);
  });

  it("does not spend a slot on malformed events or rewind the animation on a bad clock", () => {
    const fx = createImpactFx(scene);
    fx.burst([0, 0, 0], [0, 0, 0], 1, 1);
    fx.burst([NaN, 0, 0], [0, 0, 1], 1, 1);
    fx.burst([0, 0, 0], [0, 0, 1], 0, 1);
    fx.burst([0, 0, 0], [0, 0, 1], 1, -1);
    fx.burst([0, 0, 0], [0, 0, 1], Infinity, 1);
    expect(fx.update(0)).toBe(false);
    fx.burst([0, 0, 0], [0, 0, 1], 1, 1);
    expect(fx.update(0.7)).toBe(true);
    expect(fx.update(NaN)).toBe(true);
    expect(fx.update(-1)).toBe(true);
    expect(fx.update(1.5)).toBe(false);
    fx.dispose();
  });
});
