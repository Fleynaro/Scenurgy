import { describe, expect, it } from "vitest";
import { type GalleryBuilder, checkedGalleryValues } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/star-wars-pack/gallery";
import { measure } from "../../../apps/client/gallery/catalog";
import { admittedStage } from "../../../apps/client/gallery/rendering/quality";

/** @param id - Registered card key, not a renderer-side string switch.
 * @param edit - Sparse changes in the actual Forms schema, applied to the first preset.
 * @returns The worker-equivalent standalone projection, not a fake test mesh. */
async function project(id: string, edit: Record<string, string | number | boolean> = {}) {
  const card: GalleryBuilder | undefined = cards.find((row) => row.id === id);
  const preset = card?.presets[0];
  if (!card || !preset) throw Error("Missing inspection card: " + id);
  const model = await card.build(checkedGalleryValues(card, { ...preset.values, ...edit }));
  expect(admittedStage(structuredClone(model.stage))).toEqual(model.stage);
  // An illustration of a sky or deck is not a construction-owned surface,
  // and must not turn up as a selectable background or a second model.
  expect(model.meshes.some((mesh) => mesh.background)).toBe(false);
  expect(measure(model).triangles).toBeGreaterThan(0);
  return model;
}
describe("Star Wars standalone inspection contexts", () => {
  it.each([
    ["eta-2-jedi-starfighter", "gear"],
    ["naboo-royal-starship", "landingGear"],
  ] as const)(
    "tracks the actual %s landing support across LOD without relying on a preset name",
    async (id, field) => {
      for (const lod of ["near", "far"]) {
        const parked = await project(id, { lod, [field]: true });
        const flying = await project(id, { lod, [field]: false });
        expect(parked.stage?.profile).toBe("deck");
        expect(flying.stage?.profile).toBe("orbit");
        expect(measure(parked).triangles).toBeGreaterThan(measure(flying).triangles);
      }
    },
  );
  it("shares one flight profile across unrelated scales and keeps permanent stands on deck", async () => {
    const ship = await project("laat-gunship", { wingspan: 93, seed: 8907, doorOpening: 37 });
    const station = await project("death-star", {
      diameter: 132743,
      incompleteness: 37,
      lod: "mid",
    });
    const supported = await project("vulture-droid", { standHeight: 1.17, lod: 2 });
    const fitting = await project("theed-urn", { lod: "far" });
    expect(ship.stage?.profile).toBe("orbit");
    expect(station.stage?.profile).toBe("orbit");
    expect(supported.stage?.profile).toBe("deck");
    expect(fitting.stage?.profile).toBe("deck");
  });
});
