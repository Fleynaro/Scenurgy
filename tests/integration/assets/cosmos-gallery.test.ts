import { describe, expect, it } from "vitest";
import { checkedValues, measure } from "../../../apps/client/gallery/catalog";
import cosmos from "@scenurgy/cosmos-pack/gallery";

describe("installed cosmos workbench", () => {
  const wanted = ["planet", "small-body", "star", "galaxy", "star-sky", "space-system"];
  const installed = new Map(cosmos.map((entry) => [entry.id, entry]));

  it("registers each family once", () => {
    expect(installed.size).toBe(cosmos.length);
    for (const id of wanted) expect(installed.has(id)).toBe(true);
  });

  // A system materializes multiple independent bodies and a sky. Test it
  // separately so a slow full-resolution build cannot hide another family.
  for (const id of wanted) {
    it(
      "generates a dark no-terrain preview from admitted controls for " + id,
      async () => {
        const card = installed.get(id);
        const input = card?.presets[0]?.values;
        if (!card || !input) throw Error("Missing default for " + id);
        const model = await card.build(checkedValues(card, input));
        expect(model.presentation).toBe("space");
        expect(measure(model).triangles).toBeGreaterThan(0);
        expect(
          model.meshes.some((mesh) =>
            /(?:^|[/:])(?:ground|terrain-floor|grid)(?:$|[/:])/u.test(mesh.part),
          ),
        ).toBe(false);
        if (id === "star-sky") expect(model.meshes.every((mesh) => mesh.background)).toBe(true);
        if (id === "space-system") {
          expect(card.presets[0]?.name).toBe("Solar System");
          expect(model.meshes.some((mesh) => mesh.background)).toBe(true);
          expect(model.meshes.some((mesh) => !mesh.background)).toBe(true);
        }
      },
      id === "space-system" ? 30_000 : 10_000,
    );
  }
});
