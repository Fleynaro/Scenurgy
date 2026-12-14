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
