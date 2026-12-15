import { createResolver } from "@scenurgy/generation-pack/providers";
import { routeProviders } from "@scenurgy/generation-pack/urban";
import { describe, expect, it } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import type { Instance } from "@scenurgy/generation-pack";
import { periodStock } from "@scenurgy/indoor-props-pack/period-lights";
import { lampPoints, streetPracticalLights } from "../../apps/client/generation/street-lighting";
import { surfaces } from "../../apps/client/generation/materials";
import { sampling } from "../../apps/client/gallery/rendering/quality";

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

function oil(x: number, mode: "auto" | "on" | "off", yaw = 0): Instance {
  return {
    ...sample(x, 0, yaw),
    classId: "wall-oil-lantern",
    providerId: "indoor-props.period-light",
    params: {
      periodLight: true,
      lampX: 0.21,
      lampY: 2.56,
      lampZ: 0.16,
      lampRange: 3.4,
      lampCandela: 0.85,
      lampEmission: 2.1,
      lightColor: 0xffad58,
      lightPart: "fire.flame",
      brightness: 0.7,
      lightMode: mode,
    },
    meshes: [
      {
        part: "fire.flame",
        material: "light",
        emission: 0,
        opacity: 0,
        unlit: true,
        color: [1, 173 / 255, 88 / 255],
        positions: new Float32Array([0.2, 2.54, 0.16, 0.23, 2.54, 0.16, 0.21, 2.58, 0.16]),
        indices: new Uint16Array([0, 1, 2]),
      },
    ],
  };
}

describe("Period exterior practicals", () => {
  it("uses native material ranges, not the generic name of a flame batch", () => {
    for (const kind of ["wall-oil-lantern", "sheltered-brazier"] as const) {
      for (const lod of [0, 1, 2] as const) {
        const stock = periodStock(kind, lod, { lightMode: "auto" }, () => 0.41);
        const fixture = {
          ...oil(0, "auto"),
          classId: kind,
          params: stock.params,
          meshes: stock.meshes,
        };
        expect(lampPoints([fixture], 0)).toHaveLength(0);
        expect(lampPoints([fixture], 1)).toHaveLength(1);
      }
    }
  });

  it("binds light to the native optical anchor and refuses off or uncertified metadata", () => {
    const lantern = oil(100, "auto", Math.PI / 2);
    expect(lampPoints([lantern, oil(101, "off")], 0)).toEqual([]);
    const [light] = lampPoints(
      [
        lantern,
        oil(101, "off"),
        { ...lantern, providerId: "test:untrusted-provider" },
        { ...lantern, meshes: [] },
      ],
      0.8,
    );
    expect(lampPoints([oil(100, "on")], 0)).toHaveLength(1);
    expect(light?.x).toBeCloseTo(100.16);
    expect(light?.z).toBeCloseTo(89.79);
    expect(light?.y).toBeCloseTo(4.56);
    expect(light?.period?.range).toBe(3.4);
    expect(light?.period?.dx).toBeGreaterThan(0);
  });

  it("uses the same two slots and restores electric head parameters when the observer moves", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const rig = streetPracticalLights(scene, 0.9);
      rig.read([oil(101, "off"), oil(100, "auto"), oil(105, "auto"), sample(131, 1)], [100, 90]);
      rig.follow(new Vector3(0, 4, 0));
      expect(scene.lights).toHaveLength(2);
      expect(scene.lights.every((light) => light.intensity > 0 && light.range === 3.4)).toBe(true);
      rig.follow(new Vector3(31, 4, 0));
      expect(scene.lights.filter((light) => light.intensity > 0)).toHaveLength(1);
      expect(scene.lights[0]?.range).toBeCloseTo(12.5);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });

  it("keeps flame material display-only and retains its mesh identity on reinstall", () => {
    const engine = new NullEngine();
    const scene = new Scene(engine);
    try {
      const fixture = oil(0, "auto"),
        [source] = fixture.meshes;
      if (!source) throw Error("Missing native channel");
      const quality = sampling("standard", engine.getCaps(), 640, 480, 1);
      const day = surfaces(scene, quality, () => 0.15);
      const night = surfaces(scene, quality, () => 0.96);
      expect(day.periodFlame(source, fixture)).toBe(source);
      const lit = night.periodFlame(source, fixture);
      expect(lit).toBe(night.periodFlame(source, fixture));
      expect(lit.emission).toBeGreaterThan(0);
      expect(lit.opacity).toBe(1);
      expect(lit.positions).toBe(source.positions);
      expect(source.emission).toBe(0);
      expect(night.periodFlame(source, { ...fixture, providerId: "test:other" })).toBe(source);
      expect(night.periodFlame(source, oil(0, "off"))).toBe(source);
    } finally {
      scene.dispose();
      engine.dispose();
    }
  });
});
