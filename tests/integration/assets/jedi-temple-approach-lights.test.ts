import { expect, it } from "vitest";
import {
  galleryLensOwners,
  prepareGalleryLightRig,
  validateGalleryLightControls,
} from "@scenurgy/asset-sdk";
import {
  buildTempleFlightAperture,
  templeHangarCards,
} from "@scenurgy/star-wars-pack/levels/jedi-temple/hangar";

it.each([0, 1, 2] as const)(
  "powers the two measured landing approach circuits separately at LOD %i",
  async (lod) => {
    const card = templeHangarCards.find((x) => x.id === "jedi-temple-flight-aperture");
    if (!card) throw Error("Missing approach gate Gallery card");
    for (const preset of card.presets) {
      for (const gain of [0, 0.25, 1.15]) {
        const raw = { ...preset.values, lod, gain };
        const result = await card.build(raw);
        const [left, right] = result.lightControls ?? [];
        if (!left || !right) throw Error("Missing real light control");
        expect(left.lens).toBe("left.locator.light");
        expect(right.lens).toBe("right.locator.light");
        for (const fixture of [left, right]) {
          expect(fixture.ratedEmission).toBe(gain || 0.45);
          expect(fixture.initial).toBe(gain ? 1 : 0);
        }
        const native = await buildTempleFlightAperture(lod, raw);
        expect(result.meshes).toEqual(native.meshes);
        const exactLensOwners = result.meshes
          .filter((mesh) => mesh.material.endsWith("finish.light"))
          .flatMap((mesh) => mesh.surfaces?.map(({ part }) => part) ?? []);
        const union = [...galleryLensOwners(left), ...galleryLensOwners(right)];
        expect([...union].sort()).toEqual([...exactLensOwners].sort());
        const prepared = prepareGalleryLightRig(result);
        validateGalleryLightControls(prepared, new Set(exactLensOwners));
        const lights = prepared.stage?.lights ?? [];
        const leftPoint = lights.find((light) => light.id === left.light);
        const rightPoint = lights.find((light) => light.id === right.light);
        if (!leftPoint || !rightPoint) throw Error("No renderer lighting for rated bank");
        expect(leftPoint.at[0]).toBeLessThan(0);
        expect(rightPoint.at[0]).toBe(-leftPoint.at[0]);
        expect(leftPoint.at[2]).toBeCloseTo(-0.88);
        expect(leftPoint.intensity).toBe((gain || 0.45) * 2);
        expect(rightPoint.intensity).toBe((gain || 0.45) * 2);
      }
    }
  },
);

it("does not offer a fake light when the lamp finish is black", async () => {
  const card = templeHangarCards.find((x) => x.id === "jedi-temple-flight-aperture");
  if (!card) throw Error("Missing approach gate Gallery card");
  const model = await card.build({ ...card.presets[0]?.values, lamp: 0 });
  expect(model.lightControls).toBeUndefined();
});
