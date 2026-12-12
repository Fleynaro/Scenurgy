import type { House } from "../parameters";

/** All distances are in asset-frame metres. The shell puts the entrance on +Z. */
export type Side = "left" | "right";

/** A room's clear limits along the corridor and ownership of its rear partition. */
export interface Bay {
  /** Smaller Z, measured at the plaster face inside this room. */
  readonly rear: number;
  /** Larger Z. The frontmost room meets the facade itself. */
  readonly front: number;
  /** An exterior wall needs no additional interior lining at this edge. */
  readonly divider: boolean;
}

/** Shared horizontal reservation, identical at each floor. */
export interface Plan {
  /** Positive distance from centre to each side wall's interior face. */
  readonly x: number;
  /** Half the depth left inside the exterior walls. */
  readonly z: number;
  /** Half the distance between inner partition faces, before door casings. */
  readonly passage: number;
  /** Clear rooms in order from the back towards the front on each side. */
  readonly wings: Readonly<Record<Side, readonly Bay[]>>;
  /** Only a vertical connection needs a shaft. The sign mirrors the whole stair. */
  readonly stair?: {
    /** Sign of X on the occupied side. */
    readonly sign: number;
    /** Signed inner edge of the well. The opposite edge is the side wall. */
    readonly edge: number;
    /** Front edge of the well, where the first and last rises meet the floors. */
    readonly front: number;
    /** Vertical increments per half-flight, including the rise onto its landing. */
    readonly rises: number;
  };
}

/** Match the shell's inward construction depth. The corner is the intersection of two inner faces. */
const wall = 0.24;
/** A shoulder-width path fits between the central balustrade and outside wall in each lane. */
export const lane = 1.15;
/** Fixed going in the 0.25–0.32 m Stage 1 test interval, compact enough for the shallowest lot. */
export const going = 0.27;
/** Casing projection on each wall face, reserved outside the requested hall clearance. */
export const reveal = 0.018;
/** Floor-to-floor height includes a deck deeper than the tallest riser, closing the last step. */
export const deck = 0.21;

/**
 * Distribute only the spare length. On a short wing the minimum room and a framed doorway
 * remain feasible even at maximum bias. Every shared divider belongs to the room in front.
 * @param p - Admitted house dimensions and signed preference for larger front rooms.
 * @param count - Number of rooms on this particular side. Zero leaves an open hall.
 * @param start - Rear limit before any end wall, increasing Z towards the entrance.
 * @param end - Inner face of the front facade.
 * @param byLobby - Reserve another partition to separate this wing from the stair lobby.
 * @returns Ordered, non-overlapping clear spans in local metres.
 */
function bays(p: House, count: number, start: number, end: number, byLobby: boolean): Bay[] {
  if (!count) return [];
  const thickness = p.partitionThickness;
  const available = end - start - thickness * (count - 1 + Number(byLobby));
  // Even the widest 1.20 m door has 175 mm per side for framing and solid wall.
  const minimum = 1.55;
  const spare = available / count - minimum;
  if (spare < 0) throw new RangeError("Insufficient wall length for room apertures");
  let cursor = start;
  return Array.from({ length: count }, (_, i) => {
    const divider = byLobby || i > 0;
    const rear = cursor + (divider ? thickness : 0);
    // Centred scores sum to zero. A 60% bias redistributes the surplus without
    // consuming its entire share from the smallest room. A lone room gets it all.
    const score = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
    const front = i === count - 1 ? end : rear + minimum + spare * (1 + 0.6 * p.roomBias * score);
    cursor = front;
    return { rear, front, divider };
  });
}

/**
 * @param p - Validated local recipe. No facade randomness enters the circulation layout.
 * @returns A full-depth wing opposite an optionally shortened wing and a mirrored U-stair.
 */
export function plan(p: House): Plan {
  const x = p.width / 2 - wall;
  const z = p.depth / 2 - wall;
  // Keep ten centimetres of material beside either entrance jamb even with a narrow hall.
  const passage = Math.max(p.hallWidth, p.doorWidth + 0.2) / 2 + reveal;
  // Two equal flights share one exact half-height landing. Taking the smallest integer
  // with rise <= 190 mm gives 8..11 rises over 2.8..4 m, all above the 150 mm minimum.
  const rises = Math.ceil(p.storeyHeight / (2 * 0.19));
  const sign = p.stairSide === "left" ? -1 : 1;
  const stair =
    p.floors > 1
      ? { sign, edge: sign * (x - 2 * lane), front: -z + lane + (rises - 1) * going, rises }
      : undefined;
  // The stair half-landing and the lobby both have one full lane of turning depth.
  const start = stair ? stair.front + lane : -z;
  const roomCount = p.roomsPerFloor;
  const shortLength = z - start - (stair ? p.partitionThickness : 0);
  // Nearest proportional allocation equalizes typical room depths on unequal runs.
  // A single room uses the uninterrupted run, leaving a generous open entrance area.
  const count =
    roomCount === 1
      ? 0
      : Math.max(1, Math.round((roomCount * shortLength) / (shortLength + 2 * z)));
  const short = bays(p, count, start, z, Boolean(stair));
  const long = bays(p, roomCount - count, -z, z, false);
  const wings = sign < 0 ? { left: short, right: long } : { left: long, right: short };
  return { x, z, passage, wings, ...(stair && { stair }) };
}

/**
 * Reserve only masonry contacts and the stair in the facade algorithm. Wall-local axes
 * can reverse on opposite faces, so return ordered intervals in the common house frame.
 * @param p - The same admitted recipe as the near geometry, at any visual level.
 * @param side - Front/back stations use X. Left/right stations use Z.
 * @returns Unpadded closed spans. The facade owns frame and sill clearances.
 */
export function partitionStops(
  p: House,
  side: Side | "front" | "back",
): readonly (readonly [number, number])[] {
  if (!p.interior) return [];
  const { wings, x, z, passage, stair } = plan(p);
  const t = p.partitionThickness;
  const stops: [number, number][] = [];
  if (side === "left" || side === "right") {
    if (stair && side === p.stairSide) stops.push([-z, stair.front]);
    for (const bay of wings[side]) if (bay.divider) stops.push([bay.rear - t, bay.rear]);
  } else {
    for (const wing of ["left", "right"] as const) {
      const left = wing === "left";
      if (side === "back" && stair && wing === p.stairSide) {
        stops.push(left ? [-x, stair.edge + t] : [stair.edge - t, x]);
      } else if (wings[wing].length) {
        stops.push(left ? [-passage - t, -passage] : [passage, passage + t]);
      }
    }
  }
  return stops;
}
