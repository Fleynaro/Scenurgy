import { describe, expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { cloudMotion } from "../../apps/client/rendering/atmosphere/advection";

const sky = { bearing: 90, north: 0, cloudScale: 50, wind: 64 };
const eye: Vec3 = [-93.25, 210, 651.375];
const phases = ["waterU", "waterV", "iceU", "iceV"] as const;

/** Compare periodic coordinates across the 0/1 seam. */
function expectPhase(actual: number, expected: number): void {
  expect(actual).toBeGreaterThanOrEqual(0);
  expect(actual).toBeLessThan(1);
  const delta = actual - expected;
  expect(delta - Math.round(delta)).toBeCloseTo(0, 8);
}

describe("advected cloud coordinates", () => {
  it("changes the next velocity without applying it to the past", () => {
    const sample = cloudMotion(64);
    const initial = { ...sample(sky, eye, 0) };
    sample(sky, eye, 4);
    const moved = { ...sample(sky, eye, 6) };
    expectPhase(moved.waterU, initial.waterU - 0.2);
    expectPhase(moved.waterV, initial.waterV);
    expectPhase(moved.iceU, initial.iceU - (0.2 * 1.6 * 0.56) / 1.7);
    expectPhase(moved.iceV, initial.iceV);
    const calm = { ...sky, wind: 0 };
    expect(sample(calm, eye, 0)).toEqual(moved);
    expect(sample(calm, eye, 600)).toEqual(moved);
    const gust = { ...sky, wind: 32 };
    expect(sample(gust, eye, 0)).toEqual(moved);
    expectPhase(sample(gust, eye, 2).waterU, moved.waterU - 0.02);
  });

  it("anchors rotation and rescaling to the observer, not a remote world origin", () => {
    const sample = cloudMotion(64);
    const far: Vec3 = [310567013.75, 100, -645001928.125];
    const first = { ...sample(sky, far, 42) };
    const edited = { bearing: 98, north: -98, wind: 81, cloudScale: 10000 };
    const next = { ...sample(edited, far, 0) };
    for (const key of phases) expectPhase(next[key], first[key]);
    expect(next.windX).toBeCloseTo(0);
    expect(next.windZ).toBeCloseTo(-1);
    const follow = sample(edited, [far[0] + 1000, 5000, far[2] + 2000], 5);
    expectPhase(follow.waterU, first.waterU + 1000 / 640000);
    expectPhase(follow.waterV, first.waterV + (2000 + 405) / 640000);
    expectPhase(follow.iceU, first.iceU - (0.56 * (2000 + 405 * 1.6)) / 1088000);
    expectPhase(follow.iceV, first.iceV + (1.85 * 1000) / 1088000);
  });

  it("is independent of camera path, frame subdivision and other viewports across wraps", () => {
    const moving = cloudMotion(64),
      direct = cloudMotion(64);
    const south = { ...sky, bearing: -175, north: 14, wind: 119 };
    const first = moving(south, eye, 0);
    for (let i = 0; i < 12000; i++) moving(south, [i * 151 - 18330, 0, 2000 - i * 3], 0.05);
    const end = moving(south, eye, 0);
    expect(end).toBe(first);
    const control = direct(south, eye, 600);
    for (const key of phases) expectPhase(end[key], control[key]);
    const still = { ...control };
    moving(sky, [0, 0, 0], 10000);
    expect(control).toEqual(still);
  });

  it("keeps the repeated phase half-open even at signed cardinal bearings", () => {
    const sample = cloudMotion(64);
    for (const bearing of [-180, -90, 0, 90, 180]) {
      const frame = sample({ ...sky, bearing }, [0, 0, 0], 0.000001);
      for (const key of phases) {
        expect(frame[key]).toBeGreaterThanOrEqual(0);
        expect(frame[key]).toBeLessThan(1);
      }
    }
  });
});
