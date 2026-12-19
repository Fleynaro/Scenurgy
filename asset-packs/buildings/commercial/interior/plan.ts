import { going, halfRises, reach, reveal, type Well } from "../../apartments/interior/plan";
import type { Point } from "../../apartments/massing";
import type { Commercial } from "../parameters";

export { deck } from "../../apartments/interior/plan";

/** One unit measured along the bank's wall, from the lobby out to the shell. */
interface Room {
  /** Signed Z of the door centre, in metres. */ readonly at: number;
  /** Signed Z of the wall facing the preceding room or lobby. */ readonly cross: number;
  /** Signed X where that transverse wall seats in the outer shell. */ readonly end: number;
}

/** A line of rooms sharing the unobstructed public aisle on their inner side. */
export interface Bank {
  /** Local occurrence, independent of the number of doors in other banks. */
  readonly id: string;
  /** From the aisle into a room, along the X axis. */ readonly side: -1 | 1;
  /** Direction in Z away from the transverse lobby. */ readonly direction: -1 | 1;
  /** Signed X of the common wall centreline. */ readonly x: number;
  /** Signed Z where the common wall seats in the shell. */ readonly end: number;
  /** Rooms ordered from the transverse lobby to the facade. */ readonly rooms: readonly Room[];
}

/** Identical input to slab cutting, wall opening allocation and interior stock. */
export interface FloorPlan {
  /** Zero-based index above grade. */ readonly level: number;
  /** Openings under this floor, empty at ground. */ readonly holes: readonly Well[];
  /** Inner facade junctions, before the thickness allowance. */ readonly stops: readonly Point[];
  /** Each bank owns its room walls and the closing wall beside the cross aisle. */
  readonly banks: readonly Bank[];
  /** Plan limits of the switchback on all occupied floors. */ readonly stair?: Well;
  /** Empty passenger hoistway. Its closed faces belong to the landing. */ readonly lift?: Well;
  /** Court continued to the optional roof light. Its lowest floor is solid. */
  readonly atrium?: Well;
}

/** Design defaults only. A large unpartitioned hall, a counter with a free public
 * floor, two opposed frontages, private suites and a reception below suites all
 * use the same bank construction. A supplied layout always takes precedence. */
const program = {
  office: "paired",
  bank: "arcade",
  mall: "paired",
  shop: "arcade",
  hotel: "mixed",
  civic: "mixed",
  museum: "paired",
  market: "open",
  station: "arcade",
  library: "paired",
  exhibition: "open",
  theatre: "open",
  laboratory: "suites",
  sports: "open",
  // Keep the existing paired room banks for these public uses.
  clinic: "paired",
  community: "paired",
} as const satisfies Record<Commercial["purpose"], Exclude<Commercial["plan"], "auto">>;

/** Minimum common inscribed rectangle in metres. The massing pass can reserve
 * a larger one when even the smallest moving storey has spare space. */
const minimum = { width: 22, depth: 18 };

/**
 * Reserve vertical openings before cutting rooms. All positions use the same
 * circulation frame and the same guaranteed rectangle, never a per-floor extent.
 * @param p - Local tower dimensions, including its own terminal floor.
 * @param level - Floor index, with a continuous foundation at zero.
 * @param outline - Convex inner facade, XZ metres, in either winding order.
 * @param common - Centred full spans inside every outline of the stack.
 * @returns Storey-local horizontal reservations. Reject an invalid common
 * rectangle or a bank too short to seat each requested door and its frame.
 */
export function floorPlan(
  p: Commercial,
  level: number,
  outline: readonly Point[],
  common = minimum,
): FloorPlan {
  const stops: Point[] = [];
  const holes: Well[] = [];
  const banks: Bank[] = [];
  if (!p.interior) return { level, holes, stops, banks };
  if (!(common.width >= minimum.width && common.depth >= minimum.depth))
    throw new RangeError("Insufficient commercial circulation area");

  const t = p.partitionThickness;
  // Keep the 14 mm casing relief of the shared door stock entirely outside
  // each advertised clear aisle. The lift seam sits inside the wall thickness.
  const aisle = p.hallWidth / 2 + reveal;
  const side = p.stairSide === "left" ? -1 : 1;
  const stacked = p.floors > 1;
  // The court starts at 2.5 m square. On each flank reserve 8 m for a 100 mm
  // guard, 1.15 m gallery, two shaft walls, two flights, a 1.25 m rear aisle,
  // a door wall with casing and 1.6 m inside the room. Even the widest stock
  // uses only 7.754 m. The rear bypass stays 1.5 m deep before the guard.
  const half = 1.25 + p.atriumSize * (common.width / 2 - 8 - 1.25);
  const front = -p.hallWidth / 2 - 0.2;
  const back = front - 2.5;
  const atrium =
    stacked && p.atrium
      ? {
          x0: -half,
          x1: half,
          z0: back - p.atriumSize * (common.depth / 2 - 1.5 + back),
          z1: front,
        }
      : undefined;

  /** @param sign - Side of the central court.
   * @param width - Clear X span of one well.
   * @param depth - Depth including any half landing.
   * @returns A rectangle measured to inside wall faces. Separate X intervals
   * let the slab sweep cut every opening in one pass without accidental bridges. */
  function well(sign: number, width: number, depth: number): Well {
    const inner = atrium ? half + 0.1 + 1.15 : aisle;
    const x = sign * (inner + t + width / 2);
    const z1 = -aisle - t;
    return { x0: x - width / 2, x1: x + width / 2, z0: z1 - depth, z1 };
  }
  // Each landing supplies the final rise. A half landing is one lane deep
  // so a walker can turn between the two lanes at constant elevation.
  const stair = stacked
    ? well(side, 2 * p.stairWidth, (halfRises(p.storeyHeight) - 1) * going + p.stairWidth)
    : undefined;
  // The shared 2.1 m passenger hoistway has room for a pair of guides
  // outside a clear 1.6 m square. It supplies no navigable route.
  const lift = stacked && p.elevator ? well(-side, 2.1, 2.1) : undefined;
  if (level > 0) for (const hole of [stair, lift, atrium]) if (hole) holes.push(hole);

  /** @param axis - 0 along X, 1 along Z.
   * @param fixed - Signed coordinate on the other axis.
   * @param sign - Outward sense of the ray.
   * @returns Wall centreline end 10 mm into the shell. At a bevel the maximum
   * normal projection is hypot(90,10) mm, below the thinnest 180 mm skin.
   * Window exclusion uses the exact intersection before that seating allowance. */
  function stop(axis: 0 | 1, fixed: number, sign: number): number {
    const end = reach(outline, axis, fixed, sign);
    stops.push(axis === 0 ? [end, fixed] : [fixed, end]);
    return end + sign * 0.01;
  }

  const plan = p.plan === "auto" ? program[p.purpose] : p.plan;
  // A one-bank arcade mirrors with the stair. Mixed use keeps an uninterrupted
  // public floor at street level and adds the rear pair above reception.
  const occupied = plan !== "open" && (plan !== "mixed" || level > 0);
  if (occupied)
    for (const flank of [-1, 1] as const) {
      if (plan === "arcade" && flank !== side) continue;
      for (const direction of [1, -1] as const) {
        if (direction < 0 && plan !== "suites" && plan !== "mixed") continue;
        const id = (flank < 0 ? "west" : "east") + (direction > 0 ? "Front" : "Rear");
        // The access aisle for the rear bank runs OUTSIDE the shafts. Even an
        // absent lift must leave a path around the optional court and its guard.
        const shaft = flank === side ? stair : lift;
        const obstacle = shaft
          ? Math.max(Math.abs(shaft.x0), Math.abs(shaft.x1)) + t
          : atrium
            ? half + 0.1
            : 0;
        const margin = direction > 0 ? aisle : Math.max(aisle, obstacle + 1.25 + reveal);
        const x = flank * (margin + t / 2);
        const end = stop(1, x, direction);

        // Intersect three chords. The shortest protects a whole doorway strip
        // from 0.95 m in the aisle to 1.6 m inside the rooms by convexity, even
        // on a strongly oblique facade. Keep the jamb and divider inside it.
        const limit = Math.min(
          direction * reach(outline, 1, flank * (margin - 0.95), direction),
          direction * reach(outline, 1, flank * (margin + t + 1.6), direction),
          direction * end - 0.01,
        );
        const count = p.roomsPerWing;
        // Two 50 mm jambs and two 50 mm pier returns leave 200 mm outside the
        // clear opening. A small door still gets 1.7 m of usable frontage.
        const shortest = Math.max(1.7, p.openingWidth + 0.2);
        let cursor = aisle + t;
        const spare = (limit - cursor - (count - 1) * t) / count - shortest;
        if (spare < 0) throw new RangeError("Insufficient frontage for commercial rooms");
        const rooms: Room[] = [];
        for (let i = 0; i < count; i++) {
          // Scores range from -1 to +1 and sum to zero. Bias redistributes
          // spare span without altering total length or the minimum clearances.
          const score = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
          const next =
            i === count - 1 ? limit : cursor + shortest + spare * (1 + score * p.roomBias);
          const cross = direction * (cursor - t / 2);
          rooms.push({ at: (direction * (cursor + next)) / 2, cross, end: stop(0, cross, flank) });
          cursor = next + t;
        }
        banks.push({ id, side: flank, direction, x, end, rooms });
      }
    }
  return {
    level,
    holes,
    stops,
    banks,
    ...(stair && { stair }),
    ...(lift && { lift }),
    ...(atrium && { atrium }),
  };
}
