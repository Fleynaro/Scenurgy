import type { Vec3 } from "@scenurgy/contracts";
import {
  Metal as SheetMetal,
  add,
  mul,
  sub,
  type Piece as Plate,
  type Put as PutPlate,
} from "../../shared/sheet-metal";
import type { XWingControls } from "./parameters";
import type { Role, Finish } from "./identity";
export type Metal = SheetMetal<XWingControls, Finish>;
export type Piece = Plate<XWingControls, Role, Finish>;
export type Put = PutPlate<XWingControls, Role, Finish>;
export const sides = [-1, 1] as const;
/** The drawing is a 12.5 m artistic model; declared stock dimensions precede this scale. */
export const scale = (p: XWingControls) => p.length / 12.5;
/** @param a - First endpoint. @param b - Last endpoint. @param t - Fraction along the segment.
 * @returns A point on the same plane as its endpoints (used for skin decals). */
export const mix = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));

/** @param s - Current semantic surface. @param centre - Solid centre.
 * @param u - First half-edge. @param v - Second half-edge. @param w - Third half-edge.
 * Roll and yaw are carried by the frame; reflection is handled by the face writer. */
export function slab(s: Metal, centre: Vec3, u: Vec3, v: Vec3, w: Vec3) {
  for (const [a, b, c] of [
    [u, v, w],
    [v, w, u],
    [w, u, v],
  ] as const)
    for (const sign of sides) {
      const n = mul(a, sign),
        m = add(centre, n);
      s.sheet(n, sub(sub(m, b), c), add(sub(m, c), b), add(add(m, b), c), add(sub(m, b), c));
    }
}
/** @param p - Complete controls. @param lod - Requested resolution. @param pieces - Same source as the semantic graph.
 * @param signal - Cancellation fence. @returns Geometry relative to the contact plane, batched by stock. */
export function fabricate(
  p: XWingControls,
  lod: number,
  pieces: readonly Piece[],
  signal?: AbortSignal,
) {
  const k = scale(p);
  return new SheetMetal<XWingControls, Finish>("body", p, lod, k).build((s) => {
    for (const piece of pieces) {
      signal?.throwIfAborted();
      s.emit(piece);
    }
  });
}
