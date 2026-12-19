import { pavedTop, type Footway } from "./footway";
import type { Point } from "../core/index";
import type { RouteSkin } from "../core/skin";
import { roadSection, type RoadSettings } from "./section";

export type TurnEnd = "start" | "end";
/** A signed lateral lack of road-room, not an extra node in the graph.
 * The string form keeps existing centred turning stock and serial recipes. */
export type TurnHead = TurnEnd | Readonly<{ end: TurnEnd; lateral: number }>;
/** Maximum bulb translation in metres; both sides still flare from 9–11 m streets. */
export const turnHeadLateralMax = 2.4;
/** @param head - Either existing centred stock or an independently certified flank.
 * @returns The original start/end identity of the unchanged approach. */
export const turnHeadEnd = (head: TurnHead): TurnEnd => typeof head === "string" ? head : head.end;

const nose = 5.8;
const radius = 6.2;
const arc = 12;

/** @param half - Motor surface from the centre through shoulder.
 * @param walk - Cross-section's existing footway width, including kerb.
 * @param lateral - Signed bulb centre displacement from the outward axis.
 * The 6.2 m turning radius never shrinks and the socket does not move.
 * @returns Two rings in metres. Omit the mouth edge: it shares two native
 * road and sidewalk edges, with no overlap or step. */
export function turningRings(half: number, walk: number, lateral = 0) {
  if (!Number.isFinite(lateral) || Math.abs(lateral) > Math.max(0, Math.min(radius - half, turnHeadLateralMax)))
    throw new RangeError("Turn bulb does not leave both flanks open");
  function ring(extra: number) {
    const n = radius + extra;
    const side = half + extra;
    // Translate the semicircle intact, then meet the original clipped street
    // edges with a splayed throat. The original turn's lead-in at z=0.9
    // follows the same centre displacement ramp as the rest of the throat.
    const throat = lateral * 0.9 / nose;
    const rows = [{ x: -side, z: 0 }, { x: -side - 0.16 + throat, z: 0.9 }];
    for (let i = 0; i <= arc; i++) {
      const a = Math.PI * i / arc;
      rows.push({ x: lateral - n * Math.cos(a), z: nose + n * Math.sin(a) });
    }
    return rows.concat({ x: side + 0.16 + throat, z: 0.9 }, { x: side, z: 0 });
  }
  return { inner: ring(0), outer: ring(walk), centre: { x: lateral, z: nose } };
}

/** @param skin - Native road materials and collision mesh.
 * @param id - Street section key. @param origin - Actual terminal port centre.
 * @param head - Travel direction and optional independently certified lateral berth.
 * @param paving - Unchanged two-way approach cross-section.
 * @param footway - Optional flush edging following the full turn fan.
 * @returns A local passenger-car turning apron, never a new network arm.
 * Road contact stays level; the existing two footways continue around
 * an uninterrupted raised kerb. No markings, lamp sockets or spawn lanes. */
export function addTurnHead(
  skin: RouteSkin, id: string, origin: Point, head: TurnHead, paving: RoadSettings, footway?: Footway,
) {
  const { half } = roadSection(paving);
  const w = paving.walkLeft;
  if (w < 1 || w !== paving.walkRight || half >= radius || paving.curb !== 0.15)
    throw new RangeError("Turn head needs matched level sidewalks on a local road");
  const end = turnHeadEnd(head);
  const { inner, outer, centre } = turningRings(half, w, typeof head === "string" ? 0 : head.lateral);
  const sign = end === "end" ? 1 : -1;
  const xyz = (p: { x: number; z: number }, y: number): Point =>
    [origin[0] + sign * p.x, origin[1] + y, origin[2] + sign * p.z];
  const mid = xyz(centre, 0);
  const point = id + ".turn-head." + end;
  // Close the motor fan at the socket; only the sidewalk ring stays open
  // there. Omitting this wedge leaves the apparent seam non-driveable.
  const left = inner[0], right = inner.at(-1);
  if (!left || !right) throw Error("Incomplete terminal mouth");
  skin.tri(point + ".carriageway", "road", xyz(right, 0), xyz(left, 0), mid, true);
  for (let i = 1; i < inner.length; i++) {
    const a = inner[i - 1], b = inner[i], c = outer[i], d = outer[i - 1];
    if (!a || !b || !c || !d) throw Error("Incomplete terminal course");
    const lo = xyz(a, 0), hi = xyz(b, 0), step = xyz(a, paving.curb), next = xyz(b, paving.curb);
    const A = xyz(d, paving.curb), B = xyz(c, paving.curb);
    skin.tri(point + ".carriageway", "road", lo, hi, mid, true);
    if (footway) {
      skin.contactQuad(A, B, next, step);
      pavedTop(skin, point + ".footway", footway, step, A, B, next);
    } else skin.quad(point + ".footway", "walk", A, B, next, step, true);
    skin.quad(point + ".kerb", "kerb", lo, hi, next, step, true);
    skin.quad(point + ".fascia", "base", xyz(d, -paving.thickness), A, B, xyz(c, -paving.thickness), true);
  }
}
