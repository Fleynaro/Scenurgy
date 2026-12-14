import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { ClearFinish } from "../../apps/client/gallery/rendering/clear-finish";
import { Microstructure } from "../../apps/client/gallery/rendering/microstructure";

it("retains distinct PBR programs for grain, weave, fibres and volume sections after registering a second finish", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    // Hold mesh attributes, coating and base material constant. Babylon
    // regenerates plugin defines on registration of the second finish.
    // Observe the resulting effect key instead of the plugin's own name.
    const mesh = CreateBox("coupon", {}, scene);
    mesh.setVerticesData("detailCoord", new Float32Array(3 * mesh.getTotalVertices()), false, 3);
    const programs = new Set<string>();
    for (const kind of ["grain", "weave", "fibres", "laminate"] as const) {
      for (const strength of [0.25, 0.8]) {
        const material = new PBRMaterial("sample", scene);
        new Microstructure(material, { kind, strength });
        new ClearFinish(material, 0.3);
        material.onEffectCreatedObservable.add(({ effect }) => programs.add(effect.defines));
        await material.forceCompilationAsync(mesh);
      }
    }
    // Changing only the uniform must reuse the same program.
    expect(programs.size).toBe(4);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("switches only the laminate's smallest cuts on HD transitions, retaining one material and the same mesh", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mesh = CreateBox("broken plate", {}, scene);
    mesh.setVerticesData("detailCoord", new Float32Array(3 * mesh.getTotalVertices()), false, 3);
    const material = new PBRMaterial("charred stock", scene);
    const finish = new Microstructure(material, { kind: "laminate", strength: 1 });
    const original = mesh.getVerticesData("detailCoord");
    const keys: string[] = [];
    material.onEffectCreatedObservable.add(({ effect }) => keys.push(effect.defines));
    for (const hd of [false, true, false]) {
      finish.setQuality(hd);
      await material.forceCompilationAsync(mesh);
      const key = keys.at(-1);
      expect(key).toContain("SCENURGY_DETAIL_LAMINATE");
      expect(key?.includes("SCENURGY_LAMINATE_HD")).toBe(hd);
      expect(key).not.toContain("SCENURGY_BUNDLE_HD");
      expect(mesh.getVerticesData("detailCoord")).toBe(original);
      expect(material.getActiveTextures()).toHaveLength(0);
    }
    expect(new Set(keys).size).toBe(2);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
