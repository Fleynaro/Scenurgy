import type { Apartment } from "../parameters";

/** Wall junctions and slab openings are measured in the wing's local XZ plane, in metres. */
type Point = readonly [number, number];

/** Empty rectangle in an upper slab. The four faces of the surrounding walls are outside it. */
export interface Well {
  /** Smaller local X. */ readonly x0: number;
  /** Larger local X. */ readonly x1: number;
  /** Back edge, furthest from the public entrance. */ readonly z0: number;
  /** Lobby edge, also the first and last riser line. */ readonly z1: number;
}

/** All rooms open onto the same private hall. Shared walls belong to the room towards +Z. */
interface Room {
  /** Clear rear limit along the doorway line. */ readonly back: number;
  /** Clear forward limit along the doorway line. */ readonly front: number;
  /** End of the transverse wall in X. Absent when the facade or entrance wall closes the room. */
  readonly divider?: number;
}

/** One unit against the shell, dimensioned at wall centre lines unless noted otherwise. */
export interface Unit {
  /** Local ID within a storey. */ readonly name: string;
  /** Towards negative or positive X. */ readonly sign: -1 | 1;
  /** Wall between public corridor and private hall. */ readonly inner: number;
  /** Wall between the private hall and the rooms. */ readonly outer: number;
  /** Z limits of the inner wall, sorted rear to front. */ readonly publicRun: Point;
  /** Z limits of the outer wall in the same order. */ readonly privateRun: Point;
  /** Entry wall parallel to X for a corner flat. A full-depth flat opens directly to the side. */
  readonly cross?: {
    /** Signed Z along the entry wall. */ readonly z: number;
    /** Outer junction with the shell in X. */ readonly end: number;
  };
  /** Ordered as viewed from the public entrance, furthest room first. */ readonly rooms: readonly Room[];
}

/** The same reservations dimension the slab, the facade clearances and the occupied floor. */
export interface FloorPlan {
  /** Zero-based storey index in one wing. */ readonly level: number;
  /** Cut only the slab under this level. The foundation and roof are continuous. */
  readonly holes: readonly Well[];
  /** Junctions [x,z] on the inside faces of the exterior walls, before window allowances. */
  readonly stops: readonly Point[];
  /** The same well on every floor, including the ground floor. */ readonly stair?: Well;
  /** Independent shaft with its own enclosure and doors. */ readonly lift?: Well;
  /** Disjoint units, each entered from the shared lobby. */ readonly units: readonly Unit[];
}

/** Structural floor thickness. At 220 mm even the tallest 190 mm riser contacts its landing. */
export const deck = 0.22;
/** Casing projection on each face, outside the advertised corridor and lobby width. */
export const reveal = 0.014;
/** Horizontal step depth, within the Stage 1 reference profile of 250–320 mm. */
export const going = 0.27;

/** @param height - Finished floor spacing, 2.8 to 5 m across building families.
 * @returns Number of rises per equal half-flight. Rounding up limits the rise to
 * 190 mm. Eight to fourteen rises per half keep it above 150 mm in the admitted range. */
export function halfRises(height: number): number {
  return Math.ceil(height / (2 * 0.19));
}

/**
 * Intersect a cardinal ray starting on a central axis with the inside face of the shell.
 * A convex outline admits one extreme in each direction, including at polygon vertices.
 * @param outline - Closed by implication, in either winding order.
 * @param axis - Tuple index of the varying coordinate, 0 for X or 1 for Z.
 * @param fixed - Coordinate perpendicular to the ray, in metres.
 * @param sign - Direction along the varying axis.
 * @returns Signed station on the requested side. Rejects lines missing the outline.
 */
export function reach(outline: readonly Point[], axis: 0 | 1, fixed: number, sign: number): number {
  let a = outline.at(-1);
  if (!a) throw new RangeError("Missing apartment perimeter");
  const other = axis === 0 ? 1 : 0;
  let far = -Infinity;
  for (const b of outline) {
    // A parallel edge contributes its endpoints through its non-parallel neighbours.
    // Inclusive bounds retain both adjacent segments at a vertex. Taking max is idempotent.
    const span = b[other] - a[other];
    if (span !== 0) {
      const fraction = (fixed - a[other]) / span;
      if (fraction >= 0 && fraction <= 1)
        far = Math.max(far, sign * (a[axis] + fraction * (b[axis] - a[axis])));
    }
    a = b;
  }
  if (!(far > 0)) throw new RangeError("Apartment partition misses the facade");
  return sign * far;
}

/**
 * Reserve vertical circulation first. Its dimensions never depend on floor taper or the
 * detail level. A cross lobby at Z=0 links the entrance, both shafts and every private hall.
 * @param p - Admitted recipe with this wing's own floor count.
 * @param level - Storey being divided, counted up from the ground.
 * @param outline - Convex inner shell polygon containing the common 17 by 13 m rectangle.
 * @returns Floor reservations. A disabled interior consumes no facade or slab capacity.
 */
export function floorPlan(p: Apartment, level: number, outline: readonly Point[]): FloorPlan {
  const stops: Point[] = [];
  const units: Unit[] = [];
  const holes: Well[] = [];
  if (!p.interior) return { level, stops, units, holes };
  const t = p.partitionThickness;
  const lobby = p.hallWidth / 2 + reveal;
  // Keep 150 mm of wall beside each entrance jamb, also at the narrowest corridor.
  const passage = Math.max(lobby, p.doorWidth / 2 + 0.15);
  const side = p.stairSide === "left" ? -1 : 1;
  const lane = p.stairWidth;

  /** @param sign - Side of the central passage.
   * @param width - Clear X extent. @param depth - Clear Z extent.
   * @returns A hole with a full wall thickness beside the passage and in front of the well. */
  function well(sign: number, width: number, depth: number): Well {
    const mid = sign * (passage + t + width / 2);
    const z1 = -lobby - t;
    const box = { x0: mid - width / 2, x1: mid + width / 2, z0: z1 - depth, z1 };
    if (level > 0) holes.push(box);
    return box;
  }
  // The landing takes the final rise of each flight. Its turning depth equals one lane.
  const stair =
    p.floors > 1 ? well(side, 2 * lane, (halfRises(p.storeyHeight) - 1) * going + lane) : undefined;
  // A square passenger hoistway leaves room for a 1.2 m landing door plus returns.
  const lift = stair && p.elevator ? well(-side, 2.1, 2.1) : undefined;

  /** @param axis - 0 for an X run, 1 for Z. @param fixed - Transverse station.
   * @param sign - Outward direction. @returns Wall end, also reserved against glazing. */
  function stop(axis: 0 | 1, fixed: number, sign: number): number {
    const end = reach(outline, axis, fixed, sign);
    stops.push(axis === 0 ? [end, fixed] : [fixed, end]);
    // Seat the centre line 10 mm inside the facade to close round-off gaps.
    // Even for an oblique joint each corner projects at most hypot(90,10) mm
    // along the exterior normal, less than the thinnest 180 mm outer wall.
    return end + sign * 0.01;
  }

  for (const sign of [-1, 1] as const) {
    // Each side has one full-depth flat or two corner flats. An odd spare flat goes on
    // the side without the stair. Mirroring the stair therefore mirrors the complete layout.
    const split = p.apartmentsPerFloor >= (sign === side ? 4 : 3);
    const shaft = sign === side ? stair : lift;
    for (const end of split ? [-1, 1] : [0]) {
      const name = (sign < 0 ? "west" : "east") + (end < 0 ? "Rear" : end > 0 ? "Front" : "");
      // The flanking wall of the shaft doubles as the public wall of the rear flat.
      const margin = end > 0 || !shaft ? passage : Math.max(Math.abs(shaft.x0), Math.abs(shaft.x1));
      const inner = sign * (margin + t / 2);
      // A private hall accommodates a 1.2 m clear door, two 50 mm jambs and two 100 mm piers.
      const hall = Math.max(1.3, p.openingWidth + 0.3);
      const outer = inner + sign * (t + hall);
      const z = end * (lobby + t / 2);
      const cross = end ? { z, end: stop(0, z, sign) } : undefined;

      /** @param x - Longitudinal wall station.
       * @returns Clear back and front limits, terminating on a cross wall or the shell. */
      function run(x: number): Point {
        return [end > 0 ? lobby + t : stop(1, x, -1), end < 0 ? -lobby - t : stop(1, x, 1)];
      }
      const publicRun = run(inner);
      const privateRun = run(outer);
      // At least 1.6 m of room beyond the hall wall must reach every doorway. For
      // a convex shell the shorter endpoint of each pair bounds the whole strip.
      // Include the inner wall too so the private hall reaches both extreme rooms.
      const probe = outer + sign * (t / 2 + 1.6);
      const rear = Math.max(publicRun[0], privateRun[0], reach(outline, 1, probe, -1));
      const front = Math.min(publicRun[1], privateRun[1], reach(outline, 1, probe, 1));
      const n = p.roomsPerApartment;
      // Preserve a 100 mm pier on each side of the widest framed opening. Centred
      // scores sum to zero, so the bias can move spare depth without losing any.
      const minimum = 1.5;
      const spare = (front - rear - (n - 1) * t) / n - minimum;
      if (spare < 0) throw new RangeError("Insufficient wall for apartment doorways");
      let back = rear;
      const rooms: Room[] = [];
      for (let i = 0; i < n; i++) {
        const score = n === 1 ? 0 : (2 * i) / (n - 1) - 1;
        const next = i === n - 1 ? front : back + minimum + spare * (1 + score * p.roomBias);
        rooms.push({ back, front: next, ...(i > 0 && { divider: stop(0, back - t / 2, sign) }) });
        back = next + t;
      }
      units.push({
        name,
        sign,
        inner,
        outer,
        publicRun,
        privateRun,
        rooms,
        ...(cross && { cross }),
      });
    }
  }
  return { level, units, stops, holes, ...(stair && { stair }), ...(lift && { lift }) };
}
