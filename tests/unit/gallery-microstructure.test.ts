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

it("keeps a single textureless GPU program for all exposed material chart tags", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const mesh = CreateBox("sample with flat material tags", {}, scene);
    const samples = new Float32Array(4 * mesh.getTotalVertices());
    // The box has six faces. Include all three pitch-scaled fields as
    // flat face labels rather than an out-of-reach modulo on six samples.
    const tags = [0, 1, 3, 5, 6, 7];
    for (let i = 0; i < mesh.getTotalVertices(); i++)
      samples[4 * i + 3] = tags[Math.floor(i / 4)] ?? 0;
    mesh.setVerticesData("detailCoord", samples, false, 4);
    const material = new PBRMaterial("mixed section", scene);
    const plugin = new Microstructure(material, { kind: "section", strength: 1 });
    let key = "";
    material.onEffectCreatedObservable.add(({ effect }) => {
      key = effect.defines;
    });
    await material.forceCompilationAsync(mesh);
    expect(key).toContain("SCENURGY_DETAIL_SECTION");
    expect(key).not.toContain("SCENURGY_DETAIL_LAMINATE");
    expect(plugin.getCustomCode("vertex")?.CUSTOM_VERTEX_DEFINITIONS).toContain("vec4");
    expect(material.getActiveTextures()).toHaveLength(0);
    expect(mesh.getVerticesData("detailCoord")).toBe(samples);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
