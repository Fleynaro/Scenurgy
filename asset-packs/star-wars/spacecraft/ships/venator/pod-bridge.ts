import type { Vec3 } from "@scenurgy/contracts";
import {
  bridgeFlankOutline,
  bridgeVisorOutline,
} from "../../../levels/venator/replacement-bridge/shell";
import { aft, bow, down, inside, out, up } from "../cruiser/mesh";
import { pairedBridgeDatum, pairedBridgeDrawingPoint } from "./mounts";
import type { Skin } from "./skin";

type Ring = readonly Vec3[];
type Drawing = Pick<Skin, "face">;

/** Interpolate positions, never the glazing material or its optics. */
function mix(a: Vec3, b: Vec3, t: number): Vec3 {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** @param path - Ordered mouth contour from outward to inward pod flank.
 * @returns Cumulative arclength normalized to [0,1], keeping every existing
 * corner. A common subdivision of two paths shares both sets of edges:
 * no T-junction covers a curved pane with a straight chord. */
function stops(path: Ring) {
  let total = 0;
  const knots = [0];
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1]!,
      b = path[i]!;
    total += Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    knots.push(total);
  }
  return knots.map((knot) => knot / total);
}

/** @param path - A contour in nominal ship drawing metres.
 * @param knots - Matching normalized stations.
 * @param s - Common fraction along the fitted edge.
 * @returns The exact point on one of the source edges, never an extrapolation. */
function at(path: Ring, knots: readonly number[], s: number): Vec3 {
  const i = knots.findIndex((knot) => knot >= s);
  if (i <= 0) return s <= 0 ? path[0]! : path[path.length - 1]!;
  const a = knots[i - 1]!,
    b = knots[i]!;
  return mix(path[i - 1]!, path[i]!, (s - a) / (b - a));
}

/** @param path - Old octagonal band at one height. The forward four corners
 * are retained exactly and the longitudinal seams align behind their splay.
 * @returns Six uninterrupted points of the capsule that embrace the new visor. */
function mouth(path: Ring): Ring {
  const a = path[3]!,
    b = path[6]!;
  return [
    [a[0], a[1], pairedBridgeDatum.openingAftZ],
    ...path.slice(3, 7),
    [b[0], b[1], pairedBridgeDatum.openingAftZ],
  ];
}

/** @param drawing - One positive-half capsule; its caller mirrors the hull.
 * @param low - Existing hull belt's lower perimeter.
 * @param high - Existing hull belt's upper perimeter.
 * @remarks Replace the cut bow belt with four metal returns surrounding the
 * actual surveyed trapezoidal panes. The root panel also supplies its own
 * mullions and recessed panes, so no transparent cover remains ahead of it.
 * The rails share the exact outer room contour even under the ship sliders. */
export function pairedVisorCollar(drawing: Drawing, low: Ring, high: Ring) {
  const outline = bridgeVisorOutline();
  const raw = [outline.sill, outline.header];
  const exterior = [mouth(low), mouth(high)];
  const interior = raw.map((path) => path.map((p) => pairedBridgeDrawingPoint(p, 1)));
  for (const [j, outer] of exterior.entries()) {
    const inner = interior[j]!;
    const outS = stops(outer),
      inS = stops(inner);
    const union = [...new Set([...outS, ...inS])].sort((a, b) => a - b);
    // Keep an apparent collar edge at the break between steel surround and
    // recessed dark reveal. Both pieces share endpoints in place, not in UVs.
    const facing = j === 0 ? up : down;
    for (let i = 1; i < union.length; i++) {
      const a = union[i - 1]!,
        b = union[i]!;
      if (b - a < 1e-10) continue;
      const A = at(outer, outS, a),
        B = at(outer, outS, b);
      const C = at(inner, inS, b),
        D = at(inner, inS, a);
      const E = mix(A, D, 0.63),
        F = mix(B, C, 0.63);
      drawing.face("ash", facing, A, B, F, E);
      drawing.face("dusk", facing, E, F, C, D);
    }
  }
  for (const j of [0, -1]) {
    const a = exterior[0]!.at(j)!,
      b = exterior[1]!.at(j)!;
    const c = interior[1]!.at(j)!,
      d = interior[0]!.at(j)!;
    drawing.face("steel", j === 0 ? inside : out, a, b, c, d);
  }
}

/** @param drawing - One positive capsule reflected by its caller.
 * @param side - Side cheek of that capsule, not the ship's port/starboard identity.
 * @param x - Outer belt's horizontal coordinate in the template.
 * @param base - Outer sill elevation. @param top - Outer header elevation.
 * @remarks The three reference side panes have their own port. Align its
 * four returns to the side wall's true z=1.87…5.345 and y=.935…2.065
 * interval at |x|=7.735 rather than letting the stock twin cheek cover it.
 * The fore return touches the bow collar's aft edge only at the hull. */
export function pairedFlankCollar(
  drawing: Drawing,
  side: -1 | 1,
  x: number,
  base: number,
  top: number,
) {
  const d = pairedBridgeDatum;
  const outer = (j: 0 | 1, y: number): Vec3 => [x, y, j === 0 ? d.sideWindowAftZ : d.openingAftZ];
  const { x: pane, minZ, maxZ, sill, header } = bridgeFlankOutline;
  const inner = (j: 0 | 1, y: number): Vec3 =>
    pairedBridgeDrawingPoint([-side * pane, y, j === 0 ? maxZ : minZ], 1);
  drawing.face("ash", up, outer(0, base), outer(1, base), inner(1, sill), inner(0, sill));
  drawing.face("dusk", down, outer(0, top), inner(0, header), inner(1, header), outer(1, top));
  for (const j of [0, 1] as const)
    drawing.face(
      "steel",
      j === 0 ? bow : aft,
      outer(j, base),
      inner(j, sill),
      inner(j, header),
      outer(j, top),
    );
}
