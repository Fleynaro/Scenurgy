import { describe, expect, it, vi } from "vitest";
import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { ShadowGenerator } from "@babylonjs/core/Lights/Shadows/shadowGenerator";
import "@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent";
import { Vector3 } from "@babylonjs/core/Maths/math.vector";
import { Scene } from "@babylonjs/core/scene";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import type { SiteMaterial, SiteBatch } from "@scenurgy/settlement-pack";
import { signedShadows } from "../../../apps/client/rendering/site/signed-shadows";
import { sizeShadows } from "../../../apps/client/rendering/atmosphere/shadow-volume";
import { SolarLight } from "../../../apps/client/rendering/atmosphere/solar-light";

/** @param width - Native depth-map resolution.
 * @returns A real Babylon caster list, including an original retained mesh. */
function rig(width: number) {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  scene.useRightHandedSystem = true;
  const volume = { center: new Vector3(8, 3, 6), span: 40 };
  const sun = new SolarLight("sun", new Vector3(0.2, -0.8, 0.4).normalize(), scene);
  const generator = new ShadowGenerator(width, sun);
  const size = [40, 10, 38] as const;
  sizeShadows(sun, generator, volume, size);
  const batches = new Map<AbstractMesh, Pick<SiteBatch, "material" | "parts">>();
  const add = (
    name: string,
    x: number,
    y: number,
    material: SiteMaterial = "wood",
    parts: SiteBatch["parts"] = [],
  ) => {
    const mesh = CreateBox(name, { size: 2 }, scene);
    mesh.position.set(x, y, 0);
    mesh.freezeWorldMatrix();
    mesh.receiveShadows = true;
    batches.set(mesh, { material, parts });
    return mesh;
  };
  const original = add("retained", 0, 0);
  generator.addShadowCaster(original);
  const map = generator.getShadowMap();
  if (!map) throw Error("No depth texture");
  const present = signedShadows(scene, sun, generator, volume, size, batches);
  const reset = vi.spyOn(map, "resetRefreshCounter");
  const paint = () => {
    scene.onBeforeRenderObservable.notifyObservers(scene);
    sun.project(volume, 0);
    return map.renderList?.map((m) => m.name);
  };
  return {
    scene,
    generator,
    sun,
    volume,
    map,
    add,
    original,
    present,
    paint,
    reset,
    dispose() {
      scene.dispose();
      engine.dispose();
    },
  };
}

const footprint = { x: 2.15, z: 2.15, halfWidth: 86, halfDepth: 86 };
describe("a single cached depth texture across signed handoffs", () => {
  it("admits only the completed display, refreshes a constant aperture once and restores the original frame", () => {
    const r = rig(1024);
    try {
      const initial = r.map.renderList;
      const start = r.sun.shadowFrustumSize;
      const bias = r.generator.normalBias;
      const textureCount = r.scene.textures.length;
      expect(r.paint()).toEqual(["retained"]);
      const incoming = r.add("fresh", 30, 17);
      incoming.setEnabled(false);
      const failed = r.add("rejected", 1, 500);
      failed.setEnabled(false);
      const old = r.add("old", -57, 137);
      r.add("far", 147, 22);
      r.add("water", 5, -100, "water");
      r.add("glass", 8, 80, "glass");
      r.add("hidden", 0, 60).isVisible = false;
      r.add("retired", 27, 71).dispose();
      r.present(footprint);
      // Stage then shift exactly as frontier-range does in one browser task.
      expect(r.map.renderList).toBe(initial);
      incoming.setEnabled(true);
      old.setEnabled(false);
      expect(r.paint()).toEqual(["retained", "fresh"]);
      expect(r.volume.center.asArray()).toEqual([2.15, 8.5, 2.15]);
      expect(r.volume.span).toBe(172);
      expect(r.sun.shadowFrustumSize).toBeGreaterThan(240);
      r.reset.mockClear();
      for (let i = 0; i < 30; i++) r.paint();
      expect(r.reset).not.toHaveBeenCalled();
      const next = r.add("next", -22, 17);
      incoming.setEnabled(false);
      r.present(footprint);
      expect(r.paint()).toEqual(["retained", "next"]);
      expect(r.reset).toHaveBeenCalledTimes(1);
      r.original.setEnabled(false);
      expect(r.generator.getShadowMap()).toBe(r.map);
      r.present(footprint);
      expect(r.paint()).toEqual(["next"]);
      r.original.setEnabled(true);
      next.dispose();
      r.present();
      expect(r.paint()).toEqual(["retained"]);
      expect(r.map.renderList).toBe(initial);
      expect(r.sun.shadowFrustumSize).toBe(start);
      expect(r.generator.normalBias).toBe(bias);
      expect(r.volume.center.asArray()).toEqual([8, 3, 6]);
      expect(r.volume.span).toBe(40);
      expect(r.scene.textures.length).toBe(textureCount);
    } finally {
      r.dispose();
    }
  });
  it("keeps banks and road sheets as receivers without dropping mixed stock or owned geometry", () => {
    const r = rig(1024);
    try {
      const run = (part: string, owner: string | null = null) => ({
        owner,
        part,
        firstFace: 0,
        faceCount: 12,
      });
      const bank = r.add("bank", 1, -7, "earth", [run("bank")]);
      const road = r.add("road", 4, 2, "stone", [run("path")]);
      const field = r.add("field", 3, 0, "earth", [
        run("ground"),
        run("path"),
        run("wheel-track"),
        run("geologic-section"),
      ]);
      r.add("mixed", 4, 3, "stone", [run("path"), run("rock")]);
      r.add("owner", 8, 1, "earth", [run("ground", "shaft")]);
      r.present(footprint);
      expect(r.paint()).toEqual(["retained", "mixed", "owner"]);
      expect(r.volume.center.y).toBe(-2);
      for (const m of [bank, road, field]) {
        expect(m.receiveShadows).toBe(true);
        expect(m.isEnabled()).toBe(true);
      }
    } finally {
      r.dispose();
    }
  });
  it.each([
    [1024, 131072],
    [2048, 262144],
  ] as const)("declines the whole map over the triangle cap at %i pixels", (resolution, cap) => {
    const r = rig(resolution);
    try {
      const other = r.add("crowd", -14, 7);
      const base = r.original.getTotalIndices();
      const count = vi.spyOn(other, "getTotalIndices").mockReturnValue(3 * cap - base);
      r.present(footprint);
      expect(r.paint()).toEqual(["retained", "crowd"]);
      count.mockReturnValue(3 * (cap + 1) - base);
      r.present(footprint);
      expect(r.paint()).toEqual([]);
      expect(r.scene.shadowsEnabled).toBe(false);
      expect(r.original.isEnabled()).toBe(true);
      expect(other.isEnabled()).toBe(true);
      other.setEnabled(false);
      r.present(footprint);
      expect(r.paint()).toEqual(["retained"]);
      expect(r.scene.shadowsEnabled).toBe(true);
    } finally {
      r.dispose();
    }
  });
  it("bounds real native pages independently of triangle count and coalesces superseded requests", () => {
    const r = rig(1024);
    try {
      for (let i = 1; i < 160; i++) r.add(String(i), 0, 1);
      r.present(footprint);
      expect(r.paint()).toHaveLength(160);
      r.add("overflow", 3, 12);
      r.present(footprint);
      expect(r.paint()).toEqual([]);
      expect(r.scene.shadowsEnabled).toBe(false);
      r.present(footprint);
      r.present();
      expect(r.paint()).toEqual(["retained"]);
      expect(r.scene.shadowsEnabled).toBe(true);
    } finally {
      r.dispose();
    }
  });
});
