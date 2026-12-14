import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { expect, it } from "vitest";
import { ClearFinish } from "../../apps/client/gallery/rendering/clear-finish";
import { Microstructure } from "../../apps/client/gallery/rendering/microstructure";

it("retains distinct PBR programs for grain, weave and fibres after registering a second finish", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    // Hold mesh attributes, coating and base material constant. Babylon
    // regenerates plugin defines on registration of the second finish.
    // Observe the resulting effect key instead of the plugin's own name.
    const mesh = CreateBox("coupon", {}, scene);
    mesh.setVerticesData("detailCoord", new Float32Array(3 * mesh.getTotalVertices()), false, 3);
    const programs = new Set<string>();
    for (const kind of ["grain", "weave", "fibres"] as const) {
      for (const strength of [0.25, 0.8]) {
        const material = new PBRMaterial("sample", scene);
        new Microstructure(material, { kind, strength });
        new ClearFinish(material, 0.3);
        material.onEffectCreatedObservable.add(({ effect }) => programs.add(effect.defines));
        await material.forceCompilationAsync(mesh);
      }
    }
    // Changing only the uniform must reuse the same program.
    expect(programs.size).toBe(3);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("compiles exactly one HD pile variant and restores the ordinary finish on the same material", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mesh = CreateBox("groomed", {}, scene);
    mesh.setVerticesData("detailCoord", new Float32Array(2 * mesh.getTotalVertices()), false, 2);
    const programs = new Set<string>();
    for (const nap of [undefined, 0, 1]) {
      const material = new PBRMaterial("strand", scene);
      const plugin = new Microstructure(material, {
        kind: "fibres",
        strength: 0.6,
        ...(nap === undefined ? {} : { nap }),
      });
      new ClearFinish(material, 0.3);
      let key = "";
      material.onEffectCreatedObservable.add(({ effect }) => {
        key = effect.defines;
        programs.add(key);
      });
      for (const hd of [false, true, false]) {
        plugin.setQuality(hd);
        await material.forceCompilationAsync(mesh);
        expect(key.includes("#define SCENURGY_PILE")).toBe(nap !== undefined);
        expect(key.includes("#define SCENURGY_BUNDLE_HD")).toBe(nap !== undefined && hd);
      }
    }
    expect(programs.size).toBe(3);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
