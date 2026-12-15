import { createResolver } from "@scenurgy/generation-pack/providers";
import { routeProviders } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Instance } from "@scenurgy/generation-pack";
import { lampPoints, streetPracticalLights } from "../../apps/client/generation/street-lighting";

const sample = (x: number, emission: number, yaw = 0): Instance => ({
  id: String(x),
  classId: "street-light",
  providerId: "test:lamp",
  at: { x, y: 2, z: 90 },
  yaw,
  meshes: [
    {
      part: "lamp.0.diffuser.lens",
      material: "light",
      emission,
      color: [1, 0.8, 0.5],
      positions: new Float32Array([1, 5, 0, 3, 5, 0, 1, 6, 0]),
      indices: new Uint16Array([0, 1, 2]),
    },
  ],
});

describe("City street spill", () => {
  it("honours the native head, pivot, rotation, material color and off value", () => {
    const [p, ...rest] = lampPoints([sample(100, 1, Math.PI / 2), sample(300, 0)]);
    expect(rest).toHaveLength(0);
    expect(p?.x).toBeCloseTo(100);
    expect(p?.z).toBeCloseTo(88);
    expect(p?.y).toBeCloseTo(6.94);
    expect(p?.color).toEqual([1, 0.8, 0.5]);
  });

  it("finds actual diffuser meshes from the vector street-light provider", async () => {
    const resolve = createResolver(routeProviders);
    for (const lod of [0, 1, 2] as const) {
      const r = await resolve({
        id: "test:fixture",
        classId: "street-light",
        seed: 516,
        lod,
        streetside: "avenue",
      });
      if (r.issue) throw Error(r.issue.message);
      const points = lampPoints([{ ...sample(0, 0), meshes: r.asset.meshes }]);
      expect(points.length).toBeGreaterThan(0);
      expect(points.every((p) => p.height > 2 && p.height < 15)).toBe(true);
    }
  });

  it("does not spawn one scene light per fixture, and follows the rebased observer", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const rig = streetPracticalLights(scene, 0.8);
      rig.read([sample(100, 1), sample(110, 1), sample(120, 1), sample(125, 1)], [100, 90]);
      rig.follow(new Vector3(0, 1.75, 0));
      expect(scene.lights).toHaveLength(2);
      expect(scene.lights.every((l) => l.intensity > 0)).toBe(true);
      rig.follow(new Vector3(0, 60, 0));
      expect(scene.lights.every((l) => l.intensity === 0)).toBe(true);
      rig.read([sample(500, 1)], [500, 90]);
      rig.follow(new Vector3(0, 1.75, 0));
      expect(scene.lights.filter((l) => l.intensity > 0)).toHaveLength(1);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
