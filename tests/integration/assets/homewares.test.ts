import { expect, test } from "vitest";
import { parseSymbol } from "@scenurgy/contracts";
import {
  checkedGalleryValues,
  validateBuiltAsset,
  validatePreparedAsset,
  type GalleryBuilder,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import home, { buildHomeware, prepareHomeware } from "@scenurgy/indoor-props-pack/home";
import { measure } from "../../../apps/client/gallery/catalog";

// Synthetic recipe pin: the admission checks below exercise the public SDK,
// not World persistence or package signing, both of which are host concerns.
const pin = "a".repeat(64);
function inspect(id: string, values: GalleryValues) {
  const recipe = validatePreparedAsset({
    provider: parseSymbol("homeware:" + id, "/test"),
    packageDigest: pin,
    catalog: pin,
    digest: pin,
    recipeVersion: 1,
    dependencyFingerprint: pin,
    construction: prepareHomeware(id, values),
  });
  let previous = Infinity;
  for (const level of [0, 1, 2] as const) {
    const { geometry, model } = buildHomeware(id, values, level);
    const report = validateBuiltAsset(
      recipe,
      { schemaVersion: 1, recipe: pin, level, geometry },
      { maxBytes: 2 * 1024 * 1024, maxTriangles: 24000 },
    );
    expect(report.triangles, id).toBeGreaterThan(0);
    expect(report.triangles, id).toBeLessThan(previous);
    expect(report.triangles).toEqual(measure(model).triangles);
    expect(report.bytes).toEqual(recipe.construction.lods[level]?.maxBytes);
    expect(report.bounds).toBeDefined();
    expect(geometry.length).toBeLessThanOrEqual(12);
    previous = report.triangles;
  }
}
function defaults(card: GalleryBuilder) {
  const values = card.presets[0]?.values;
  if (!values) throw Error(card.id + " has no preset");
  return values;
}
for (const card of home) {
  test(card.id + ": real settings, semantic surfaces and decreasing measured LOD", () => {
    expect(card.fields.length).toBeGreaterThanOrEqual(14);
    expect(card.presets.length).toBeGreaterThanOrEqual(3);
    expect(card.fields.every((f) => f.key !== "style")).toBe(true);
    for (const preset of card.presets) inspect(card.id, checkedGalleryValues(card, preset.values));
    // A held-out combination changes several dimensions simultaneously. Generated
    // independently of the author's examples, including a non-default depth.
    const mixed = Object.fromEntries(
      card.fields.map((f, i) => {
        if (f.kind !== "range") throw Error("Expected numeric part controls");
        const t = 0.52 + 0.44 * Math.cos((i + 7) * 493);
        return [f.key, f.min + Math.round((t * (f.max - f.min)) / f.step) * f.step];
      }),
    );
    inspect(card.id, mixed);
    const a = buildHomeware(card.id, mixed, 2);
    const b = buildHomeware(card.id, mixed, 2);
    expect(a.geometry).toEqual(b.geometry);
    expect(() => buildHomeware(card.id, { ...defaults(card), style: "imperial" }, 0)).toThrow();
    expect(() => buildHomeware(card.id, { ...defaults(card), scale: NaN }, 1)).toThrow();
  });
}
test("the power train is optional, not implied by colour, carry loop or a preset name", () => {
  const card = home.find((c) => c.id === "kettle");
  if (!card) throw Error("Missing kettle");
  const values = {
    ...defaults(card),
    dock: 0,
    lightRings: 3,
    switches: 4,
    bailGauge: 5,
    sideLoop: 51,
  };
  const unpowered = prepareHomeware(card.id, values);
  const electric = prepareHomeware(card.id, { ...values, dock: 29 });
  expect(unpowered.parts.some((p) => p.id.startsWith("electric."))).toBe(false);
  expect(electric.parts.map((p) => p.id)).toEqual(
    expect.arrayContaining([
      "electric.heater",
      "electric.contact",
      "electric.base",
      "electric.switch.3",
      "electric.light.2",
      "rear-handle",
      "bail",
    ]),
  );
  expect(electric.slots.find((slot) => slot.id === "gauge")?.optical.kind).toBe("transmissive");
  expect(electric.bounds.max[1]).toBeGreaterThan(unpowered.bounds.max[1]);
  expect(() => prepareHomeware("missing-homeware", values)).toThrow();
});
