import { describe, expect, it } from "vitest";
import { planSection, type Section, type Member } from "@scenurgy/russia-pack/interiors";
import { Draft } from "@scenurgy/buildings-pack/houses/draft";

const compact: Section = {
  width: 7.54,
  depth: 8.42,
  core: 2.5,
  rise: 3.3,
  floors: 3,
  use: () => "flat",
  sample: () => 0.5,
};

/** @param stock - Measured boxes. @param x - Lateral position.
 * @param y - Sole. @param z - Depth. @returns Any positive overlap with a walking body. */
function blocked(stock: readonly Member[], x: number, y: number, z: number) {
  return stock.some(
    ({ center: [a, b, c], size: [w, h, t] }) =>
      Math.abs(a - x) < w / 2 + 0.31 &&
      Math.abs(c - z) < t / 2 + 0.09 &&
      b + h / 2 > y + 0.001 &&
      b - h / 2 < y + 1.85,
  );
}

describe("regional circulation sections", () => {
  it("fits two flights per interval, clear mouths and continuous floor area across varied spans", () => {
    for (let i = 0; i < 100; i++) {
      const d = new Draft(0, i);
      const p = {
        ...compact,
        core: 2.5 + d.random("core"),
        width: 8.4 + 22 * d.random("width"),
        rise: 2.65 + 0.65 * d.random("rise"),
        depth: 8.42 + 8 * d.random("depth"),
        sample: (s: string) => d.random(s),
      };
      const parts = planSection(p);
      expect(new Set(parts.map((q) => q.id)).size).toBe(parts.length);
      expect(parts.every((q) => q.size.every((n) => n > 0))).toBe(true);
      for (let f = 0; f < p.floors; f++) {
        const prefix = "f" + String(f + 1) + ".";
        const level = parts.filter((q) => q.id.startsWith(prefix)),
          base = f * p.rise;
        for (const x of [0, p.core / 2, -p.core / 2])
          expect(blocked(parts, x, base, 0.93)).toBe(false);
        const treads = level.filter((q) => q.type === "StairTread");
        if (f === p.floors - 1) {
          expect(treads).toHaveLength(0);
          continue;
        }
        let y = base;
        for (const {
          center: [x, b, z],
          size: [, h],
        } of treads) {
          expect(b - h / 2).toBeCloseTo(y);
          y = b + h / 2;
          expect(h).toBeLessThanOrEqual(0.181);
          expect(blocked(parts, x, y, z)).toBe(false);
        }
        expect(y).toBeCloseTo(base + p.rise);
        const turn = level.find((q) => q.type === "StairLanding");
        if (!turn) throw Error("No landing");
        expect(blocked(parts, 0, base + p.rise / 2, turn.center[2])).toBe(false);
        const deck = parts.filter(
          (q) => q.type === "FloorSlab" && Math.abs(q.center[1] + q.size[1] / 2 - y) < 1e-6,
        );
        const area = deck.reduce((a, q) => a + q.size[0] * q.size[2], 0);
        expect(area + p.core * (turn.size[2] + 0.06 + (treads.length * 0.29) / 2)).toBeCloseTo(
          p.width * p.depth,
        );
      }
    }
  });
  it("keeps a converted shop open and changes room doors independently of stairs", () => {
    const p: Section = {
      ...compact,
      width: 18,
      depth: 13,
      use: (f, s) => (f === 0 && s === 1 ? "shop" : "office"),
    };
    const stock = planSection(p);
    expect(stock).toEqual(planSection(p));
    expect(stock.some((q) => q.id.includes("shop.room"))).toBe(false);
    expect(stock.some((q) => q.id.includes("office.room"))).toBe(true);
    const changed = planSection({ ...p, sample: () => 0.2 });
    expect(stock).not.toEqual(changed);
    expect(stock.filter((q) => q.type === "StairTread")).toEqual(
      changed.filter((q) => q.type === "StairTread"),
    );
  });
  it("rejects undersized, non-finite or unbounded sections", () => {
    for (const patch of [
      { depth: 5 },
      { floors: 1.2 },
      { core: 2 },
      { width: NaN },
      { floors: 101 },
      { rise: 2.1 },
    ])
      expect(() => planSection({ ...compact, ...patch })).toThrow(RangeError);
  });
});
