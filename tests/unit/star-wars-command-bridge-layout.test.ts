import { parseSymbol } from "@scenurgy/contracts";
import {
  alignBridgeWing,
  poseAt,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene/rail";
import { describe, expect, it } from "vitest";
import {
  planBridgeFittings,
  type BridgeLayoutEnvelope,
} from "@scenurgy/star-wars-pack/levels/invisible-hand/command-bridge/scene/layout";

const standard: BridgeLayoutEnvelope = {
  aft: -9,
  nose: 9,
  floor: 0,
  ceiling: 5.1,
  span: (z) => 20 - Math.max(0, Math.abs(z) - 2) * 1.5,
};
const bank = { width: 3.6, depth: 1.25 };
const command = { width: 1.8, depth: 1.8 };

describe("Invisible Hand bridge fitting layout", () => {
  it("mirrors selectable rows without consuming the incoming aisle", () => {
    const p = planBridgeFittings(standard, bank, command);
    expect(p.banks).toHaveLength(4);
    expect(p.banks[0]?.position[0]).toBe(-(p.banks[1]?.position[0] ?? 0));
    expect(p.banks[0]?.yaw).toBe(-(p.banks[1]?.yaw ?? 0));
    expect(p.monitors).toHaveLength(4);
    expect(p.monitors[0]?.position[1]).toBe(5.1);
    expect(p.command?.position[0]).toBe(0);
    expect(p.command?.position[2]).toBeGreaterThan(p.banks[3]?.position[2] ?? 0);
  });

  it("keeps independent control over seating, roof fittings, angle and density", () => {
    const p = planBridgeFittings(standard, bank, command, {
      rows: 3,
      commandStation: false,
      overhead: false,
      bankYaw: -0.31,
      setback: 0.02,
      aisleWidth: 1.8,
    });
    expect(p.banks).toHaveLength(6);
    expect(p.monitors).toEqual([]);
    expect(p.command).toBeUndefined();
    expect(p.banks[0]?.yaw).toBeCloseTo(0.31);
    expect(planBridgeFittings(standard, bank, command, { rows: 0 }).banks).toEqual([]);
  });

  it("rejects impossible front widths, overlap, nonfinite footprints and invalid controls", () => {
    expect(() => planBridgeFittings({ ...standard, span: () => 2.8 }, bank, command)).toThrow(
      /transverse/,
    );
    expect(() => planBridgeFittings(standard, { width: 2, depth: NaN }, command)).toThrow(/finite/);
    expect(() =>
      planBridgeFittings(standard, { width: 2, depth: 4 }, command, { rows: 5 }),
    ).toThrow(/intersects|room/);
    expect(() => planBridgeFittings(standard, bank, command, { rows: 1.5 })).toThrow(/Invalid/);
    expect(() => planBridgeFittings(standard, bank, command, { aisleWidth: -1 })).toThrow(
      /Invalid/,
    );
  });
});

it("fits an independently mitered console wing and rejects wrong mate normals", () => {
  const turn = -Math.PI / 5;
  const contract = parseSymbol("star-wars:bridgeFit.railJoint", "");
  const bank = { id: "b", position: [2, 0, -3] as const, yaw: 0.25 };
  const right = { contract, version: 1, pose: poseAt([2, 0.72, 0], Math.PI / 2 + turn / 2) };
  const left = { contract, version: 1, pose: poseAt([-0.7, 0.72, 0], -Math.PI / 2 - turn / 2) };
  const wing = alignBridgeWing(bank, right, left, "wing", bank.yaw + turn);
  expect(wing.position[1]).toBeCloseTo(0);
  expect(wing.position[2]).toBeGreaterThan(-3.5);
  expect(() => alignBridgeWing(bank, right, left, "wing", bank.yaw + turn * 0.5)).toThrow(/seat/);
  expect(() =>
    alignBridgeWing(bank, right, { ...left, version: 2 }, "wing", bank.yaw + turn),
  ).toThrow(/Incompatible/);
});
