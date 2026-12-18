import { cross, offset, sub, type Point, type RoutePort } from "../../core/index";
import { clip } from "../../core/clip";
import type { RouteSkin } from "../../core/skin";

/** Installed deck, reserved shoulder clearance and minimum motor width (m). */
export const raisedRailRoadEnvelope = { lane: 3.30, deckHalf: 3.35, safety: 0.25 } as const;

/** Two actual edge lanes and the measured inner reserve on a retained tram arm. */
export interface RaisedRailMotorPartition {
  /** Measured width of each outer lane, m. */ readonly laneWidth: number;
  /** Distance from the guideway datum to either lane centre, m. */ readonly laneCentre: number;
  /** Distance to the inner asphalt edge of either band, m. */ readonly reserve: number;
}

/** @param lanes - Original number of equal wearing strips. @param laneWidth -
 * Metres per strip, excluding outer shoulders.
 * @param inferred - Only the vector-city planner's unrequested lane count
 * under an explicit raised-tram corridor. Never pass this for a specified
 * motor lane profile. @returns A fit only when both outer lanes keep
 * 3.30 m and the 6.70 m slab has 0.25 m clearance on each side. */
export function raisedRailMotorPartition(
  lanes: number, laneWidth: number, inferred = false,
): RaisedRailMotorPartition | undefined {
  if (!Number.isSafeInteger(lanes) || !Number.isFinite(laneWidth) || laneWidth <= 0) return;
  const lane = raisedRailRoadEnvelope.lane;
  const minimum = inferred && laneWidth < lane - 1e-8;
  const width = minimum ? lane : laneWidth;
  // This street has a signed total width, not a signed count of motor
  // lanes. Give any missing width to the outer lanes from the unused
  // centre, never from the signed sidewalks or across the corridor.
  const reserve = minimum ? lanes * laneWidth / 2 - width : (lanes / 2 - 1) * laneWidth;
  if (width < lane - 1e-8 ||
      reserve < raisedRailRoadEnvelope.deckHalf + raisedRailRoadEnvelope.safety - 1e-8) return;
  return { laneWidth: width, laneCentre: reserve + width / 2, reserve };
}

/** @param port - Original motor envelope, in the owner's outward frame.
 * @param partition - Certified band dimensions. @param start - Whether the
 * outward right axis reverses the link's forward right axis. @returns Actual
 * motor sockets with no phantom socket pointing into the track reserve. */
export function motorPorts(port: RoutePort, partition: RaisedRailMotorPartition, start: boolean): RoutePort[] {
  const { laneWidth, laneCentre } = partition;
  return [-1, 1].map((side) => ({
    ...port,
    id: port.id + (side > 0 ? ".motor.forward" : ".motor.reverse"),
    center: offset(port, side * laneCentre * (start ? -1 : 1)),
    width: laneWidth,
    profile: { lanes: 1, laneWidth, shoulder: 0 },
  }));
}

const packed = (p: Point): Point => [Math.fround(p[0]), Math.fround(p[1]), Math.fround(p[2])];

/** Signed inside distance of a convex guideway bay. */
type Cutter = readonly ((v: Point) => number)[];

/** @param points - Convex oriented bay perimeter. @returns Exact affine
 * half-planes, or no bay for folded or inconsistent strip geometry. */
export function bayCutter(points: readonly Point[]): Cutter | undefined {
  let orientation = 0;
  for (let i = 0; i < points.length; i++) {
    const p = points[i], q = points[(i + 1) % points.length], r = points[(i + 2) % points.length];
    if (!p || !q || !r) return;
    const y = cross(sub(q, p), sub(r, q))[1];
    if (Math.abs(y) < 1e-7 || (orientation !== 0 && orientation !== Math.sign(y))) return;
    orientation = Math.sign(y);
  }
  return points.map((p, i) => {
    const vector = sub(points[(i + 1) % points.length] ?? p, p);
    return (v: Point) => orientation * cross(vector, sub(v, p))[1];
  });
}

/** @param a - First native mouth facing out of the hub. @param b - Opposing
 * native mouth. @param knot - The original world rail's middle control
 * point, at the roadway datum. @param ra - Half-width at the first mouth.
 * @param rb - Half-width at the other mouth. @returns Adjacent convex
 * guideway bays following the same quadratic and transverse tangent as
 * World tram stock. Using one chord here clips a piece of an outer lane
 * even at a shallow bend. Keep both exact socket frames at the ends. */
export function guidewayCutters(a: RoutePort, b: RoutePort, knot: Point, ra: number, rb: number) {
  if (a.right[0] * b.right[0] + a.right[2] * b.right[2] > -0.5) return;
  const first: readonly [Point, Point] = [offset(a, ra), offset(a, -ra)];
  const last: readonly [Point, Point] = [offset(b, -rb), offset(b, rb)];
  const count = 16; // Bounds chord error at local mouth radii without rail-level mesh density.
  const cuts: Cutter[] = [];
  let prior = first;
  for (let i = 1; i <= count; i++) {
    const t = i / count, u = 1 - t;
    let next = last;
    if (i !== count) {
      const centre: Point = [
        a.center[0] * u * u + knot[0] * 2 * u * t + b.center[0] * t * t,
        a.center[1] * u * u + knot[1] * 2 * u * t + b.center[1] * t * t,
        a.center[2] * u * u + knot[2] * 2 * u * t + b.center[2] * t * t,
      ];
      const x = (knot[0] - a.center[0]) * u + (b.center[0] - knot[0]) * t;
      const z = (knot[2] - a.center[2]) * u + (b.center[2] - knot[2]) * t;
      const l = Math.hypot(x, z);
      if (l < 1e-7) return;
      const dx = z / l * (ra * u + rb * t), dz = -x / l * (ra * u + rb * t);
      next = [[centre[0] - dx, centre[1], centre[2] - dz],
        [centre[0] + dx, centre[1], centre[2] + dz]];
    }
    const cutter = bayCutter([prior[0], prior[1], next[1], next[0]]);
    if (!cutter) return;
    cuts.push(cutter);
    prior = next;
  }
  return cuts;
}

/** @param fragment - One untouched convex road face. @param cutter -
 * A single adjacent guideway bay. @returns The actual intersection. */
function insideCutter(fragment: readonly Point[], cutter: Cutter) {
  let inside = fragment;
  for (const distance of cutter) {
    if (inside.every(v => distance(v) >= 0)) continue;
    inside = clip(inside, distance);
    if (inside.length < 3) return [];
  }
  return inside;
}

/** @param skin - Native roadway writer. @param id - Stable hub face prefix.
 * @param triangle - One upward original sector. @param cutters -
 * Contiguous convex guideway bays. Carve only actual bay overlaps; leave
 * disjoint road pieces intact to avoid fragment growth around a bend. */
export function channelSector(
  skin: RouteSkin, id: string, triangle: readonly Point[], cutters: readonly Cutter[], fillBed = true,
) {
  const fill = (fragment: readonly Point[], material: "road" | "guideway") => {
    const p = fragment[0];
    if (!p) return;
    for (let i = 2; i < fragment.length; i++) {
      const q = fragment[i - 1], r = fragment[i];
      if (q && r && cross(sub(packed(q), packed(p)), sub(packed(r), packed(p)))[1] > 1e-9)
        skin.tri(id + (material === "road" ? ".apron" : ".guideway"), material, p, q, r, true);
    }
  };
  let remaining: (readonly Point[])[] = [triangle];
  for (const cutter of cutters) {
    const outside: (readonly Point[])[] = [];
    for (const fragment of remaining) {
      const inside = insideCutter(fragment, cutter);
      const first = inside[0];
      if (!first || !inside.some((p, i) => {
        const next = inside[i + 1];
        return next && cross(sub(packed(p), packed(first)), sub(packed(next), packed(first)))[1] > 1e-9;
      })) {
        outside.push(fragment);
        continue;
      }
      if (fillBed) fill(inside, "guideway");
      let rest = fragment;
      for (const distance of cutter) {
        if (rest.every(v => distance(v) >= 0)) continue;
        const exterior = clip(rest, v => -distance(v));
        if (exterior.length >= 3) outside.push(exterior);
        rest = clip(rest, distance);
        if (rest.length < 3) break;
      }
    }
    remaining = outside;
  }
  for (const fragment of remaining) fill(fragment, "road");
}
