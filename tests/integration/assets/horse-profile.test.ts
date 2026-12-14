import { animalsManifest, families } from "@scenurgy/animals-pack";
import gallery from "@scenurgy/animals-pack/gallery";
import { leaks, morph, palette, surface } from "./horse-surface";
import { expect, test } from "vitest";

function horseCard() {
  const card = gallery.find((c) => c.id === "horse");
  if (!card || !card.presets[0]) throw Error("No Gallery horse");
  return { card, values: card.presets[0].values };
}
for (const lod of ["near", "mid", "far"]) {
  test("horse skin remains joined from closed to fully open: " + lod, async () => {
    const { card, values } = horseCard();
    for (const parameters of [
      values,
      {
        ...values,
        height: 0.91,
        headSize: 1.17,
        bridge: 0.86,
        neckReach: 0.27,
        bridle: true,
        eyeSize: 1.35,
        mane: 0.89,
      },
    ]) {
      const model = await card.build({ ...parameters, lod });
      const upper = surface(model, "head"),
        lower = surface(model, "mandible");
      // Both cheeks must actually be stitched, not independent overlapping
      // solids that happen to pass an incidence check on their own.
      expect(upper.mesh === lower.mesh).toBe(true);
      const top = new Set(upper.indices),
        shared = [...new Set(lower.indices)].filter((i) => top.has(i));
      for (const side of [-1, 1])
        expect(
          shared.filter((i) => side * (lower.mesh.positions[3 * i] ?? 0) > 0).length,
        ).toBeGreaterThanOrEqual(8);
      for (const name of ["head", "mandible", "palate", "lip", "upperLip", "lowerLip", "tongue1"]) {
        expect(palette(model, name), name).toEqual(["head"]);
      }
      expect(palette(model, "barrel")).toEqual(["chest", "pelvis", "root"]);
      for (const jaw of [0, 0.43, 1]) expect(leaks(model, jaw), "opening " + String(jaw)).toBe(0);
      const open = morph(lower.mesh, 1, 0),
        rest = lower.mesh.positions;
      let movement = 0;
      for (const i of lower.indices)
        movement = Math.max(movement, (rest[3 * i + 1] ?? NaN) - (open[3 * i + 1] ?? NaN));
      // A movable chin, not a frozen model or a canine-width yawn.
      expect(movement).toBeGreaterThan(0.019 * Number(parameters.height));
      expect(movement).toBeLessThan(0.076 * Number(parameters.height));
      const tongue = surface(model, "tongue1");
      expect(morph(tongue.mesh, 0, 1)).toEqual(tongue.mesh.positions);
      const inside = morph(tongue.mesh, 1, 0),
        extended = morph(tongue.mesh, 1, 1);
      expect(
        tongue.indices.some(
          (i) => (extended[3 * i + 2] ?? NaN) - (inside[3 * i + 2] ?? NaN) > 0.03,
        ),
      ).toBe(true);
    }
  });
}

test("the current World registration retains the original bind topology", async () => {
  const { values } = horseCard();
  const card = families.map((f) => f.card(animalsManifest)).find((f) => f.id === "horse");
  if (!card) throw Error("No installed operation");
  const model = await card.build(values);
  expect(palette(model, "barrel")).toEqual(["root"]);
  expect(model.rig?.joints.map((j) => j.id)).not.toContain("chest");
  expect(model.meshes.reduce((sum, m) => sum + m.indices.length / 3, 0)).toBe(20132);
});
