import { treePortrait, growthPresets } from "@scenurgy/nature-pack/trees";
import { describe, expect, it } from "vitest";
import { Skyline } from "@scenurgy/generation-pack/urban";

/** Return the independently measured fraction across a real storey and
 * compare it with the shader's perspective-correct UV. V must not share
 * the U divisor: that would make each higher storey progressively shorter. */
describe("Measured facade courses", () => {
  for (const taper of [0.41, -0.56, 0])
    it("matches every floor and both triangle interiors at taper " + String(taper), () => {
      for (const yaw of [0, Math.PI * 0.37]) {
        const origin = { x: 914432, z: -227584 };
        const at = { x: origin.x + 58, y: 25, z: origin.z + 71 };
        const subject = new Skyline(origin);
        const stock = { width: 32, depth: 19.2, floors: 17, storeyHeight: 3, roof: "flat" };
        // Plain wall followed by a taper, then solid roof and tree stock:
        // activation partway through a page must not shift adjacent streams.
        subject.building("plain", at, yaw, stock);
        subject.building("tower", at, yaw, { ...stock, taper });
        const preset = growthPresets[0];
        if (!preset) throw Error("Missing stock tree");
        const tree = treePortrait(preset.values, false);
        subject.tree("park", at, yaw, tree);
        const m = subject.finish();
        if (!m?.surfaceMap) throw Error("No surface chart");
        const {
          positions,
          indices,
          courseWidth,
          surfaceMap: { uv },
        } = m;
        expect(positions.length / 3).toBe(40 + tree.positions.length / 3);
        expect(indices.length / 3).toBe(20 + tree.indices.length / 3);
        if (taper) {
          expect(courseWidth?.length).toBe(40 + tree.positions.length / 3);
          expect(courseWidth?.slice(0, 20).every((v) => v === 1)).toBe(true);
          expect(courseWidth?.slice(36).every((v) => v === 1)).toBe(true);
        } else expect(courseWidth).toBeUndefined();
        for (let side = 0; side < 4; side++) {
          const a = 20 + 4 * side,
            b = a + 1;
          const dx = Number(positions[3 * b]) - Number(positions[3 * a]);
          const dz = Number(positions[3 * b + 2]) - Number(positions[3 * a + 2]);
          const span = dx * dx + dz * dz;
          for (const [tri, p, q] of [
            [0, 0.1, 0.24],
            [0, 0.28, 0.52],
            [1, 0.25, 0.41],
            [1, 0.55, 0.13],
            [0, 0, 0.5],
            [1, 0.5, 0],
          ] as const) {
            const weights = [1 - p - q, p, q];
            let u = 0,
              v = 0,
              w = 0,
              x = 0,
              z = 0,
              y = 0;
            for (const [i, k] of weights.entries()) {
              const j = Number(indices[30 + side * 6 + 3 * tri + i]);
              const weight = courseWidth?.[j] ?? 1;
              u += k * Number(uv[2 * j]) * weight;
              v += k * Number(uv[2 * j + 1]);
              w += k * weight;
              x += k * Number(positions[3 * j]);
              y += k * Number(positions[3 * j + 1]);
              z += k * Number(positions[3 * j + 2]);
            }
            const h = (y - at.y) / stock.storeyHeight;
            const relative = ((x - 58) * dx + (z - 71) * dz) / span;
            const actual = 0.5 + relative / (1 - (taper * h) / stock.floors);
            expect(u / w).toBeCloseTo(actual * (side % 2 ? 6 : 10), 4);
            expect(v).toBeCloseTo(h, 5);
          }
        }
      }
    });
});
