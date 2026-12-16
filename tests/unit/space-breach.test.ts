import { describe, expect, it } from "vitest";
import { witnessAperture } from "../../apps/client/games/space/breach/aperture";
import { BreachTimeline, maxBreaches } from "../../apps/client/games/space/breach/timeline";
import type { FractureHit } from "@scenurgy/asset-runtime";

type Point = FractureHit["point"];
const mouth = { point: [0, 0, 0], normal: [0, 0, 1] } as const;

function skin(back: (origin: Point) => number | undefined) {
  return {
    pick(origin: Point, direction: Point, reach?: number) {
      expect(direction[2]).toBe(-1);
      const z = back(origin);
      if (z === undefined || origin[2] - z >= (reach ?? Infinity)) return;
      return {
        point: [origin[0], origin[1], z] as const,
        normal: mouth.normal,
        distance: origin[2] - z,
        part: "fixture",
        mesh: 0,
      };
    },
  };
}

describe("visual geometry witness", () => {
  it("rejects untouched or still-covered mouths", () => {
    expect(witnessAperture(skin(() => 0), mouth, 4)).toBeUndefined();
    expect(witnessAperture(skin(() => 0.15), mouth, 4)).toBeUndefined();
  });

  it("bounds the inset inside a visible opening with nearby backing", () => {
    const site = witnessAperture(skin(() => -1), mouth, 4);
    expect(site?.radius).toBeCloseTo(0.96);
    expect(site?.hearth?.inset).toBeCloseTo(0.54);
    expect(site?.hearth?.halfWidth).toBeCloseTo(0.52);
  });

  it("permits smoke but never invented fire in empty or partly blocked space", () => {
    const open = witnessAperture(skin(() => undefined), mouth, 4);
    expect(open).toBeDefined();
    expect(open?.hearth).toBeUndefined();
    const occluded = witnessAperture(skin(([x, y]) => (x || y ? 0 : -1)), mouth, 4);
    expect(occluded).toBeDefined();
    expect(occluded?.hearth).toBeUndefined();
  });
});

describe("cap the independent aperture clocks", () => {
  const point = (x: number) => ({ ...mouth, point: [x, 0, 0] as const, radius: 0.2 });

  it("updates by displayed time, never emits while paused, and expires", () => {
    const vents = new BreachTimeline();
    vents.add(1, point(0));
    const frames: [number, boolean][] = [];
    const frame = (dt: number) => vents.frame(dt, () => true, (s, puff) => frames.push([s.age, puff]));
    frame(0);
    frame(0.1);
    frame(0);
    frame(0.2);
    frame(1.5);
    expect(frames).toEqual([[0, false], [0.1, true], [0.1, false], [0.30000000000000004, false], [1.8, true]]);
    frame(20);
    expect(vents.active).toBe(0);
  });

  it("caps the viewport and each hull; replants an overlapping accepted cut", () => {
    const vents = new BreachTimeline();
    for (let i = 0; i < 8; i++) vents.add(1, point(i * 2));
    expect(vents.active).toBe(3);
    vents.add(1, point(0.1));
    const locations: number[] = [];
    vents.frame(0, () => true, ({ mouth: { point: [x] } }) => locations.push(x));
    expect(locations.sort()).toEqual([0.1, 2, 4]);
    for (let i = 0; i < 8; i++) vents.add(2 + i, point(i * 2));
    expect(vents.active).toBe(maxBreaches);
    vents.frame(0.1, (i) => i !== 1, () => {});
    expect(vents.active).toBe(3);
    vents.reset();
    expect(vents.active).toBe(0);
  });
});
