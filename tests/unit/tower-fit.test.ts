import { it, expect } from "vitest";
import { towerPlan, decodeSkyscrapers } from "@scenurgy/russia-pack";
import gallery from "@scenurgy/russia-pack/gallery";

const card = gallery.find(c => c.id === "skyscrapers");
if (!card) throw Error("Missing tower family");
it.each(card.presets)(
  "keeps all inhabited plates inside every curtain ring in $name",
  ({ values }) => {
    const pins = Object.fromEntries(
      Object.entries(values).filter(([k]) => !["seed", "lod", "destructible"].includes(k)),
    );
    const p = decodeSkyscrapers(pins);
    const layout = towerPlan(p);
    expect(layout.shafts).toHaveLength(p.towers);
    expect(towerPlan(p).shafts.map((t) => t.x)).toEqual(layout.shafts.map((t) => t.x));
    for (const { x, z, stages, well } of layout.shafts) {
      let y = layout.base.height,
        smallest = Infinity;
      for (const { b, bottom, top, left, right, depth, rise, floors } of stages) {
        expect(bottom).toBeCloseTo(y, 7);
        expect(Math.min(left, right)).toBeGreaterThan(3.44);
        expect(depth * 2 - well.length).toBeGreaterThan(3.31);
        expect(rise / (2 * well.steps)).toBeLessThanOrEqual(0.190001);
        y = bottom + rise * floors;
        expect(y).toBeCloseTo(top, 7);
        // Independently project all corners on a finer set of supporting lines.
        for (let f = b.first; f <= b.end; f++)
          for (let side = 0; side < 4; side++) {
            const { point } = b.plate(f);
            for (let j = 0; j <= 8; j++) {
              const a = point(side, j === 0 ? 0 : 1 + (j - 1) / 8, 0, false),
                c = point(side, 1 + j / 8, 0, false);
              const u = c[0] - a[0],
                v = c[2] - a[2];
              for (const X of [x - left, x + right])
                for (const Z of [z - depth, z + depth])
                  smallest = Math.min(
                    smallest,
                    ((X - a[0]) * v - (Z - a[2]) * u) / Math.hypot(u, v),
                  );
            }
          }
      }
      expect(smallest).toBeGreaterThan(0.25);
    }
  },
);
it("admits tall mezzanines, rejects a pinched core and respects cancellation", () => {
  const p = decodeSkyscrapers({
    height: 186,
    floors: 8,
    twist: 26,
    tiers: 3,
    shift: 0.11,
    waist: -0.12,
  });
  expect(towerPlan(p).shafts[0]?.stages.reduce((n, t) => n + t.floors, 0)).toBeGreaterThan(8);
  expect(() =>
    towerPlan(decodeSkyscrapers({ width: 18, depth: 18, tiers: 4, taper: 0.58, setback: 0.5 })),
  ).toThrow(/stair|circulation/);
  expect(() => towerPlan(p, AbortSignal.abort())).toThrow();
});
