import { expect, it } from "vitest";
import { applyPose } from "@scenurgy/asset-sdk";
import { followTrack, place, pose } from "@scenurgy/vehicles-pack/trains/track";
import type { RailPath } from "@scenurgy/vehicles-pack/trains/track";

const car = { length: 16, width: 3, pivot: 5, bogies: 2, wheelbase: 2.2, reverse: false };
const path = (...vertices: RailPath["vertices"]): RailPath => ({ kind: "path", vertices });

it("keeps a rigid chord on 120 signed and translated circular surveys, including a reversed tail", () => {
  for (let i = 0; i < 120; i++) {
    const r = (i % 2 ? 1 : -1) * (58 + i),
      count = 400;
    const survey = path(
      ...Array.from(
        { length: count + 1 },
        (_, k) => [r * Math.cos((k * 0.25) / r) - 130, r * Math.sin((k * 0.25) / r) + 40] as const,
      ),
    );
    const stock = [car, { ...car, length: 19, pivot: 7.5, reverse: true }, { ...car, bogies: 3 }];
    const frames = followTrack(survey, stock, 0.46);
    expect(frames).toHaveLength(3);
    for (const [j, f] of frames.entries()) {
      const d = stock[j];
      if (!d) throw Error("Lost a car");
      for (const [n, b] of f.trucks.entries()) {
        const [x, , z] = applyPose(b.origin, pose(f));
        // Oracle uses the analytic circle. Chord sagitta of the 25 cm
        // sampling is below 0.14 mm at the smallest radius.
        expect(Math.abs(Math.hypot(x + 130, z - 40) - Math.abs(r))).toBeLessThan(0.00015);
        if (n === 0 || n === d.bogies - 1)
          expect(b.origin[2]).toBeCloseTo(n ? -d.pivot : d.pivot, 6);
      }
      const before = frames[j - 1],
        prev = stock[j - 1];
      if (!before || !prev) continue;
      for (const x of [-1.5, 1.5])
        for (const x2 of [-1.5, 1.5]) {
          const a = place(before, [x, 0, ((prev.reverse ? 1 : -1) * prev.length) / 2]);
          const b = place(f, [x2, 0, ((d.reverse ? -1 : 1) * d.length) / 2]);
          expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeGreaterThan(0.45998);
        }
    }
  }
});
it("accepts an exact straight fit and rejects zero, short and folded surveys", () => {
  const [a] = followTrack(path([-1, 3], [-1, -13]), [car], 0.5);
  expect(a?.origin).toEqual([-1, 0, -5]);
  for (const p of [
    path([0, 0], [0, 0]),
    path([0, 0], [0, 15.9]),
    path([0, 0], [0, 8], [0, -20]),
    path([NaN, 0], [0, 20]),
  ])
    expect(() => followTrack(p, [car], 0.5)).toThrow();
});
