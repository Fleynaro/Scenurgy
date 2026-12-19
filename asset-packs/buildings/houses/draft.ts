import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";

/** Right-handed asset metres, +Y up, +Z facing the street. */
export type V = Vec3;
/** Roles are separate from the resolved physical substances and inspection palette. */
export const finishes = [
  "wall",
  "wood",
  "beam",
  "stone",
  "trim",
  "glass",
  "metal",
  "roof",
  "dark",
  "light",
  "accent",
  "worn",
  "plaster",
  "floor",
  "tile",
  "rail",
  "panel",
  "brick",
  "mortar",
] as const;
/** Every rendered surface is assigned a role at the moment it is constructed. */
export type Finish = (typeof finishes)[number];
/** Options for a single solid in asset coordinates. Rotations act around its centre. */
export interface Options {
  /** Local semantic assembly, house if omitted. */ readonly parent?: string;
  /** True for structural contact, false for relief and visual finishes. */ readonly solid?: boolean;
  /** Right-handed pitch about X, radians, applied first. */ readonly rotateX?: number;
  /** Slope about Z, radians, after pitch. */ readonly rotateZ?: number;
  /** Final yaw about Y in radians, including for the side elevations. */ readonly rotateY?: number;
}
/** A single piece of stock or an oriented planar patch. No engine objects or mesh buffers. */
export interface Shape {
  /** Several pieces may belong to the same labelled feature. */ readonly id: string;
  /** Unqualified registered local type. */ readonly type: string;
  /** Appearance and substance role. */ readonly finish: Finish;
  /** Centre of stock or vertex average of a convex panel. */ readonly center: V;
  /** Full local box extents, zero for a surface. */ readonly size: V;
  /** Parent, contact and pose flags. */ readonly options: Options;
  /** Ordered planar polygon in the asset frame, absent for solid stock. */ readonly points?: readonly V[];
  /** A direction in the exterior half-space, used to correct winding. */ readonly outward?: V;
}
/** Occupancy of a sealed opening, independent of finish, architecture and seed. */
export type WindowUse =
  | "residential"
  | "residential-private"
  | "office"
  | "retail"
  | "service"
  | "hotel"
  | "civic"
  | "sacred"
  | "landing"
  | "dining"
  | "counter";

/** Parent centres are absolute until serialisation, so a child can be dimensioned
 * directly against a storey datum even when nested under a window and a sash. */
interface Group {
  /** Registered assembly class. */ readonly type: string;
  /** Asset-space reference origin. */ readonly position: V;
  /** Construction owner. */ readonly parent: string;
  /** Optional local override for shared-use buildings (e.g. a stairwell). */
  readonly windowUse?: WindowUse;
}

/** One transient, deterministic construction pass. No state survives the worker job. */
export class Draft {
  /** Construction order is deliberately independent of material batching. */
  readonly shapes: Shape[] = [];
  readonly galleryControls: MechanismControl[] = [];
  /** Assemblies do not consume geometry, hit ranges or GPU draws. */
  readonly groups = new Map<string, Group>();
  /** @param level - 0 near, 1 medium or 2 far. @param seed - Feature-local unsigned variation key. */
  constructor(
    readonly level: number,
    private readonly seed = 0,
    readonly interactive = false,
    /** Neighborhood projection: material joints on a continuous shell.
     * Do not confuse this with a lower distance or inspection tier. */
    readonly sheetCourses = false,
  ) {}

  /** @param id - Stable feature path and purpose, independent of tessellation.
   * @returns Uniform-looking deterministic fraction in [0,1). FNV-1a followed by
   * an avalanche mixes adjacent suffixes without coupling neighbouring decisions. */
  random(id: string): number {
    let h = 2166136261 ^ this.seed;
    for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
    h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
    h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  /** @param id - Unique assembly. @param type - Semantic class. @param position - Asset origin.
   * @param parent - Next enclosing assembly. Duplicate owners would make optical hits ambiguous.
   * @param windowUse - Occupancy override shared by all lights of a sash, never a style. */
  group(id: string, type: string, position: V, parent = "house", windowUse?: WindowUse) {
    if (this.groups.has(id)) throw Error("Duplicate house assembly " + id);
    this.groups.set(id, { type, position, parent, ...(windowUse ? { windowUse } : {}) });
  }
  /** @param id - Addressable feature. @param type - Semantic type. @param finish - Surface role.
   * @param center - Asset metres. @param size - Full local extents.
   * @param options - Optional rotation, contact and grouping. Reject collapsed geometry at source. */
  box(id: string, type: string, finish: Finish, center: V, size: V, options: Options = {}) {
    if (size.some((n) => !(n > 0 && Number.isFinite(n))))
      throw Error("Degenerate house stock " + id);
    this.shapes.push({ id, type, finish, center, size, options });
  }
  /** @param id - Semantic key. @param type - Semantic type. @param finish - Material role.
   * @param from - Start of centre line. @param to - End of centre line.
   * @param width - Section height in its vertical plane. @param depth - Horizontal section breadth.
   * @param options - Contact and group. The endpoints set slope and yaw.
   * Align +X to the rise over the horizontal run, then yaw towards +Z. A positive
   * right-handed Y rotation takes X towards negative Z, hence the minus sign. */
  beam(
    id: string,
    type: string,
    finish: Finish,
    from: V,
    to: V,
    width: number,
    depth: number,
    options: Options = {},
  ) {
    const x = to[0] - from[0],
      y = to[1] - from[1],
      z = to[2] - from[2],
      run = Math.hypot(x, z);
    this.box(
      id,
      type,
      finish,
      [from[0] + x / 2, from[1] + y / 2, from[2] + z / 2],
      [Math.hypot(run, y), width, depth],
      { ...options, rotateZ: Math.atan2(y, run), rotateY: run === 0 ? 0 : Math.atan2(-z, x) },
    );
  }
  /** @param id - Feature owner. @param type - Semantic type. @param finish - Surface role.
   * @param outward - Direction selecting the visible side. @param points - Ordered convex boundary.
   * @param options - Parent metadata. A sheet has no box volume for contact. */
  face(
    id: string,
    type: string,
    finish: Finish,
    outward: V,
    points: readonly V[],
    options: Options = {},
  ) {
    if (points.length < 3 || options.solid) throw Error("Expected non-solid polygon " + id);
    const center = points.reduce<V>((a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], [0, 0, 0]);
    const n = points.length;
    this.shapes.push({
      id,
      type,
      finish,
      center: [center[0] / n, center[1] / n, center[2] / n],
      size: [0, 0, 0],
      options,
      outward,
      points,
    });
  }
}
