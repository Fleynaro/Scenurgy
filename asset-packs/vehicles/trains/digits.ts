import type { Car, Paint, V } from "./mesh";
// Clockwise perimeter from the top bar, plus the middle bar as bit 6.
// A tiny vector alphabet avoids shipping fonts or leaking a canvas to a worker.
const masks = [63, 6, 91, 79, 102, 109, 125, 7, 127, 111];
const strokes = [
  [0, 1],
  [1, 0.5],
  [1, -0.5],
  [0, -1],
  [-1, -0.5],
  [-1, 0.5],
  [0, 0],
] as const;
/** @param t - Owning frame. @param id - Part path. @param at - Plate centre.
 * @param side - 0 for +Z, otherwise signed X wall. @param value - Integer serial.
 * @param count - Number of cells including leading zeroes. @param height - Metres.
 * @param paint - Ink or luminous phosphor. Digits use outward-facing quads
 * instead of seven solid boxes. On the right wall the reading direction is -Z. */
export function digits(
  t: Car,
  id: string,
  at: V,
  side: -1 | 0 | 1,
  value: number,
  count: number,
  height: number,
  paint: Paint,
) {
  const label = String(value).padStart(count, "0").slice(-count);
  t.add(
    id,
    "NumberBoard",
    at,
    [paint],
    (m) => {
      const normal: V = side ? [side, 0, 0] : [0, 0, 1];
      const point = (u: number, v: number): V => [
        at[0] + (side ? 0 : u * height),
        at[1] + v * height,
        at[2] - side * u * height,
      ];
      for (let i = 0; i < count; i++) {
        const mask = masks[Number(label[i])] ?? 0;
        for (const [k, [x, y]] of strokes.entries()) {
          if (!(mask & (1 << k))) continue;
          // 0.76 cell pitch leaves a clear space between adjacent digits.
          const a = (i - (count - 1) / 2) * 0.76 + x * 0.24,
            b = y * 0.45,
            w = x ? 0.051 : 0.21,
            h = x ? 0.18 : 0.047;
          m.face(
            paint,
            normal,
            point(a - w, b - h),
            point(a + w, b - h),
            point(a + w, b + h),
            point(a - w, b + h),
          );
        }
      }
    },
    1,
  );
}
