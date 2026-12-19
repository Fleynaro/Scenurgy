import type { Vec3 } from "@scenurgy/contracts";
import {
  bridgeFlankOutline,
  bridgeVisorOutline,
} from "../../../levels/venator/replacement-bridge/shell";
import { aft, bow, down, inside, out, up } from "../cruiser/mesh";
import { pairedBridgeDatum, pairedBridgeDrawingPoint } from "./mounts";
import type { Skin } from "./skin";

import { visorFairingFaces, type PodRim } from "./pod-nose";

type Drawing = Pick<Skin, "face">;

/** @param drawing - One positive-half capsule; its caller mirrors the hull.
 * @param low - Sculpted outer sill, contour ordered right to left.
 * @param high - Corresponding sculpted header at the top of the aperture.
 * @remarks Replace the cut bow belt with four metal returns surrounding the
 * actual surveyed trapezoidal panes. The root panel also supplies its own
 * mullions and recessed panes, so no transparent cover remains ahead of it.
 * The rails share the exact outer room contour even under the ship sliders. */
export function pairedVisorCollar(drawing: Drawing, low: PodRim, high: PodRim) {
  const outline = bridgeVisorOutline();
  const raw = [outline.sill, outline.header];
  const exterior = [low, high];
  const interior = raw.map((path) => path.map((p) => pairedBridgeDrawingPoint(p, 1)));
  for (const [j, outer] of exterior.entries()) {
    const inner = interior[j]!;
    // Keep the broad ledge exactly planar. Ear clipping still follows its
    // real shoulder and window corners, but an arbitrary triangle fan must
    // not interpolate the ~0.77 m height drop across that broad band. That
    // used to show a false ridge above the end mullion at grazing angles.
    const level: PodRim = inner.map(([x, , z]) => [x, outer[0]![1], z]);
    const facing = j === 0 ? up : down;
    for (const [a, b, c] of visorFairingFaces(outer, level))
      drawing.face(j === 0 ? "slate" : "dusk", facing, a, b, c);
    // Take up the real height difference exactly at the matching pressure
    // opening as a continuous, narrow lip. It never projects into a pane.
    for (let k = 1; k < inner.length; k++) {
      const a = inner[k - 1]!,
        b = inner[k]!;
      const axis: Vec3 = [b[2] - a[2], 0, a[0] - b[0]];
      drawing.face("steel", axis, level[k - 1]!, level[k]!, b, a);
    }
  }
  for (const j of [0, -1]) {
    const a = exterior[0]!.at(j)!,
      b = exterior[1]!.at(j)!,
      c = interior[1]!.at(j)!,
      d = interior[0]!.at(j)!;
    const cEnd: Vec3 = [c[0], b[1], c[2]],
      dEnd: Vec3 = [d[0], a[1], d[2]];
    const axis = j === 0 ? inside : out;
    // The end cheek runs from the planar outer rims to both stepped lip
    // ends. Triangulate at those junctions instead of spanning the old
    // diagonal, which otherwise leaves acute holes beside the windows.
    drawing.face("steel", axis, a, b, cEnd);
    drawing.face("steel", axis, a, cEnd, c);
    drawing.face("steel", axis, a, c, d);
    drawing.face("steel", axis, a, d, dEnd);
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
