import { expect, it } from "vitest";
import {
  shutters,
  shutterClearHalf,
} from "../../../asset-packs/star-wars/spacecraft/ships/invisible-hand/shutter-plan";

it("telescopes ten rigid leaves independently on each side, without gaps or changing physical width", () => {
  for (const setting of [0, 3, 25, 50, 75, 96, 100]) {
    const all = shutters(setting);
    for (const side of [-1, 1]) {
      const leaves = all.filter((s) => s.side === side);
      expect(leaves).toHaveLength(10);
      expect(new Set(leaves.map((s) => s.x)).size).toBe(5);
      const gap = shutterClearHalf(setting);
      for (const leaf of leaves) expect(leaf.b - leaf.a).toBeCloseTo(16.36, 8);
      for (let j = -319; j <= 319; j++) {
        const sample = j / 4 + 0.011;
        expect(leaves.some((s) => s.a <= -172 + sample && s.b >= -172 + sample)).toBe(
          Math.abs(sample) >= gap,
        );
      }
    }
  }
});
