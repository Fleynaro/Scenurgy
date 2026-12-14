import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

function lambda() {
  const card = cards.find((c) => c.id === "lambda");
  const geometry = card?.buildGeometry?.bind(card);
  const preset = card?.presets[0]?.values;
  if (!card || !preset || !geometry) throw Error("Missing installed Lambda quality builder.");
  return { card, geometry, preset };
}
const triangles = (m: GalleryModel) =>
  m.meshes.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
function digest(model: GalleryModel) {
  const hash = createHash("sha256");
  for (const mesh of model.meshes) {
    hash.update(mesh.positions);
    if (mesh.normals) hash.update(mesh.normals);
    hash.update(mesh.indices);
    hash.update(JSON.stringify([mesh.part, mesh.surfaces]));
  }
  return hash.digest("hex");
}
const stocks = (m: GalleryModel) =>
  m.meshes.map(({ material, surfaces, opacity, emission }) => [
    material,
    opacity,
    emission,
    surfaces?.map(({ slot, part, sourcePart }) => [slot, part, sourcePart]),
  ]);

it("scales the installed Lambda cockpit without dropping optical or live owners", async () => {
  const { card, geometry, preset } = lambda();
  const stock = await card.build(preset);
  const low = await geometry(preset, { geometryQuality: "eco" });
  const standard = await geometry(preset, { geometryQuality: "standard" });
  const high = await geometry(preset, { geometryQuality: "high" });
  const ultra = await geometry(preset, { geometryQuality: "ultra" });
  expect(digest(low)).toBe(digest(stock));
  expect(digest(standard)).toBe(digest(stock));
  expect(triangles(high)).toBeGreaterThan(triangles(stock));
  expect(triangles(ultra)).toBeGreaterThan(triangles(high));
  for (const model of [high, ultra]) {
    expect(stocks(model)).toEqual(stocks(stock));
    expect(model.mechanisms).toEqual(stock.mechanisms);
    expect(model.mechanisms?.controls.some((c) => c.id === "wing-fold")).toBe(true);
    expect(model.emissionControls).toEqual(stock.emissionControls);
    expect(model.emissionControls?.length).toBeGreaterThan(0);
    expect(model.meshes.every((m) => m.positions.every(Number.isFinite))).toBe(true);
  }
});

it.each<GalleryValues>([{ lod: "mid" }, { lod: "far" }, { interior: false }])(
  "keeps the ship's geometry unchanged outside near crew interiors: %j",
  async (patch) => {
    const { card, geometry, preset } = lambda();
    const values = { ...preset, ...patch };
    expect(digest(await geometry(values, { geometryQuality: "ultra" }))).toBe(
      digest(await card.build(values)),
    );
  },
);

it("keeps edited Lambda layouts within the original near budget", async () => {
  const { card, geometry, preset } = lambda();
  const maximum = Object.fromEntries(
    card.fields.filter((f) => f.kind === "range").map((f) => [f.key, f.max]),
  );
  for (const values of [
    ...card.presets.map((p) => p.values),
    { ...preset, ...maximum, gear: true },
    { ...preset, screens: 2, auxiliary: 0, passengers: 0 },
  ]) {
    expect(triangles(await geometry(values, { geometryQuality: "ultra" }))).toBeLessThan(36_000);
  }
});
