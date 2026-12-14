import { describe, expect, it } from "vitest";
import { createMechanismState } from "@scenurgy/asset-runtime/mechanisms";
import { applyPose } from "@scenurgy/asset-sdk";
import {
  compileRigidStroke,
  type MechanismOutput,
  type MechanismVector,
} from "@scenurgy/asset-sdk/mechanisms";

const half = {
  part: "leaf",
  kind: "hinge",
  axis: [0, 0, 3],
  pivot: [2, 1, 0],
  radians: Math.PI,
} as const;
const rail = { part: "leaf", kind: "translate", delta: [2, 0, 0] } as const;

describe("analytic rigid mechanism travel", () => {
  it("unwinds the bind angle and catches signed arc peaks between both stops", () => {
    for (const sign of [-1, 1]) {
      const sweep = compileRigidStroke([{ ...half, radians: sign * Math.PI }], 0.5);
      const extent = sweep?.([2, 1 + sign * 2, 5]);
      expect(extent?.min[0]).toBeCloseTo(0, 12);
      expect(extent?.max[0]).toBeCloseTo(4, 12);
      expect(extent?.min[1]).toBeCloseTo(sign > 0 ? 1 : -1, 12);
      expect(extent?.max[1]).toBeCloseTo(sign > 0 ? 3 : 1, 12);
      expect(extent?.min[2]).toBe(5);
      expect(extent?.max[2]).toBe(5);
    }
  });

  it("includes the whole circle even when endpoints coincide after multiple turns", () => {
    const sweep = compileRigidStroke([{ ...half, radians: -4 * Math.PI }], 0);
    expect(sweep?.([5, 5, 9])).toEqual({ min: [-3, -4, 9], max: [7, 6, 9] });
  });

  it("bounds the independent runtime frame across a translation, dwell, tilted hinge, and slide", () => {
    const outputs: MechanismOutput[] = [
      { ...rail, phase: [0, 0.2] },
      { ...half, axis: [3, -2, 1], radians: -4.7, phase: [0.35, 0.8] },
      { ...rail, delta: [0, -0.7, 2.1], phase: [0.8, 1] },
    ];
    const initial = 0.91;
    const stroke = compileRigidStroke(outputs, initial);
    const point: MechanismVector = [1.5, -0.4, 1.8];
    const bounds = stroke?.(point);
    if (!bounds) throw new Error("Ordered motion should be accepted");
    const state = createMechanismState({
      schemaVersion: 1,
      controls: [{ id: "open", label: "Open", outputs, initial, durationTicks: 10000 }],
    });
    state.setTarget({ id: "open" }, 0, 0);
    state.setTarget({ id: "open" }, 1, 10000);
    const lo = [Infinity, Infinity, Infinity] as [number, number, number];
    const hi = [-Infinity, -Infinity, -Infinity] as [number, number, number];
    for (let tick = 10000; tick <= 20000; tick++) {
      const pose = state.poses(tick)[0];
      if (!pose) throw new Error("Missing runtime transform");
      const position = applyPose(point, { position: pose.translation, rotation: pose.rotation });
      for (const i of [0, 1, 2] as const) {
        lo[i] = Math.min(lo[i], position[i]);
        hi[i] = Math.max(hi[i], position[i]);
      }
    }
    for (const i of [0, 1, 2] as const) {
      expect(bounds.min[i]).toBeLessThanOrEqual(lo[i] + 1e-12);
      expect(bounds.max[i]).toBeGreaterThanOrEqual(hi[i] - 1e-12);
      expect(bounds.min[i]).toBeCloseTo(lo[i], 5);
      expect(bounds.max[i]).toBeCloseTo(hi[i], 5);
    }
  });

  it("snapshots provider scratch vectors when compiling a stroke", () => {
    const delta: [number, number, number] = [2, -4, 4];
    const sweep = compileRigidStroke([{ ...rail, delta }], 0.25);
    delta[0] = 100;
    expect(sweep?.([0, 0, 0])).toEqual({ min: [-0.5, -3, -1], max: [1.5, 1, 3] });
  });

  it("does not claim clearance for other owners, concurrent phases, unordered strokes or scale", () => {
    expect(compileRigidStroke([], 0)).toBeUndefined();
    expect(compileRigidStroke([rail, half], 0)).toBeUndefined();
    expect(
      compileRigidStroke(
        [
          { ...rail, phase: [0, 0.3] },
          { ...half, phase: [0.3, 1], part: "other" },
        ],
        0,
      ),
    ).toBeUndefined();
    expect(
      compileRigidStroke(
        [
          { ...rail, phase: [0.6, 1] },
          { ...half, phase: [0, 0.6] },
        ],
        0,
      ),
    ).toBeUndefined();
    expect(
      compileRigidStroke(
        [
          {
            part: "leaf",
            kind: "axialScale",
            anchor: [0, 0, 0],
            axis: [0, 0, 1],
            initialScale: 1,
            finalScale: 2,
          },
        ],
        0,
      ),
    ).toBeUndefined();
    expect(compileRigidStroke([rail], NaN)).toBeUndefined();
    expect(compileRigidStroke([{ ...half, axis: [0, 0, 0] }], 0)).toBeUndefined();
  });
});
