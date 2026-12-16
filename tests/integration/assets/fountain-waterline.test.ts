import { expect, it } from "vitest";
import type { GalleryModel } from "@scenurgy/asset-sdk";
import cards from "@scenurgy/public-space-pack/gallery";

// Measure the actual cap vertices in each material batch. Testing declared
// fill alone cannot detect a coincident transparent fan below the surface.
function limits(model: GalleryModel, id: string) {
  let low = Infinity, high = -Infinity;
  for (const m of model.meshes) {
    for (const range of m.surfaces ?? [{ part: m.part, firstIndex: 0, indexCount: m.indices.length }]) {
      if (range.part !== id) continue;
      const end = range.firstIndex + range.indexCount;
      for (let n = range.firstIndex; n < end; n++) {
        const index = m.indices[n];
        if (index === undefined) throw Error("Missing pool face");
        const y = m.positions[3 * index + 1];
        if (y === undefined) throw Error("Missing pool vertex");
        low = Math.min(low, y);
        high = Math.max(high, y);
      }
    }
  }
  return Number.isFinite(low) ? { low, high } : undefined;
}

it.each(["near", "mid", "far"])("seats the transparent lower caps but preserves water levels at %s", async (lod) => {
  const card = cards.find((i) => i.id === "fountain");
  if (!card) throw Error("Missing fountain");
  const height = 0.28, lip = 0.025, rise = 0.45, pitch = rise / 4;
  for (const fill of [0, 0.01, 1]) {
    const model = await card.build({ ...card.presets[0]?.values, lod, height, lip, rise, fill, tiers: 3 });
    const floors = [
      { part: "basin", stone: "foundation", base: height * 0.23, volume: height * 0.77 },
      ...[0, 1, 2].map((i) => ({
        part: "dish" + String(i), stone: "tray", base: height + lip + pitch * (i + 1), volume: pitch * 0.1,
      })),
    ];
    for (const { part, stone, base, volume } of floors) {
      const bed = limits(model, part + "." + stone);
      if (!bed) throw Error("Missing " + part + " support");
      expect(bed.high).toBeCloseTo(base, 6);
      const fluid = limits(model, part + ".water");
      if (!fill) {
        expect(fluid).toBeUndefined();
        continue;
      }
      if (!fluid) throw Error("Missing " + part + " volume");
      expect(fluid.low).toBeGreaterThan(bed.low);
      expect(bed.high - fluid.low).toBeCloseTo(0.003, 6);
      expect(fluid.high).toBeCloseTo(base + fill * volume, 6);
    }
  }
});
