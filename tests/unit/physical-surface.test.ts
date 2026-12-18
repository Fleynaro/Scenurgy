import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { PBRMaterial } from "@babylonjs/core/Materials/PBR/pbrMaterial";
import { CreateBox } from "@babylonjs/core/Meshes/Builders/boxBuilder";
import { Scene } from "@babylonjs/core/scene";
import { isGalleryStock, type GalleryMesh, type GalleryStock } from "@scenurgy/asset-sdk";
import { expect, it } from "vitest";
import { measure } from "../../apps/client/gallery/catalog";
import { bindWeathering } from "../../apps/client/gallery/rendering/patina";
import { ClearFinish } from "../../apps/client/gallery/rendering/clear-finish";
import {
  effectiveStock,
  PhysicalSurface,
} from "../../apps/client/gallery/rendering/physical-surface";
import { sampling } from "../../apps/client/gallery/rendering/quality";
import { surfaces } from "../../apps/client/generation/materials";

const sample: GalleryMesh = {
  part: "top",
  material: "finish",
  color: [0.4, 0.5, 0.6],
  positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 0, 1]),
  indices: new Uint16Array([0, 2, 1]),
  stock: "stone",
};

it("admits a finite vocabulary, never overriding authored or unlit surfaces", () => {
  expect(effectiveStock(sample)).toBe("stone");
  expect(isGalleryStock("broadleaf")).toBe(true);
  expect(effectiveStock({...sample,stock:"broadleaf"})).toBe("broadleaf");
  for (const bad of [null, "constructor", "__proto__", "brick()", "", []]) {
    expect(isGalleryStock(bad)).toBe(false);
    expect(() => measure({ meshes: [{ ...sample, stock: bad as GalleryStock }] })).toThrow();
  }
  for (const strength of [null, "0.5", false, -0.01, 1.01, NaN, Infinity]) {
    expect(() => measure({ meshes: [{ ...sample, stockStrength: strength as number }] })).toThrow();
  }
  const bare = { ...sample };
  Reflect.deleteProperty(bare, "stock");
  expect(() => measure({ meshes: [{ ...bare, stockStrength: 0.7 }] })).toThrow();
  expect(effectiveStock({ ...sample, stockStrength: 0 })).toBeUndefined();
  expect(effectiveStock({ ...sample, unlit: true })).toBeUndefined();
  expect(effectiveStock({ ...sample, detail: { kind: "grain", strength: 0.4 } })).toBeUndefined();
  expect(
    effectiveStock({
      ...sample,
      surfaceMap: { width: 1, height: 1, rgba: new Uint8Array(4), uv: new Float32Array(6) },
    }),
  ).toBeUndefined();
});

it("keeps stock in the material cache key, not part identity, with no texture allocation", () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const caps = engine.getCaps();
    const make = surfaces(scene, sampling("hd", caps, 512, 512, 1));
    // Babylon lazily creates one scene-shared BRDF lookup with the first
    // PBR swatch. Only incremental allocations count against this provider.
    const base = new PBRMaterial("reference", scene);
    const original = scene.textures.slice();
    const stone = make(sample);
    const duplicate = make({ ...sample, part: "next" });
    const glass = make({ ...sample, stock: "glass" });
    expect(stone.material).toBe(duplicate.material);
    expect(glass.material).not.toBe(stone.material);
    expect(make({ ...sample, stockStrength: 1 }).material).toBe(stone.material);
    const quiet = make({ ...sample, stockStrength: 0.42 });
    expect(quiet.material).not.toBe(stone.material);
    expect(make({ ...sample, stockStrength: 0.42, part: "other" }).material).toBe(quiet.material);
    expect(scene.textures).toEqual(original);
    expect(stone.material?.getActiveTextures()).toEqual(base.getActiveTextures());
    expect(stone.isVerticesDataPresent("uv")).toBe(false);
    expect(stone.isVerticesDataPresent("detailCoord")).toBe(false);
    expect(stone.getVerticesData("position")).toEqual(sample.positions);
    duplicate.dispose();
    glass.dispose();
    make.sweep();
    expect(scene.materials).toContain(stone.material);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("keeps one effect per tier and coating, including returning to Eco on the same material", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const box = CreateBox("fixture", {}, scene);
    const programs = new Set<string>();
    for (const stock of ["timber", "glass", "asphalt", "foam", "polymer"] as const) {
      for (const coated of [false, true]) {
        const m = new PBRMaterial(stock, scene);
        if (coated) new ClearFinish(m, 0.27);
        const plugin = new PhysicalSurface(m, stock, 0.56, "eco");
        let key = "";
        m.onEffectCreatedObservable.add(({ effect }) => {
          key = effect.defines;
          programs.add(key);
        });
        for (const tier of ["eco", "standard", "hd", "ultra", "eco"] as const) {
          plugin.setQuality(tier);
          await m.forceCompilationAsync(box);
          expect(key.includes("SCENURGY_STOCK_FIELD")).toBe(tier !== "eco");
          expect(key.includes("SCENURGY_STOCK_RELIEF")).toBe(tier === "hd" || tier === "ultra");
          expect(key.includes("SCENURGY_STOCK_FINE")).toBe(tier === "ultra");
          expect(key.includes("SCENURGY_CLEAR_FINISH")).toBe(coated);
          expect(m.getActiveTextures()).toHaveLength(0);
        }
      }
    }
    expect(programs.size).toBe(8);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});

it("separates explicit panel frequency from intrinsic wear without doubling it", async () => {
  const engine = new NullEngine();
  const scene = new Scene(engine);
  try {
    const box = CreateBox("panel", {}, scene);
    const keys = new Set<string>();
    for (const scale of [undefined, 1, 3.25]) {
      const paint = new PBRMaterial("paint", scene);
      new ClearFinish(paint, 0.8);
      const mesh: GalleryMesh = {
        ...sample,
        stock: "enamel",
        weathering: 0.36,
        ...(scale === undefined ? {} : { weatheringScale: scale }),
      };
      const stock = effectiveStock(mesh);
      if (!stock) throw Error("Missing topcoat");
      const remaining = bindWeathering(paint, mesh, stock);
      expect(remaining).toBe(scale === undefined ? 0.36 : undefined);
      const surface = new PhysicalSurface(paint, stock, remaining, "eco", 0.23);
      let program = "";
      paint.onEffectCreatedObservable.add(({ effect }) => {
        program = effect.defines;
        keys.add(program);
      });
      for (const tier of ["eco", "hd", "ultra"] as const) {
        surface.setQuality(tier);
        await paint.forceCompilationAsync(box);
        expect(program.includes("SCENURGY_PANEL_PATINA")).toBe(scale !== undefined);
        expect(program.includes("SCENURGY_CLEAR_FINISH")).toBe(true);
        expect(program.includes("SCENURGY_STOCK_FIELD")).toBe(tier !== "eco");
      }
    }
    // Frequency is a uniform. Keep clean and worn layouts apart but don't
    // create a shader for every vehicle or scale.
    expect(keys.size).toBe(6);
  } finally {
    scene.dispose();
    engine.dispose();
  }
});
