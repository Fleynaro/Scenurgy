import { expect, it } from "vitest";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { measure } from "../../../apps/client/gallery/catalog";
import { effectiveStock } from "../../../apps/client/gallery/rendering/physical-surface";

/** @param id - A real installed family. @param edits - Sparse changes to the first
 * recipe, not bypasses of its parameter decoder. @returns Certified output. */
async function build(id: string, edits: GalleryValues) {
  const asset = vehicles.find((card) => card.id === id);
  const preset = asset?.presets[0];
  if (!asset || !preset) throw Error("Missing vehicle " + id);
  return asset.build({ ...preset.values, ...edits });
}

/** @param model - Final projection. @param role - The exact authored finish key.
 * @returns One occurrence of the swatch, never a guessed colour or location. */
function swatch(model: GalleryModel, role: string) {
  const mesh = model.meshes.find((m) => m.material.endsWith(":finish-" + role));
  if (!mesh) throw Error("Missing swatch " + role);
  return mesh;
}

it.each(vehicles)(
  "projects physical materials from the real $id slots",
  async (card) => {
    const model = await build(card.id, { lod: "near" });
    const summary = measure(model);
    const families = new Set<string>();
    let responsive = 0;
    for (const mesh of model.meshes) {
      const stock = effectiveStock(mesh);
      expect(mesh.surfaceMap).toBeUndefined();
      if (mesh.emission !== undefined) {
        expect(stock).toBeUndefined();
        expect(mesh.detail).toBeUndefined();
      }
      if (mesh.opacity !== undefined) expect(stock).toBe("glass");
      if (stock || mesh.detail?.kind === "weave") {
        families.add(stock ?? "weave");
        responsive += mesh.indices.length / 3;
      }
    }
    // A single textured badge must not pass as a whole vehicle. This is a
    // conservative guard on projected faces, not a metric for area on screen.
    expect(responsive).toBeGreaterThan(summary.triangles * 0.65);
    for (const kind of ["enamel", "glass", "metal"]) expect(families.has(kind)).toBe(true);
  },
  30_000,
);

it("keeps passenger glazing distinct from mirrors, optics and body paint", async () => {
  const car = await build("modern-car", { finish: "gloss", tint: 34, powered: false });
  const matte = await build("modern-car", { finish: "matte", tint: 73, powered: true });
  const pane = swatch(car, "glass");
  expect(pane.opacity).toBeCloseTo(0.34);
  expect(swatch(matte, "glass").opacity).toBeCloseTo(0.73);
  expect(swatch(car, "mirror").stock).toBeUndefined();
  expect(swatch(car, "head").emission).toBe(0);
  expect(swatch(matte, "head").emission).toBeGreaterThan(0);
  expect(swatch(car, "dash").stock).toBe("polymer");
  expect(swatch(car, "tyre").stock).toBe("rubber");
  expect(swatch(car, "body").stockStrength).toBeLessThan(swatch(matte, "body").stockStrength ?? 0);
});

it("follows hull stock, independent panel frequency and physical cloth overrides", async () => {
  const oak = await build("procedural-ships", { stock: "oak", weathering: 40, grain: 175 });
  expect(swatch(oak, "hull")).toMatchObject({
    stock: "timber",
    weathering: 0.4,
    weatheringScale: 1.75,
  });
  const resin = await build("procedural-ships", { stock: "composite", weathering: 20, grain: 50 });
  expect(swatch(resin, "hull")).toMatchObject({
    stock: "polymer",
    weathering: 0.2,
    weatheringScale: 0.5,
  });
  expect(swatch(resin, "deck").stock).toBe("timber");
  const cloth = await build("civil-aircraft", { finish: "canvas", lod: "mid" });
  expect(swatch(cloth, "skin").detail?.kind).toBe("weave");
  expect(swatch(cloth, "metal").stock).toBe("metal");
  expect(swatch(cloth, "seat").detail?.kind).toBe("weave");
  expect(swatch(cloth, "engine").stock).toBe("enamel");
}, 30_000);
