import { describe, expect, it } from "vitest";
import {
  stagedGallery,
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import animals from "@scenurgy/animals-pack/gallery";
import characters from "@scenurgy/characters-deprecated-pack/gallery";
import cosmos from "@scenurgy/cosmos-pack/gallery";
import vehicles from "@scenurgy/vehicles-pack/gallery";
import { stageFor } from "../../../apps/client/gallery/rendering/quality";

/** @param cards - Real Gallery family. @param id - Required card.
 * @param overrides - Controls changed in the local editor.
 * @returns The same checked values a Models inspector sends to its worker. */
function preview(cards: readonly GalleryBuilder[], id: string, overrides: GalleryValues = {}) {
  const card = cards.find((c) => c.id === id);
  const example = card?.presets[0];
  if (!card || !example) throw Error("Missing example: " + id);
  return { card, values: checkedGalleryValues(card, { ...example.values, ...overrides }) };
}

describe("Gallery family defaults", () => {
  it("stages standalone bodies, not a second sky over an existing field or an explicit opt-out", async () => {
    for (const [id, sky, overrides] of [
      ["small-body", "stars", {}],
      ["star-sky", "none", {}],
      ["space-system", "none", { starfield: false, lod: "far" }],
      ["space-system", "none", { starfield: true, lod: "far" }],
    ] as const) {
      const { card, values } = preview(cosmos, id, overrides);
      const result = await card.build(values);
      expect(stageFor(result, card)).toEqual({ profile: "orbit", sky });
      if (id === "space-system")
        expect(result.meshes.some((m) => m.background)).toBe(overrides.starfield);
    }
  }, 15_000);
  it("accepts both day and deck across actual families without fabricating context meshes", async () => {
    for (const [cards, id, profile] of [
      [vehicles, "motorcycle", "deck"],
      [animals, "dog", "landscape"],
    ] as const) {
      const { card, values } = preview(cards, id);
      const model = await card.build(values);
      expect(model.stage?.profile).toBe(profile);
      expect(stageFor(model, card).profile).toBe(profile);
      expect(model.meshes.some((mesh) => mesh.background)).toBe(false);
      expect(model.meshes.length).toBeGreaterThan(0);
    }
  }, 15_000);
  it("carries the stage into a real outfit body without copying skeletons or equipment bindings", async () => {
    const { card, values } = preview(characters, "human");
    if (!card.equipmentBody) throw Error("Missing equipment body");
    const original = await card.equipmentBody(values);
    const source = {
      ...original,
      model: { rig: original.model.rig, meshes: original.model.meshes },
    };
    for (const create of [() => source, () => Promise.resolve(source)]) {
      const [dressed] = stagedGallery([{ ...card, equipmentBody: create }], { profile: "deck" });
      const result = await dressed?.equipmentBody?.(values);
      expect(result?.model.stage).toEqual({ profile: "deck" });
      expect(result?.model.meshes).toBe(original.model.meshes);
      expect(result?.model.rig).toBe(original.model.rig);
      expect(result?.anchors).toBe(original.anchors);
      expect(source.model).not.toHaveProperty("stage");
    }
  }, 15_000);
});
