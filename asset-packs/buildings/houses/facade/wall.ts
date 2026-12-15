import type { Draft, Finish, V } from "../draft";
import type { House } from "../parameters";
import { wallSpan, wallThickness, type Side } from "./schedule";

export { openings } from "./schedule";
export type { Opening, Side } from "./schedule";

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
    const { half, start, end, compact, highRise } = wallSpan(p, side, floor);
    this.half = half;
    this.start = start;
    this.end = end;
    this.compact = compact;
    this.highRise = highRise;
    d.group(this.id, "ExteriorWall", this.at(0, p.storeyHeight / 2, -wallThickness / 2));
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
