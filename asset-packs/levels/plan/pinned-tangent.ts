import type { Vec3 } from "@scenurgy/contracts";
import { epsilon, seat, type Volume } from "./spatial";

interface PinnedMouth {
  /** The immutable room before any other edge cuts a face. */
  room: Volume;
  /** Requested centre of the finished floor, in metres. */
  at: Vec3;
  /** Nominal width of this end only, including neither jamb. */
  width: number;
}

/** @param a - Exact start pin. @param b - Exact arrival pin.
 * @param turn - Signed sweep angle in radians, not an absolute heading.
 * @param run - Required horizontal arc length, if specified.
 * @param initial - The existing solver's fixed-point estimate.
 * @returns At most one additional tangent to test. This is not a placement:
 * ordinary fit, jamb, grade, overlap and trial checks remain authoritative.
 *
 * On a narrow box, rotating a mouth can switch which corner limits its
 * setback. Updating the heading with the *previous* corner can oscillate.
 * Instead solve the centre displacement in the chord's own orthogonal frame.
 * The start and end seats are at -turn/2 and +turn/2 about that chord. */
export function pinnedTangent(
  a: PinnedMouth,
  b: PinnedMouth,
  turn: number,
  run: number | undefined,
  initial: number,
) {
  const dx = b.at[0] - a.at[0],
    dz = b.at[2] - a.at[2];
  if (Math.abs(turn) < epsilon || Math.hypot(dx, dz) < epsilon) return;
  const half = turn / 2,
    sin = Math.sin(half),
    cos = Math.cos(half);
  const chord = run === undefined ? undefined : (run * sin) / half;
  // Metres transverse and longitudinal to the chord. With a free length,
  // the usual pin-to-pin solver derives the run: only its sign matters here.
  function residual(angle: number) {
    const da = seat(a.room, angle, a.width),
      db = seat(b.room, angle + turn + Math.PI, b.width);
    const u = Math.cos(angle + half),
      v = Math.sin(angle + half);
    const along = u * dx + v * dz - (da + db) * cos;
    return [u * dz - v * dx - (db - da) * sin, along - (chord ?? Math.max(0, along))] as const;
  }
  const close = (r: readonly [number, number]) => Math.hypot(...r) < epsilon / 32;
  // If the previous tangent could possibly pass the 1 µm endpoint check,
  // do not invent an alternative, even when an unrelated collision occurs.
  // Every successful historical assembly consumed this same hard pin pair.
  if (Math.hypot(...residual(initial)) <= 2 * epsilon) return;
  // All three positive displacements (two seats and a chord) lie in a
  // sector narrower than π. Their resultant bearing must lie between
  // departure and arrival. Keep the signed interval unwrapped across ±π.
  const centre = Math.atan2(dz, dx);
  const lo = centre - Math.max(0, turn),
    step = Math.abs(turn) / 64;
  let left = lo,
    prev = residual(left);
  if (close(prev)) return left;
  // Sample at most 2.35° apart (150° grammar limit). Refine at most eight
  // sign changes in total. Two close roots of the transverse equation may
  // fall in one interval; a fixed run supplies a second independent bracket.
  // A tangency or a discontinuous seat can still decline, never excuse a gap.
  let brackets = 8;
  for (let i = 1; i <= 64; i++) {
    const right = lo + i * step,
      next = residual(right);
    if (close(next)) return right;
    for (const k of [0, 1] as const) {
      if ((k === 1 && chord === undefined) || !(prev[k] * next[k] < 0)) continue;
      if (--brackets < 0) return;
      let l = left,
        h = right;
      // At most 0.041 rad / 2^38 before the ordinary metric fit. Never
      // accept based on bracket width; an invalid support can jump a zero.
      for (let j = 0; j < 38; j++) {
        const mid = (l + h) / 2,
          r = residual(mid);
        if (close(r)) return mid;
        if (!Number.isFinite(r[k]) || r[k] === 0) break;
        if (r[k] * prev[k] > 0) l = mid;
        else h = mid;
      }
    }
    left = right;
    prev = next;
  }
  return undefined;
}
