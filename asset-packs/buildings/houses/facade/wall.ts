import type { Draft, Finish, V } from "../draft";
import type { House } from "../parameters";
import { partitionStops } from "../interior";

/** Local vocabulary of the residential provider. Each key describes construction, independent of colour. */
export const facadeTypes = [
  "ExteriorWall",
  "WallPier",
  "Spandrel",
  "Lintel",
  "CladdingCourse",
  "Quoin",
  "CornerPost",
  "TieBeam",
  "TimberBrace",
  "VerticalStud",
  "StringCourse",
  "Window",
  "WindowFrame",
  "Mullion",
  "Transom",
  "WindowPane",
  "WindowSill",
  "WindowCasing",
  "Tracery",
  "WindowPediment",
  "Shutter",
  "BoardedWindow",
  "SunFin",
  "ExteriorDoor",
  "DoorFrame",
  "DoorLeaf",
  "DoorPanel",
  "DoorHinge",
  "DoorHandle",
] as const;

/** Signed wall-local u increases to a viewer's right, y rises and n points out of the house. */
export type Side = "front" | "right" | "back" | "left";

/** A rough opening, in metres relative to the middle of the storey at its finished floor. */
export interface Opening {
  /** A door has no under-window spandrel. */
  readonly door: boolean;
  /** Lower horizontal station, exclusive of adjacent solid wall. */
  readonly lo: number;
  /** Upper horizontal station, exclusive of adjacent solid wall. */
  readonly hi: number;
  /** Height above the walking surface, exactly zero for a door. */
  readonly sill: number;
  /** Upper edge measured from the same datum. */
  readonly head: number;
}

/** Physical thickness from outside face to inside finish, common to walls and interior plan. */
const thickness = 0.24;

/** Wall-local reference frame of one storey. All output positions are asset-local metres. */
export class Wall {
  /** Local ID used by both the wall group and its children. */
  readonly id: string;
  /** Full structural half span. Front and back own the four joints exactly once. */
  readonly half: number;
  /** Distance from the house centre to the finished wall plane. */
  readonly offset: number;
  /** Outside unit normal in X. */
  readonly nx: number;
  /** Outside unit normal in Z. */
  readonly nz: number;
  /** Proper rotation from (+X,+Y,+Z) to (u,y,n), radians about Y. */
  readonly yaw: number;
  /** Lowest station exposed to the street, clipped against any adjoining wing. */
  readonly start: number;
  /** Highest exposed station, using the same clipping convention. */
  readonly end: number;
  /** True for multi-unit blocks where a near recipe needs a coarser pitch to fit the host. */
  readonly compact: boolean;
  /** Upper elevations with a shared address-space budget use one picture window per room. */
  readonly highRise: boolean;

  /**
   * @param d - Request-local construction sink. No World state is mutated.
   * @param p - Validated shape and style controls.
   * @param side - Outward face.
   * @param floor - Zero-based storey.
   */
  constructor(
    readonly d: Draft,
    readonly p: House,
    readonly side: Side,
    readonly floor: number,
  ) {
    this.id = side + ".f" + String(floor);
    // Exact axial normals keep joints coincident. sin(pi) would introduce a small seam at n = 0.
    this.nx = side === "right" ? 1 : side === "left" ? -1 : 0;
    this.nz = side === "front" ? 1 : side === "back" ? -1 : 0;
    this.yaw = Math.atan2(this.nx, this.nz);
    this.offset = (this.nx ? p.width : p.depth) / 2;
    this.half = this.nx ? p.depth / 2 - thickness : p.width / 2;
    // A wing abuts the front end of one flank. Keep the backing wall intact and withhold
    // openings, siding and planted details where the other volume would engulf them.
    const wing = floor === 0 && side === p.annexSide && p.annex !== "none";
    const rear = p.depth * (0.5 - p.annexDepth);
    this.start = wing && this.nx > 0 ? Math.max(-this.half, -rear) : -this.half;
    this.end = wing && this.nx < 0 ? Math.min(this.half, rear) : this.half;
    // A facade budget is shared between elevations. 140 m corresponds to ~45 ordinary bays.
    this.compact = 2 * (p.width + p.depth) * p.floors > 140;
    // Above 240 m of cumulative facade the cost of a repeated trim set would crowd out
    // the physical openings in the host recipe. Keep the street storey fully legible.
    this.highRise = floor > 0 && (p.floors >= 6 || 2 * (p.width + p.depth) * p.floors > 240);
    d.group(this.id, "ExteriorWall", this.at(0, p.storeyHeight / 2, -thickness / 2));
  }

  /**
   * @param u - Horizontal station in the plane.
   * @param y - Height above finished floor.
   * @param n - Outward offset. Negative offsets are recesses.
   * @returns Asset point in metres. u = Y cross n gives a right-handed basis.
   */
  at(u: number, y: number, n: number): V {
    return [
      this.nx * (this.offset + n) + this.nz * u,
      this.p.plinth + this.floor * this.p.storeyHeight + y,
      this.nz * (this.offset + n) - this.nx * u,
    ];
  }

  /**
   * @param parent - Assembly owning this member.
   * @param key - Stable member ID within its assembly.
   * @param type - Semantic role.
   * @param finish - Substance and appearance binding.
   * @param centre - Wall-local (u,y,n) in metres.
   * @param size - Full dimensions along the same axes.
   * @param solid - Request an independent contact box for a structural member.
   */
  panel(
    parent: string,
    key: string,
    type: (typeof facadeTypes)[number],
    finish: Finish,
    centre: V,
    size: V,
    solid = false,
  ): void {
    this.d.box(parent + "." + key, type, finish, this.at(...centre), size, {
      parent,
      rotateY: this.yaw,
      solid,
    });
  }

  /**
   * @param parent - Owning window or structural wall.
   * @param key - Stable member ID.
   * @param type - Semantic role.
   * @param finish - Material binding.
   * @param a - Start in wall-local metres.
   * @param b - End in wall-local metres, in the same vertical plane.
   * @param section - Square section side length in metres.
   */
  diagonal(
    parent: string,
    key: string,
    type: (typeof facadeTypes)[number],
    finish: Finish,
    a: V,
    b: V,
    section: number,
  ): void {
    this.d.beam(parent + "." + key, type, finish, this.at(...a), this.at(...b), section, section, {
      parent,
    });
  }
}

/**
 * @param wall - Exposed span and adjacent interior constraints for one elevation.
 * @param entryX - Signed station before reserving adjacent glazing.
 * @returns Non-overlapping rough openings, sorted left to right. No candidate can straddle a
 * partition, an occupied stair return, a wing abutment or the deployed entrance leaf.
 */
export function openings(wall: Wall, entryX = 0): Opening[] {
  const { p, side, floor, start, end, compact } = wall;
  const entry = side === "front" && (floor === 0 || (floor === 1 && p.balcony > 0));
  const out: Opening[] = [];
  // Interior stops are in world X or Z. u points toward decreasing X at the rear, -Z at right.
  const flip = side === "back" || side === "right";
  const stops = partitionStops(p, side).map(([a, b]) =>
    flip ? ([-b, -a] as const) : ([a, b] as const),
  );
  if (entry) {
    const radius = p.doorWidth / 2,
      centre = floor === 0 ? entryX : 0;
    out.push({ lo: centre - radius, hi: centre + radius, sill: 0, head: 2.25, door: true });
    // Fold the leaf flat onto the positive pier. The setback also clears the casing and handle.
    stops.push([centre - radius - 0.12, centre + radius + (p.interior ? p.doorWidth : 0) + 0.12]);
  }
  // Modern glazing reaches lower toward the floor. Gothic windows gain height at the head.
  // Leave at least 0.3 m above for framing plus a floor edge and 0.24 m below for a sill.
  const contemporary = Math.max(p.modern, p.scifi);
  const sill = 0.98 - 0.32 * p.glazing - 0.42 * contemporary;
  const head = p.storeyHeight - (0.75 - 0.25 * p.glazing - 0.2 * Math.max(p.gothic, contemporary));
  // Pitch varies independently from the glass fraction. A 0.26 m edge reveal keeps two
  // neighbours' extended sills separate even at the maximum requested glazing ratio.
  // On larger blocks increase the nominal pitch with frontage, up to 5.85 m.
  // The room boundaries still override pitch and keep narrow rooms independently glazed.
  const pitch = (compact ? 5.85 : 4.9) - (compact ? 0.4 : 2.55) * p.rhythm;
  const fraction = Math.min(0.9, 0.32 + 0.43 * p.glazing + 0.19 * contemporary);
  /** @param lo - Start of a free run. @param hi - End of the same run, both in local metres. */
  function fill(lo: number, hi: number): void {
    const span = hi - lo;
    // A 0.70 m casement with two 0.26 m outer reveals is the smallest supported bay.
    if (span < 1.22) return;
    const count = wall.highRise ? Math.ceil(span / 8) : Math.max(1, Math.round(span / pitch));
    const step = span / count;
    const width = Math.min(step - 0.52, Math.max(0.7, step * fraction));
    for (let i = 0; i < count; i++) {
      const u = lo + (i + 0.5) * step;
      out.push({ lo: u - width / 2, hi: u + width / 2, sill, head, door: false });
    }
  }
  // Left-to-right complement of the union of blocked intervals. Advancing by max also
  // handles nested restrictions without inventing short disconnected piers between them.
  let cursor = start + 0.2;
  for (const [a, b] of stops.sort(([a], [b]) => a - b)) {
    fill(cursor, Math.min(end - 0.2, a));
    cursor = Math.max(cursor, b);
  }
  fill(cursor, end - 0.2);
  return out.sort((a, b) => a.lo - b.lo);
}
