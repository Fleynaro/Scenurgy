import { plus, scale, turn, type V } from "./stock";
import type { Stock } from "./settings";
import type { Yard } from "./assembly";

/** A polygon annulus in XZ (shaft) or XY (wheel). Radii below are apothems,
 * so an opening of radius r always admits a centred circle of radius r.
 * This is a genuine opening, not two nested cylinders or a black decal. */
export interface Ring {
  /** Parent assembly. */ readonly name: string;
  /** Meaning of each segment. */ readonly role:
    | "block"
    | "coping"
    | "stave"
    | "tire"
    | "rim"
    | "band";
  /** Centre in asset metres. */ readonly centre: V;
  /** Inner and outer apothems. */ readonly inner: number;
  readonly outer: number;
  /** Full out-of-plane depth. */ readonly thickness: number;
  /** Wedge count. */ readonly count: number;
  /** A vertical wheel rather than a horizontal well. */ readonly upright?: boolean;
  /** Rotate first sector in units of one block. */ readonly phase?: number;
  /** Fraction of the pitch left open between segments. */ readonly gap?: number;
  /** @param i - Sector. @returns Its physical stock. */ readonly material: (i: number) => Stock;
}
/** @param w - Assembly. @param ring - Annular component.
 * @returns Sector centre directions, also used for bearings and spoke ends. */
export function annulus(w: Yard, ring: Ring) {
  const { name, role, count, centre, inner, outer, thickness, material } = ring;
  // At radius R, a sector subtends half a chord R tan(pi/n). Cutting both
  // end widths from this SAME tangent keeps adjacent wedge joints radial.
  const width = 2 * Math.tan(Math.PI / count) * (1 - (ring.gap ?? 0));
  return Array.from({ length: count }, (_, i) => {
    const a = (turn * (i + (ring.phase ?? 0))) / count,
      c = Math.cos(a),
      s = Math.sin(a);
    const axis: V = ring.upright ? [c, s, 0] : [c, 0, s],
      tangent: V = ring.upright ? [-s, c, 0] : [-s, 0, c];
    w.beam(
      [name, role, i],
      material(i),
      plus(centre, axis, inner),
      plus(centre, axis, outer),
      inner * width,
      thickness,
      { across: tangent, end: [outer * width, thickness] },
    );
    return scale(axis, (inner + outer) / 2);
  });
}
