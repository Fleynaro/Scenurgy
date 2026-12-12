import { test, expect } from "vitest";
import gallery from "@scenurgy/animals-pack/gallery";
import { animalMotions } from "@scenurgy/animations-pack/animals";
import { checkedValues } from "../../../apps/client/gallery/catalog";
test("materializes a skinned Shepherd with ordinary Gallery verification", async () => {
  const card = gallery.find((c) => c.id === "dog");
  if (!card) throw Error("Missing dog");
  for (const p of card.presets) checkedValues(card, p.values);
  const counts = [];
  for (const lod of ["near", "mid", "far"]) {
    const model = await card.build(checkedValues(card, { ...card.presets[0]?.values, lod }));
    const rig = model.rig;
    if (!rig) throw Error("Missing skin");
    const motion = animalMotions.find((m) => m.supportsRig(rig));
    if (!motion) throw Error("No compatible solver");
    expect(model.meshes.every((m) => m.skin)).toBe(true);
    counts.push(model.meshes.reduce((n, m) => n + m.indices.length / 3, 0));
    for (const p of motion.presets) {
      const a = motion.compile(rig, p.request);
      const b = a.sample(0.33);
      a.sample(0.9);
      expect(a.sample(0.33)).toEqual(b);
    }
  }
  expect(counts).toEqual([...counts].sort((a, b) => b - a));
  expect(new Set(counts).size).toBe(3);
});
