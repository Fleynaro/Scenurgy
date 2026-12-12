import { expect, it } from "vitest";
import gallery from "@scenurgy/characters-pack/gallery";
import type { GalleryModel } from "@scenurgy/asset-sdk";

/** @param model - SDK-validated gallery output. @returns A set of visible
 * occurrences. A grouped draw retains exact triangle ranges for each one. */
function visible(model: GalleryModel) {
  return new Set(model.meshes.flatMap((m) => m.surfaces?.map((s) => s.part) ?? [m.part]));
}

/** @param model - Generated representation. @param part - Requested owner.
 * @returns Referenced positions in metres, excluding nearby ranges that
 * happen to use the same colour. Empty coverage is a test failure. */
function positions(model: GalleryModel, part: string) {
  const points: [number, number, number][] = [];
  for (const m of model.meshes) {
    const ranges = m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }];
    for (const r of ranges) {
      if (r.part !== part) continue;
      for (let i = r.firstIndex; i < r.firstIndex + r.indexCount; i++) {
        const k = 3 * (m.indices[i] ?? NaN);
        points.push([m.positions[k] ?? NaN, m.positions[k + 1] ?? NaN, m.positions[k + 2] ?? NaN]);
      }
    }
  }
  expect(points.length, part).toBeGreaterThan(0);
  return points;
}

it("keeps each shoe on its support through last, shaft and detail changes", async () => {
  const card = gallery[0];
  if (!card) throw Error("Missing human gallery entry");
  const shape = { height: 1.53, footSize: 1, legLength: 0, top: "tee", bottom: "shorts" };
  for (const lod of ["near", "mid", "far"]) {
    const trainer = await card.build({ ...shape, shoes: "highTops", lod });
    const dress = await card.build({ ...shape, shoes: "oxfords", lod });
    expect(trainer.rig?.joints).toEqual(dress.rig?.joints);
    const ids = visible(dress);
    for (const side of ["leftFoot", "rightFoot"]) {
      expect(ids.has(side + ".shoe.welt")).toBe(true);
      expect(ids.has(side + ".shoe.cap")).toBe(lod !== "far");
      expect(ids.has(side + ".shoe.counter")).toBe(lod !== "far");
      expect(visible(trainer).has(side + ".shoe.collar")).toBe(true);
      for (const model of [trainer, dress]) {
        const ankle = model.rig?.joints.find((j) => j.id === side)?.at;
        if (!ankle) throw Error("Missing foot joint");
        const sole = positions(model, side + ".sole");
        expect(sole.every(([, y]) => y >= 0)).toBe(true);
        expect(sole.some(([x, y, z]) => Math.hypot(x - ankle[0], y, z - ankle[2]) < 1e-6)).toBe(
          true,
        );
      }
      // Measure the profile independently of material and recipe IDs.
      const front = (model: GalleryModel) =>
        Math.max(...positions(model, side + ".sole").map((p) => p[2]));
      expect(front(dress) - front(trainer)).toBeGreaterThan(0.01);
    }
  }
}, 20000);
