import type { Vec3 } from "@scenurgy/contracts";
import { aft, bow } from "../cruiser/mesh";
import type { Paint, Skin } from "./skin";

/** Z, height, half-width, half-height, and finish of the following shell segment. */
type Rib = readonly [number, number, number, number, Paint];

/** @param m - Destination part. @param x - Centre of the pod. @param ribs - Sections in increasing Z.
 * @param count - Angular divisions. @param exponent - Unit for ellipses, smaller for rounded rectangular cross sections.
 * Flatten the upper and lower crowns without adding coplanar bevels to long sections.
 * @param finishForward - Optional fitted forward cap, using the exact same
 * last section as the sides. The aft cap and all default callers are unchanged.
 */
export function pod(
  m: Skin,
  x: number,
  ribs: readonly Rib[],
  count: number,
  exponent = 1,
  finishForward?: (ring: readonly Vec3[]) => void,
) {
  const curve = (n: number) =>
    Math.sign(n) * Math.pow(Math.abs(n) < 1e-8 ? 0 : Math.abs(n), exponent);
  const ring = ([z, y, w, h]: Rib) =>
    Array.from({ length: count }, (_, i): Vec3 => {
      const a = (Math.PI * 2 * i) / count;
      return [x + w * curve(Math.cos(a)), y + h * curve(Math.sin(a)), z];
    });
  let prev: Vec3[] = [];
  for (const [k, rib] of ribs.entries()) {
    const next = ring(rib),
      before = ribs[k - 1];
    for (const [i, p] of next.entries()) {
      const j = (i + 1) % count;
      const q = next[j],
        a = prev[i],
        b = prev[j];
      if (!q) throw new RangeError("Missing pod rail");
      if (before && a && b) m.face(before[4], [q[1] - p[1], p[0] - q[0], 0], a, b, q, p);
      if (k === 0 || (k === ribs.length - 1 && !finishForward))
        m.face(rib[4], k === 0 ? aft : bow, p, q, [x, rib[1], rib[0]]);
    }
    if (k === ribs.length - 1) finishForward?.(next);
    prev = next;
  }
}
