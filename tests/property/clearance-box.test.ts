import type { Vec3 } from "@scenurgy/contracts";
import { triangleTouchesBox, type ClearanceBox } from "@scenurgy/spatial-solver";
import { expect, it } from "vitest";

/**
 * Independent reference: successively clip the boundary polygon against all
 * six planes. This oracle uses no projected separating axes.
 * @param face - Ordered test triangle in a common metre frame.
 * @param box - Position bounds of the query. @returns Whether any polygon remains.
 */
function clip(face: readonly Vec3[], box: ClearanceBox) {
  let points = face;
  for (const axis of [0, 1, 2] as const) {
    for (const sign of [-1, 1] as const) {
      const wall = box[sign === -1 ? "min" : "max"][axis];
      const next: Vec3[] = [];
      let previous = points.at(-1);
      if (!previous) return false;
      for (const point of points) {
        const u = sign * (previous[axis] - wall),
          v = sign * (point[axis] - wall);
        if (u <= 0 !== v <= 0) {
          const t = u / (u - v);
          const cross: [number, number, number] = [
            previous[0] + (point[0] - previous[0]) * t,
            previous[1] + (point[1] - previous[1]) * t,
            previous[2] + (point[2] - previous[2]) * t,
          ];
          cross[axis] = wall;
          next.push(cross);
        }
        if (v <= 0) next.push(point);
        previous = point;
      }
      points = next;
    }
  }
  return points.length > 0;
}

it("distinguishes real crossing, oblique AABB false positive and closed edge contact", () => {
  const box: ClearanceBox = { min: [0, 0, 0], max: [1, 1, 1] };
  expect(triangleTouchesBox([-5, 0.5, -5], [7, 0.5, -4], [-4, 0.5, 7], box)).toBe(true);
  expect(triangleTouchesBox([0.5, 1.9, 0.5], [1.9, 0.5, 0.5], [1.9, 1.9, 0.5], box)).toBe(false);
  expect(triangleTouchesBox([3, 3, 3], [1, 1, 1], [3, 3, 3], box)).toBe(true);
  expect(triangleTouchesBox([3, 3, 3], [1.0001, 1, 1], [3, 3, 3], box)).toBe(false);
});

it("matches independent clipping across 256 signed, translated and flipped native-like faces", () => {
  let state = 503319;
  /** @returns A repeatable signed coordinate on a quarter-metre lattice. */
  const coordinate = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return ((state >>> 24) - 128) / 64;
  };
  for (let n = 0; n < 256; n++) {
    const h = (n % 7) * 0.1;
    const box: ClearanceBox = { min: [-h, -0.18, -0.5], max: [0.9, h + 0.05, 0.47] };
    /** @returns Actual vertices by a deterministic independent seed. */
    const point = (): Vec3 => [coordinate(), coordinate(), coordinate()];
    const a = point(),
      b = point(),
      c = point();
    const expected = clip([a, b, c], box);
    expect(triangleTouchesBox(a, b, c, box), String(n)).toBe(expected);
    /** @param p - Untranslated point. @returns Same rotated frame used by both operands. */
    const reframe = ([x, y, z]: Vec3): Vec3 => [-23040 - z, y + 115, 2048 + x];
    const low = reframe(box.min),
      high = reframe(box.max);
    expect(
      triangleTouchesBox(reframe(c), reframe(b), reframe(a), {
        min: [high[0], low[1], low[2]],
        max: [low[0], high[1], high[2]],
      }),
      String(n),
    ).toBe(expected);
  }
});
