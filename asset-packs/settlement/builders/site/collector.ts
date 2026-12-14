import type { MotorStation } from "../../site/regions/junction-network";
import { junctionPanels } from "./motor-junction";
import { roadSection } from "../../site/road-profile";
import type { SitePoint } from "./stream";

/** Complete local panel. Ground preparation, visible range and collision use
 * the same metre cuts, not a hidden lane-count flag on a pedestrian strip. */
interface CollectorPanel {
  readonly part: string;
  readonly tint: number;
  readonly points: readonly SitePoint[];
}

/** @param section - Exact commissioned Routes cross-section.
 * @param pitch - Station pitch in metres. @param x - Signed column.
 * @param z - Signed row. @param y - Finished travel and footway height.
 * @param arms - Cardinal bits for actual road neighbours and legal door lips.
 * @param add - Consume a complete counterclockwise panel in station metres.
 *
 * Two longitudinal travel strips share an inlaid divider. The stripe is
 * part of their nominal width and has its own solid faces; no overlay or
 * hidden third surface. The local u axis points right across lanes and v
 * increases along the world axis. Split only the verge at a real transverse
 * crossing, so both lanes continue at full width up to the terminal return.
 * A pedestrian cross street or doorway is still a pedestrian opening.
 */
export function collectorPanels(
  section: MotorStation,
  pitch: number,
  x: number,
  z: number,
  y: number,
  arms: number,
  add: (panel: CollectorPanel) => void,
): void {
  const { axis, first, last, lane, kerb, stripe, tints } = section;
  const along = axis === 0 ? x : z,
    rim = pitch / 2,
    p = roadSection(pitch).pathHalf;
  const lo = along === first && section.dryEnd !== -1 ? -p : -rim,
    hi = along === last && section.dryEnd !== 1 ? p : rim;
  const name = ["street.collector", x, z, ""].join(".");
  const point = (u: number, v: number): SitePoint => (axis === 0 ? [v, y, -u] : [u, y, v]);
  function panel(key: string, tint: number, a: number, b: number, c: number, d: number) {
    const u = Math.min(a, b),
      w = Math.max(a, b),
      v = Math.min(c, d),
      h = Math.max(c, d);
    add({ part: name + key, tint, points: [point(u, v), point(u, h), point(w, h), point(w, v)] });
  }
  if (section.junction) {
    junctionPanels(section, rim, p, arms, panel);
    return;
  }
  const half = stripe / 2;
  for (const sign of [-1, 1]) {
    const side = sign < 0 ? "left" : "right";
    const at = sign * lane,
      edge = sign * (lane + kerb),
      outer = sign * rim;
    // Assign each half of the inlay to its own labelled lane. The
    // full approved width is measurable from those two contiguous panels.
    function travel(start: number, end: number, cut: string) {
      panel("lane." + side + ".divider" + cut, tints.divider, 0, sign * half, start, end);
      panel("lane." + side + cut, tints.road, sign * half, at, start, end);
    }
    if (section.crosswalk) {
      // The winding pedestrian artery already has a right to pass here.
      // Keep the complete approach clear, interrupt the centre inlay and
      // put the two white lines *outside* the public walking interval.
      travel(lo, -p - stripe, ".before");
      travel(p + stripe, hi, ".after");
      panel("crossing." + side + ".entry", tints.paint, 0, at, -p - stripe, -p);
      panel("crossing." + side + ".walk", tints.walk, 0, at, -p, p);
      panel("crossing." + side + ".exit", tints.paint, 0, at, p, p + stripe);
    } else travel(lo, hi, "");
    function margin(id: string, start: number, end: number) {
      if (end <= start) return;
      panel("kerb." + side + "." + id, tints.kerb, at, edge, start, end);
      panel("walk." + side + "." + id, tints.walk, edge, outer, start, end);
    }
    // World arm bits are +Z,+X,-Z,-X. A +X boulevard's right verge is -Z.
    const transverse = axis === 0 ? (sign < 0 ? 0 : 2) : sign < 0 ? 3 : 1;
    if (section.crosswalk || (arms & (1 << transverse)) !== 0) {
      margin("before", lo, -p);
      panel("landing." + side + ".a", tints.walk, at, outer, -p, 0);
      panel("landing." + side + ".b", tints.walk, at, outer, 0, p);
      margin("after", p, hi);
    } else margin("pass", lo, hi);
  }
  // A terminal does not claim another station beyond the surveyed cross
  // street. Close it with a solid return; an axial door, if any, splits it.
  // Only a fresh, jointly verified dry approach may instead retain the
  // complete road profile to its rim. Never draw a strip beyond it.
  for (const sign of [-1, 1]) {
    if (section.dryEnd === sign || along !== (sign < 0 ? first : last)) continue;
    const axial = axis === 0 ? (sign < 0 ? 3 : 1) : sign < 0 ? 2 : 0;
    const cut = sign * p,
      end = sign * rim,
      edge = sign * (p + kerb);
    if ((arms & (1 << axial)) !== 0) {
      panel("walk.cap.left", tints.walk, -rim, -p, cut, end);
      panel("landing.cap.a", tints.walk, -p, 0, cut, end);
      panel("landing.cap.b", tints.walk, 0, p, cut, end);
      panel("walk.cap.right", tints.walk, p, rim, cut, end);
    } else {
      panel("kerb.cap", tints.kerb, -rim, rim, cut, edge);
      panel("walk.cap", tints.walk, -rim, rim, edge, end);
    }
  }
}
