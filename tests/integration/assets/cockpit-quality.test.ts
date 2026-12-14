import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import type { GalleryGeometryQuality, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import cards from "@scenurgy/star-wars-pack/gallery";

// Exercise the installed card, including the stock, stage, live circuit and
// fracture decorators. A direct builder call would not catch a lost option.
function fixture(id: string) {
  const card = cards.find((c) => c.id === id);
  const geometry = card?.buildGeometry?.bind(card);
  if (!card || !geometry) throw Error("Missing cockpit quality on " + id);
  const values = card.presets[0]?.values;
  if (!values) throw Error("Missing first preset");
  return {
    standard: (patch: GalleryValues = {}) => card.build({ ...values, ...patch }),
    build: (geometryQuality: GalleryGeometryQuality, patch: GalleryValues = {}) =>
      geometry({ ...values, ...patch }, { geometryQuality }),
  };
}

function digest(model: GalleryModel) {
  const sum = createHash("sha256");
  for (const mesh of model.meshes) {
    sum.update(mesh.positions);
    if (mesh.normals) sum.update(mesh.normals);
    sum.update(mesh.indices);
    sum.update(JSON.stringify([mesh.part, mesh.surfaces]));
  }
  return sum.digest("hex");
}

const triangles = (m: GalleryModel) => m.meshes.reduce((cost, b) => cost + b.indices.length / 3, 0);
const binding = (m: GalleryModel) =>
  m.meshes.map((draw) => [
    draw.part,
    draw.material,
    draw.stock,
    draw.emission,
    draw.color,
    draw.surfaces?.map(({ slot, part, sourcePart }) => [slot, part, sourcePart]),
  ]);

for (const id of ["x-wing", "y-wing"]) {
  it(
    id +
      " scales near instrumentation without changing pick identities, stocks, joints or the aircraft contract",
    async () => {
      const card = fixture(id);
      const baseline = await card.standard();
      let prior = 0;
      for (const tier of ["eco", "standard", "high", "ultra"] as const) {
        const model = await card.build(tier);
        expect(binding(model)).toEqual(binding(baseline));
        expect(model.stage).toEqual(baseline.stage);
        expect(model.stage?.profile).toBe("orbit");
        expect(model.mechanisms).toEqual(baseline.mechanisms);
        // Comparing against the default builder alone is not enough: a
        // wrapper could accidentally drop the same mechanism on both paths.
        if (id === "x-wing") {
          const manifest = model.mechanisms;
          const control = manifest?.controls.find((c) => c.id === "s-foils");
          if (!manifest || !control) throw Error("Missing airborne S-foils");
          const live = createMechanismState(manifest);
          live.setTarget(control, 0, 0);
          const moving = new Set(
            live
              .poses(control.durationTicks)
              .filter((pose) => Math.abs(pose.rotation[2]) > 0.01)
              .map((pose) => pose.part),
          );
          for (const flank of ["port", "starboard"])
            for (const bank of ["upper", "lower"]) {
              const panel = flank + "." + bank;
              expect(moving.has(panel)).toBe(true);
              expect(moving.has(panel + ".pod.light")).toBe(true);
            }
          expect(moving.has("canopy")).toBe(false);
        }
        expect(model.emissionControls).toEqual(baseline.emissionControls);
        expect(model.emissionControls?.length).toBeGreaterThan(0);
        expect(
          model.meshes.every(
            (m) => m.positions.every(Number.isFinite) && m.normals?.every(Number.isFinite),
          ),
        ).toBe(true);
        expect(triangles(model)).toBeGreaterThan(prior);
        prior = triangles(model);
        if (tier === "standard") expect(digest(model)).toBe(digest(baseline));
        if (tier === "ultra") {
          const enabled = await card.build(tier, { destructible: true });
          expect(enabled.fracture).toBeDefined();
          expect(digest(enabled)).toBe(digest(model));
        }
      }
    },
    20000,
  );

  it(
    id + " keeps the camera-distance cuts and the bare shell byte-identical",
    async () => {
      const card = fixture(id);
      for (const patch of [{ lod: "mid" }, { lod: "far" }, { interior: false }]) {
        const result = digest(await card.standard(patch));
        expect(digest(await card.build("ultra", patch))).toBe(result);
        expect(digest(await card.build("eco", patch))).toBe(result);
      }
    },
    20000,
  );

  it(
    id + " fits the existing admission ceiling with maximum hardware and no optional resident",
    async () => {
      const { build } = fixture(id);
      const hardware =
        id === "y-wing"
          ? {
              switches: 9,
              ribCount: 24,
              rails: 5,
              conduitCount: 7,
              hatches: 8,
              slide: 0.19,
              panelLights: 0,
            }
          : { engineRibs: 9, bands: 8, seatSlide: 0.1, instruments: 0 };
      const values = { gear: true, astromech: false, canopy: 71, ...hardware };
      const first = await build("ultra", values);
      expect(first.stage?.profile).toBe("deck");
      if (id === "x-wing")
        expect(first.mechanisms?.controls.some((c) => c.id === "s-foils")).toBe(false);
      expect(triangles(first)).toBeLessThanOrEqual(id === "y-wing" ? 28500 : 24000);
      expect(digest(await build("ultra", values))).toBe(digest(first));
    },
    15000,
  );
}
