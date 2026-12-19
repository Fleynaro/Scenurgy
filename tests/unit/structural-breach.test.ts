import { releaseSpan } from "../../packages/asset-runtime/damage/span";
import { describe, it, expect } from "vitest";
import { breachStock, stockDistance, subtractStock, type StockBox } from "@scenurgy/asset-runtime";

const wall = {
  x: 12,
  z: -4,
  yMin: 0,
  yMax: 2.8,
  halfWidth: 5,
  halfLength: 0.1,
  yaw: 0,
  role: "Partition",
  stock: "plaster",
};
const hit = { point: [12, 1.52, -4.1] as const, radius: 1.9 };
const volume = (b: StockBox) => 4 * b.halfWidth * b.halfLength * (b.yMax - b.yMin);
describe("closed structural cuts", () => {
  it("conserves volume and leaves the same opening after rotation and repetition", () => {
    for (let i = 0; i < 100; i++) {
      const yaw = i * 0.174,
        source = { ...wall, yaw, halfLength: 1 };
      const p = [12 + Math.cos(yaw), 1.2, -4 - Math.sin(yaw)] as const;
      const rest = subtractStock(source, p, [0.84, 0.91, 0.4]);
      expect(rest).toHaveLength(6);
      expect(rest.reduce((v, b) => v + volume(b), 0)).toBeCloseTo(
        volume(source) - 8 * 0.84 * 0.91 * 0.4,
        8,
      );
      expect(rest.every((b) => stockDistance(b, p) >= 0.3999)).toBe(true);
      const twice = rest.flatMap((b) => subtractStock(b, p, [0.84, 0.91, 0.4]));
      expect(twice.reduce((v, b) => v + volume(b), 0)).toBeCloseTo(
        volume(source) - 8 * 0.84 * 0.91 * 0.4,
        8,
      );
    }
  });
  it("opens a full walking profile while retaining both jambs and a remote pane", () => {
    const rest = breachStock(wall, hit);
    expect(rest.length).toBeLessThanOrEqual(16);
    for (const y of [0.01, 0.8, 1.85])
      for (const x of [11.69, 12, 12.31])
        expect(rest.every((b) => stockDistance(b, [x, y, -4]) > 0.01)).toBe(true);
    for (const x of [8, 16])
      expect(rest.some((b) => stockDistance(b, [x, 1.3, -4]) === 0)).toBe(true);
    const pane = { ...wall, stock: "glass", role: "WindowPane" };
    expect(breachStock(pane, hit)).toEqual([]);
    expect(breachStock({ ...pane, z: 5 }, hit)).toHaveLength(1);
    const base = { ...wall, role: "Foundation" };
    expect(breachStock(base, hit)[0]).toBe(base);
  });
  it("keeps grazes local and rejects malformed or unlimited impulses", () => {
    expect(breachStock(wall, { ...hit, point: [12, 1, 5] })[0]).toBe(wall);
    for (const radius of [NaN, Infinity, -1, 0, 9])
      expect(() => breachStock(wall, { ...hit, radius })).toThrow();
    expect(() => subtractStock(wall, hit.point, [1, 0, 1])).toThrow();
  });
});

it("partitions falling and retained volume in the same rotated frame and spares the footing", () => {
  for (let i = 0; i < 50; i++) {
    const yaw = 0.139 * i;
    const plate = { ...wall, role: "FloorSlab", halfLength: 3, yaw, yMin: 3, yMax: 3.18 };
    const span = {
      ...plate,
      yMin: 1,
      yMax: 12,
      halfWidth: 1.75,
      halfLength: 2.2,
      deck: 3,
      yaw: yaw + ((i % 2) * Math.PI) / 2,
    };
    const lost: StockBox[] = [];
    const rest = releaseSpan(plate, span, (b) => {
      lost.push(b);
    });
    expect(lost).toHaveLength(1);
    expect([...rest, ...lost].reduce((a, b) => a + volume(b), 0)).toBeCloseTo(volume(plate), 7);
    expect(rest.every((b) => stockDistance(b, [12, 3.05, -4]) > 1.7)).toBe(true);
    const anchor = { ...plate, role: "Footing" };
    expect(
      releaseSpan(anchor, span, () => {
        throw Error("Lost footing");
      })[0],
    ).toBe(anchor);
  }
});
