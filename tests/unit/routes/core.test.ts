import { describe, expect, it } from "vitest";
import {
  checkJoin,
  checkPath,
  cross,
  dot,
  offset,
  routeFrame,
  routePort,
} from "@scenurgy/routes-pack/core";
import type { RoutePath } from "@scenurgy/routes-pack/core";

describe("route datum and stationing", () => {
  it("has a continuous straight limit, signed radius and measured arc length", () => {
    const length = 10 * Math.PI;
    for (const sign of [1, -1]) {
      const end = routeFrame({ length, bend: 90 * sign }, 1);
      expect(end.center[0]).toBeCloseTo(20 * sign, 11);
      expect(end.center[2]).toBeCloseTo(20, 11);
      expect(end.forward[0]).toBeCloseTo(sign, 11);
      expect(offset(end, 3, 1)[2]).toBeCloseTo(20 - 3 * sign, 11);
    }
    expect(routeFrame({ length, bend: 1e-10 }, 1).center[0]).toBeCloseTo(0, 9);
    expect(routeFrame({ length }, 1).center[2]).toBe(length);
  });
  it("agrees with finite-differenced slopes, rolls and corners away from the demos", () => {
    for (const bend of [-174.1, -2.5, 0, 123.07])
      for (const rise of [-8, 0, 4.1])
        for (const bank of [-12, 0, 37]) {
          const path: RoutePath = {
            origin: [23, 17, -60],
            length: 77,
            bend,
            rise,
            heading: 123,
            bank,
            easing: 0.61,
          };
          const t = 0.577;
          const f = routeFrame(path, t);
          expect(dot(cross(f.right, f.up), f.forward)).toBeCloseTo(1, 12);
          const a = routeFrame(path, t - 1e-5).center,
            b = routeFrame(path, t + 1e-5).center;
          const derivative = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
          expect(dot(f.forward, derivative) / Math.hypot(...derivative)).toBeCloseTo(1, 11);
          expect(dot(f.up, derivative)).toBeCloseTo(0, 10);
        }
  });
  it("checks radius, input data and station domains before emission", () => {
    expect(checkPath({ length: 8, bend: 180 }, 3).ok).toBe(false);
    for (const p of [
      { length: 0 },
      { length: 35, rise: NaN },
      { length: 99, bank: 90 },
      { length: 13, easing: -0.1 },
    ])
      expect(() => routeFrame(p, 0.5)).toThrow(RangeError);
    expect(() => routeFrame({ length: 1 }, 1.001)).toThrow(RangeError);
  });
  it("accepts a smooth ramp into a flat tangent and rejects missing or displaced witnesses", () => {
    const path: RoutePath = { length: 41, bend: 51, rise: 5, easing: 1 };
    const a = routePort(path, "end", 2.4, "rail", "out", { gauge: 1.435 });
    const b = routePort({ origin: a.center, length: 22, heading: 51 }, "start", 2.4, "rail", "in", {
      gauge: 1.435,
    });
    expect(checkJoin(a, b).ok).toBe(true);
    for (const changed of [
      { center: offset(b, 0, 0.01) },
      { surface: "walk" },
      { width: 2.7 },
      { profile: {} },
      { profile: { gauge: 1.52 } },
      { forward: a.forward },
      { up: a.right },
    ])
      expect(checkJoin(a, { ...b, ...changed }).ok).toBe(false);
    expect(
      checkJoin(a, routePort({ ...path, easing: 0 }, "end", 2.4, "rail", "out", { gauge: 1.435 }))
        .ok,
    ).toBe(false);
  });
});
