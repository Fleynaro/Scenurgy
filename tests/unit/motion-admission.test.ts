import { it, expect } from "vitest";
import { decodeMotion, schedule } from "@scenurgy/animations-pack/admission";
import { author, curve, draw, integral } from "@scenurgy/animations-pack/signals";
const root = { id: "arrival", kind: "root", duration: 1, move: [0, 0, 1] };
const score = { version: 1, duration: 3, seed: 0, tracks: [root] };
it("resolves forward sync references against ordered absolute time", () => {
  const input = {
    ...score,
    tracks: [
      { ...root, id: "turn", sync: "arrival" },
      { ...root, sync: "start" },
    ],
    events: [{ id: "start", time: 0.5 }],
  };
  const out = decodeMotion(input);
  input.tracks.reverse();
  expect(schedule(out).map((i) => i.start)).toEqual([1.5, 0.5]);
});
it("refuses malformed data and recursive references before sampling", () => {
  const prop = {
    id: "a",
    shape: "box",
    color: "#000000",
    size: [1, 1, 1],
    target: { space: "prop", id: "a", at: [0, 0, 0] },
  };
  for (const v of [
    { unknown: true },
    { version: 2 },
    { duration: 0 },
    { seed: -1 },
    { props: [prop] },
    { tracks: [root, root] },
    ...[
      { sync: "arrival" },
      { move: [Infinity, 0, 0] },
      { weight: { range: [0.8, 0.2] } },
      {
        weight: {
          keys: [
            [0, 1],
            [0, 0],
          ],
        },
      },
      { repeat: 1.5 },
      { move: undefined },
      { duration: 4 },
      { start: -1 },
      { mask: ["__proto__"] },
    ].map((p) => ({ tracks: [{ ...root, ...p }] })),
  ])
    expect(() => decodeMotion({ ...score, ...v })).toThrow();
  const a: unknown[] = [];
  a.push(a);
  expect(() => decodeMotion(a)).toThrow(/budget/);
});
it("holds endpoints and integrates an accelerating oscillator without clock history", () => {
  const keys = [
    [0.2, 1],
    [0.8, 3],
  ] as const;
  for (const ease of ["linear", "smooth", "smoother", "hold", "flow"] as const) {
    const f = curve({ keys, ease }, 0);
    expect(f(1)).toBe(3);
    expect(f(0.5)).toBeCloseTo(ease === "hold" ? 1 : 2);
    expect(f(0)).toBe(1);
  }
  const phase = integral((t) => 2 * t, 2);
  expect(phase(1)).toBeCloseTo(2);
  expect(phase(0.5)).toBeCloseTo(0.5);
  const a = author(13, "arm").scalar("twist", { range: [0, 1] });
  expect(a(0.98)).toBe(draw(13, "arm/twist"));
  expect(a(0)).not.toBe(draw(14, "arm/twist"));
});

it("passes through uneven guide points, stops on reversal and never overshoots", () => {
  for (let i = 1; i <= 128; i++) {
    const t = i / 260,
      sign = i % 2 === 0 ? 1 : -1;
    const path = curve(
      {
        ease: "flow",
        keys: [
          [0, 0],
          [t, 0.3 * sign],
          [0.65, sign],
          [0.8, sign],
          [1, 0],
        ],
      },
      0,
    );
    const h = 1e-9;
    expect((sign * (path(t + h) - path(t))) / h).toBeGreaterThan(0.4);
    expect((path(t + h) - path(t)) / h).toBeCloseTo((path(t) - path(t - h)) / h, 3);
    expect(path(0.65) - path(0.65 - h)).toBeCloseTo(0, 12);
    expect(path(0.7)).toBe(sign);
    for (let j = 100; j >= 0; j--) {
      const u = j / 100,
        value = sign * path(u);
      if (value < 0 || value > 1 || (u < t && value > 0.3) || (u > t && u < 0.65 && value < 0.3))
        throw Error("escaped adjacent knot values");
    }
  }
});
