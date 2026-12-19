import { HangarWalk } from "../../apps/client/games/space/boarding-walk";
import { describe, expect, it } from "vitest";
import {
  crossGate,
  fromCarrier,
  gateExtents,
  toCarrier,
  type BoardingGate,
} from "../../apps/client/games/space/boarding";

const gate: BoardingGate = {
  threshold: [100, 4, -150],
  outward: [1, 0, 0],
  halfWidth: 40,
  halfHeight: 8,
  bevel: 4,
  touchdown: [50, -4, -150],
  walkMin: [10, -4, -175],
  walkMax: [80, 5, -125],
  open: true,
};

describe("swept SpaceSim hangar admission", () => {
  it("boards only on an inward traversal, from either side", () => {
    expect(crossGate(gate, [101, 4, -155], [99, 4, -153], [3, 2], 0.1)).toBe(0.5);
    expect(crossGate(gate, [99, 4, -155], [101, 4, -153], [3, 2], 0.1)).toBeUndefined();
    const mirror: BoardingGate = { ...gate, threshold: [-100, 4, -150], outward: [-1, 0, 0] };
    expect(crossGate(mirror, [-101, 4, -155], [-99, 4, -153], [3, 2], 0.1)).toBe(0.5);
  });
  it("rejects closed shutters, a grazing corner, an oversized fighter and a fast approach", () => {
    expect(
      crossGate({ ...gate, open: false }, [101, 4, -150], [99, 4, -150], [3, 2], 0.1),
    ).toBeUndefined();
    expect(crossGate(gate, [101, 9.5, -186], [99, 9.5, -186], [3, 2], 0.1)).toBeUndefined();
    expect(crossGate(gate, [101, 4, -150], [99, 4, -150], [3, 9], 0.1)).toBeUndefined();
    expect(crossGate(gate, [104, 4, -150], [96, 4, -150], [3, 2], 0.1)).toBeUndefined();
  });
  it("keeps crossing and visible landing in the same moving, rotated frame", () => {
    const root = {
      position: { x: 1000, y: -4, z: 481 },
      rotation: { x: 0, y: Math.SQRT1_2, z: 0, w: Math.SQRT1_2 },
    };
    const pivot = [0, 25, -5] as const;
    const world = fromCarrier(root, pivot, gate.touchdown);
    toCarrier(root, pivot, world).forEach((value, i) => {
      expect(value).toBeCloseTo(gate.touchdown[i] ?? NaN);
    });
    const fighter = { ...root, rotation: { x: 0, y: 1, z: 0, w: 0 } };
    const extents = gateExtents(root, fighter, [3, 2, 8]);
    expect(extents[0]).toBeCloseTo(3);
    expect(extents[1]).toBeCloseTo(2);
  });
});

it("walks on the finished deck without stepping through its reserved perimeter", () => {
  const small: BoardingGate = { ...gate, walkMin: [49, -4, -155], walkMax: [55, 6, -145] };
  const walk = new HangarWalk(small, 1, [1, 1, 2]);
  expect(walk.position[1]).toBe(-4);
  expect(walk.key("KeyW", true)).toBe(true);
  for (let i = 0; i < 120; i++) walk.tick(1 / 120, undefined);
  const x = walk.position[0];
  expect(x).toBeLessThan(50);
  expect(x).toBeGreaterThanOrEqual(49.32);
  walk.clear();
  walk.tick(1 / 120, undefined);
  expect(walk.position[0]).toBe(x);
});
