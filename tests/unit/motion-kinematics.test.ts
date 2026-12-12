import { describe, expect, it } from "vitest";
import { applyPose, composePoses, rotateVector, type MotionVec as V } from "@scenurgy/asset-sdk";
import {
  compileGait,
  footfall,
  euler,
  inverse,
  multiply,
  slerp,
  solveLinks,
  type Chain,
} from "@scenurgy/animations-pack/kinematics";

/** @param a - Measured world point. @param b - Reference world point.
 * @returns Euclidean distance in metres without relying on solver internals. */
const distance = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** @param chain - Two measured limb segments. @param goal - Relative endpoint in metres.
 * @param pole - World bend preference. @returns Achieved bend, tip and residual from
 * independent SDK forward transforms at an arbitrary translated origin. */
function replay(chain: Chain, goal: V, pole: V) {
  const { rotation, hinge, residual } = solveLinks(chain, goal, pole);
  const start: V = [-1.19, 3.7, 0.25];
  const bend = composePoses(
    { position: start, rotation },
    { position: chain.upper, rotation: hinge },
  );
  const tip = applyPose(chain.lower, bend);
  const error = distance(tip, [start[0] + goal[0], start[1] + goal[1], start[2] + goal[2]]);
  expect(distance(start, bend.position)).toBeCloseTo(Math.hypot(...chain.upper), 10);
  expect(distance(bend.position, tip)).toBeCloseTo(Math.hypot(...chain.lower), 10);
  expect(error).toBeCloseTo(residual, 9);
  return { bend: bend.position, tip, error };
}

describe("two-link geometry", () => {
  it("reaches 128 independently generated targets with skewed bind axes and unusual proportions", () => {
    for (let i = 0; i < 128; i++) {
      const a = 0.21 + 0.002 * i;
      const b = 0.32 + 0.1 * Math.cos(i);
      // Forward generation guarantees attainable radius at up to 125° flexion.
      const d = Math.sqrt(a * a + b * b + 2 * a * b * Math.cos((2.18 * (i + 1)) / 128));
      const goal: V = [
        d * Math.sin(i) * Math.cos(i / 30),
        d * Math.sin(i) * Math.sin(i / 30),
        d * Math.cos(i),
      ];
      const chain = {
        upper: rotateVector([0, -a, 0], euler([i, 0.3, -0.4])),
        lower: rotateVector([0, -b, 0], euler([-i, 0.1, 0.2])),
        flex: 2.5,
      };
      expect(replay(chain, goal, [0, 0, 1]).error).toBeLessThan(1e-9);
    }
  });

  it("respects preferred bend sign, limits and singular endpoints without stretching", () => {
    const chain: Chain = { upper: [0, -0.3, 0], lower: [0, -0.3, 0], flex: (2 * Math.PI) / 3 };
    expect(replay(chain, [0, -0.45, 0], [0, 0, 1]).bend[2]).toBeGreaterThan(0.25);
    expect(replay(chain, [0, -0.45, 0], [0, 0, -1]).bend[2]).toBeLessThan(0.25);
    expect(replay(chain, [0, 0, 0], [0, 0, 0]).error).toBeCloseTo(0.3, 10);
    expect(replay(chain, [0, 1, 0], [0, 1, 0]).error).toBeCloseTo(0.4, 10);
    expect(replay(chain, [0, 0.4, 0], [0, 0, 1]).error).toBeLessThan(1e-9);
    expect(() => solveLinks({ ...chain, lower: [0, 0, 0] }, [1, 0, 0], [0, 0, 1])).toThrow(
      RangeError,
    );
  });

  it("keeps the native XYZ order and crosses quaternion sign changes by the shorter arc", () => {
    const quarter = euler([Math.PI / 2, Math.PI / 2, 0]);
    expect(distance(rotateVector([0, 1, 0], quarter), [1, 0, 0])).toBeLessThan(1e-12);
    expect(multiply(quarter, inverse(quarter))[3]).toBeCloseTo(1, 12);
    const half = slerp(euler([0, 0, 0]), euler([0, (-3 * Math.PI) / 2, 0]), 0.5);
    expect(distance(rotateVector([0, 0, 1], half), [Math.SQRT1_2, 0, Math.SQRT1_2])).toBeLessThan(
      1e-12,
    );
  });
});

describe("cadence-integrated gait", () => {
  it("does not move a planted ankle while turning, accelerating and changing width", () => {
    const route = compileGait(4, (t) => ({
      speed: 0.5 + 0.2 * t,
      cadence: 1.5 + 0.2 * t,
      heading: 0.35 * t,
      width: 0.14 + t * 0.02,
    }));
    const anchor = footfall(route(0.6), "right", 0.075);
    for (let i = 0; i < 140; i++) {
      const sample = footfall(route(0.4 + i / 300), "right", 0.075);
      expect(sample.contact).toBe(true);
      expect(sample.turn).toEqual(anchor.turn);
      expect(distance(sample.position, anchor.position)).toBeLessThan(1e-12);
    }
    expect(route(4).phase).toBeCloseTo(7.6, 10);
    expect(footfall(route(0.6), "right", 0.075)).toEqual(anchor);
  });
  it("places stance at consecutive stair centres and permits flight", () => {
    const stairs = compileGait(3, () => ({
      speed: 0.6,
      cadence: 2,
      stepDepth: 0.3,
      stepHeight: 0.13,
    }));
    for (let i = 0; i <= 6; i++) {
      const foot = footfall(stairs(i / 2), i % 2 ? "right" : "left", 0.075);
      expect(foot.position[1]).toBeCloseTo(0.13 * i + 0.075, 10);
      expect(foot.position[2]).toBeCloseTo(0.3 * i, 10);
      expect(foot.contact).toBe(true);
    }
    const sprint = compileGait(2, () => ({ speed: 2, cadence: 3, stance: 0.35, lift: 0.2 }));
    expect(footfall(sprint(0.5), "left", 0.07).contact).toBe(false);
    expect(footfall(sprint(0.5), "right", 0.07).contact).toBe(false);
    expect(() => compileGait(1, () => ({ cadence: 0 }))).toThrow(RangeError);
  });
});
