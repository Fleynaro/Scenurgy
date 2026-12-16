import { expect, it } from "vitest";
import { mc75Gallery } from "../../asset-packs/star-wars/spacecraft/ships/mc75";

it("preserves the exact visible opening when disabling only its glow", async () => {
  const cards = [mc75Gallery];
  expect(cards.map((x) => x.id)).toEqual(["mc75"]);
  for (const card of cards) {
    const stock = card.presets[0]!.values;
    for (const lod of ["near", "mid", "far"]) {
      const on = await card.build({ ...stock, lod });
      const off = await card.build({ ...stock, lod, field: false });
      const draw = on.meshes.find((x) => x.part === "bay-field");
      expect(draw?.opacity).toBeLessThan(1);
      expect(on.meshes.filter((x) => x.part !== "bay-field" && x.part !== "bay-rim")).toEqual(
        off.meshes,
      );
      expect(off.meshes.some((x) => x.part === "bay")).toBe(true);
      expect(on.facts).toEqual(off.facts);
    }
  }
});
