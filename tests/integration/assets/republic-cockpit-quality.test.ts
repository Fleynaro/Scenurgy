import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryGeometryQuality, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";

function signature(model: GalleryModel) {
  const sum = createHash("sha256");
  for (const batch of model.meshes) {
    sum.update(batch.positions);
    if (batch.normals) sum.update(batch.normals);
    sum.update(batch.indices);
    sum.update(JSON.stringify([batch.part, batch.surfaces]));
  }
  return sum.digest("hex");
}

// A changed face count may shift a range, but never its part, slot or stock.
const identity = (model: GalleryModel) =>
  model.meshes.map((m) => [
    m.part,
    m.material,
    m.stock,
    m.color,
    m.emission,
    m.surfaces?.map((r) => [r.slot, r.part, r.sourcePart]),
  ]);
const cost = (model: GalleryModel) => model.meshes.reduce((n, m) => n + m.indices.length / 3, 0);

const fixtures = [
  {
    id: "naboo-n1-starfighter",
    limit: 22400,
    hardware: { readout: 105, opening: 60, instruments: 0 },
  },
  {
    id: "delta-7",
    limit: 28500,
    hardware: {
      gear: true,
      vanes: 26,
      switches: 9,
      ribCount: 9,
      grilles: 15,
      canopy: 90,
      panelLights: 0,
    },
  },
  {
    id: "eta-2-jedi-starfighter",
    limit: 20000,
    hardware: {
      gear: false,
      seatRibs: 12,
      ribs: 12,
      lights: false,
      canopy: 56,
      upperFoils: 100,
      lowerFoils: 80,
    },
  },
] as const;

for (const { id, limit, hardware } of fixtures) {
  // Public discovery must preserve this option across the entire wrapper
  // chain, including inspection, room staging, circuits and damage.
  function fixture() {
    const card = cards.find((c) => c.id === id);
    const base = card?.presets[0]?.values,
      precise = card?.buildGeometry?.bind(card);
    if (!card || !base || !precise) throw Error("Missing " + id + " instrument build path");
    return {
      standard: (values: GalleryValues = {}) => card.build({ ...base, ...values }),
      build: (geometryQuality: GalleryGeometryQuality, values: GalleryValues = {}) =>
        precise({ ...base, ...values }, { geometryQuality }),
    };
  }

  it(
    id + " preserves pilot equipment, canopy and drive on every Near tier",
    async () => {
      const { standard, build } = fixture();
      const recipe = await standard();
      let previous = 0;
      for (const tier of ["eco", "standard", "high", "ultra"] as const) {
        const m = await build(tier);
        expect(identity(m)).toEqual(identity(recipe));
        expect(m.mechanisms).toEqual(recipe.mechanisms);
        expect(m.stage).toEqual(recipe.stage);
        expect(m.emissionControls).toEqual(recipe.emissionControls);
        expect(m.emissionControls?.some((c) => c.path?.[0] === "engines")).toBe(true);
        const ids = m.mechanisms?.controls.map((c) => c.id);
        expect(ids).toContain("canopy");
        if (id === "eta-2-jedi-starfighter")
          expect(ids).toEqual(expect.arrayContaining(["upper-radiators", "lower-radiators"]));
        expect(
          m.meshes.every(
            (b) => b.positions.every(Number.isFinite) && b.normals?.every(Number.isFinite),
          ),
        ).toBe(true);
        expect(cost(m)).toBeGreaterThan(previous);
        previous = cost(m);
        if (tier === "standard") expect(signature(m)).toBe(signature(recipe));
        if (tier === "ultra") {
          const damage = await build(tier, { destructible: true });
          expect(damage.fracture).toBeDefined();
          expect(signature(damage)).toBe(signature(m));
        }
      }
    },
    20000,
  );
  it(
    id + " skips fine work on a stripped tub and on both distance cuts",
    async () => {
      const { standard, build } = fixture();
      const empty: GalleryValues =
        id === "eta-2-jedi-starfighter" ? { upholstery: false } : { interior: false };
      for (const patch of [empty, { lod: "mid" }, { lod: "far" }]) {
        const baseline = signature(await standard(patch));
        expect(signature(await build("eco", patch))).toBe(baseline);
        expect(signature(await build("ultra", patch))).toBe(baseline);
      }
    },
    20000,
  );
  it(
    id + " keeps the airframe budget with extra fittings and no resident",
    async () => {
      const { build } = fixture();
      const value = { ...hardware, astromech: false };
      const m = await build("ultra", value);
      expect(cost(m)).toBeLessThanOrEqual(limit);
      expect(signature(await build("ultra", value))).toBe(signature(m));
    },
    15000,
  );
}
