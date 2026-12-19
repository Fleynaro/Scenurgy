import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-deprecated-pack/gallery";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";

it("builds all species gallery presets with independent skin, clothing and animation streams", async () => {
  const card = gallery.find((x) => x.id === "species");
  if (!card) throw Error("Missing species card");
  expect(card.presets.length).toBeGreaterThanOrEqual(36);
  for (const preset of card.presets) {
    let previous = Infinity;
    for (const lod of ["near", "mid", "far"]) {
      const model = await card.build(checkedValues(card, { ...preset.values, lod }));
      const cost = measure(model);
      expect(cost.triangles, preset.name).toBeLessThan(previous);
      previous = cost.triangles;
      expect(model.rig?.channels).toHaveLength(52);
      expect(model.meshes.every((m) => m.skin && m.roughness !== undefined)).toBe(true);
    }
  }
}, 90000);
