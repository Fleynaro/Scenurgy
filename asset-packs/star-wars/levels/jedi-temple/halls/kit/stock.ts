import type {
  AssetPart,
  SurfaceSlot,
  SurfaceRange,
  GalleryMesh,
  GallerySurfaceMap,
  AttachmentPort,
  SupportPort,
  LocalPose,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { HallControls, HallDetail } from "../controls";
import { symbol, local, substrates, type Coat, type Role } from "../identity";
import { coatings } from "./surfaces";

export const sides = [-1, 1] as const;
export const tau = 2 * Math.PI;
const root: Vec3 = [0, 0, 0];
/** A two-sided optical facet may have no collision, provide the exact
 * boundary or be a collision-only, LOD-invariant envelope of a turned ornament. */
type Layer = "skin" | "solid" | "proxy";
type Range = SurfaceRange & { part: string };
/** Public input to the profile lathe: height above the local base, radius. */
export type Ring = readonly [number, number];
/** Compute one flat normal with winding inherited from the supplied contour. */
function normal(a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const u = b[0] - a[0],
    v = b[1] - a[1],
    w = b[2] - a[2],
    x = c[0] - a[0],
    y = c[1] - a[1],
    z = c[2] - a[2];
  const i = v * z - w * y,
    j = w * x - u * z,
    k = u * y - v * x,
    n = Math.hypot(i, j, k);
  if (!(n > 1e-10)) throw RangeError("Degenerate Temple facet");
  return [i / n, j / n, k / n];
}
/** One typed array set per finish and inspection layer, not per shelf/step. */
class Batch {
  readonly xyz: number[] = [];
  readonly normals: number[] = [];
  readonly indices: number[] = [];
  readonly ranges: Range[] = [];
  constructor(
    readonly coat: Coat,
    readonly peel: boolean,
  ) {}
  /** Adjacent triangles belonging to the same station can share a single hit range. */
  write(id: string, slot: SurfaceSlot["id"], a: Vec3, b: Vec3, c: Vec3, d?: Vec3) {
    const j = this.xyz.length / 3,
      n = normal(a, b, c),
      prev = this.ranges.at(-1),
      count = d ? 6 : 3;
    if (prev?.slot === slot)
      this.ranges[this.ranges.length - 1] = { ...prev, indexCount: prev.indexCount + count };
    else this.ranges.push({ slot, part: id, firstIndex: this.indices.length, indexCount: count });
    this.xyz.push(...a, ...b, ...c);
    this.normals.push(...n, ...n, ...n);
    this.indices.push(j, j + 1, j + 2);
    if (d) {
      this.xyz.push(...d);
      this.normals.push(...n);
      this.indices.push(j, j + 2, j + 3);
    }
  }
}
/** A room-scoped stock ledger. No mutable caches cross gallery jobs. */
export class Stock {
  readonly parts: AssetPart[] = [];
  readonly slots: SurfaceSlot[] = [];
  readonly contact: number[] = [];
  readonly attachments: AttachmentPort[] = [];
  readonly supports: SupportPort[] = [];
  readonly names = new Set<string>();
  readonly room: Piece;
  /** Optional local chart for a continuous woven floor. Other rooms carry no texture cost. */
  carpetChart?: (xyz: Float32Array) => GallerySurfaceMap;
  private readonly batches = new Map<string, Batch>();
  constructor(
    readonly c: HallControls,
    readonly lod: HallDetail,
  ) {
    this.room = new Piece(this, "hall", "hall", root, 0, false);
  }
  /** Append the same logical face to the requested streams. No contact
   * triangulation is ever reconstructed from an inspection cutaway. */
  face(p: Piece, coat: Coat, a: Vec3, b: Vec3, c: Vec3, d?: Vec3, layer: Layer = "skin") {
    if (layer !== "skin") {
      this.contact.push(...a, ...b, ...c);
      if (d) this.contact.push(...a, ...c, ...d);
      if (layer === "proxy") return;
    }
    const drawKey = (p.peel ? "outside." : "inside.") + coat;
    let batch = this.batches.get(drawKey);
    if (!batch) {
      batch = new Batch(coat, p.peel);
      this.batches.set(drawKey, batch);
    }
    let slot = p.faces.get(coat);
    if (!slot) {
      slot = local(p.id + "." + coat);
      p.faces.set(coat, slot);
      this.slots.push({
        id: slot,
        part: local(p.id),
        substance: symbol("substance." + substrates[coat]),
        appearance: symbol("finish." + coat),
        optical:
          coat === "glass"
            ? { kind: "transmissive", transmittance: 1 - this.c.opacity }
            : { kind: "opaque" },
      });
    }
    batch.write(p.id, slot, a, b, c, d);
  }
  /** Allocate only the requested resident LOD. A cutaway selects whole
   * draws; the intact geometry returned for checking is the same storage. */
  meshes() {
    const complete: GalleryMesh[] = [],
      meshes: GalleryMesh[] = [];
    const apply = coatings(this.c, this.lod);
    for (const b of this.batches.values()) {
      const positions = new Float32Array(b.xyz),
        normals = new Float32Array(b.normals);
      const mesh: GalleryMesh = {
        part: "hall",
        positions,
        normals,
        material: symbol("finish." + b.coat),
        indices: b.xyz.length > 65535 * 3 ? new Uint32Array(b.indices) : new Uint16Array(b.indices),
        surfaces: b.ranges,
        ...apply(b.coat, positions, normals),
        ...(this.carpetChart && b.coat === "carpet"
          ? { surfaceMap: this.carpetChart(positions) }
          : {}),
      };
      if (!this.c.cutaway || !b.peel) meshes.push(mesh);
      complete.push(mesh);
    }
    return { complete, meshes };
  }
}

/** Each piece owns a named SDK transform. +Z faces into the room for wall
 * fixtures; positive yaw swings +Z toward +X. World positions are baked
 * once, but the construction tree deliberately retains child-local poses. */
export class Piece {
  private readonly co: number;
  private readonly si: number;
  readonly faces = new Map<Coat, SurfaceSlot["id"]>();
  readonly at: Vec3;
  readonly yaw: number;
  constructor(
    readonly w: Stock,
    readonly id: string,
    role: Role,
    offset: Vec3,
    angle: number,
    readonly peel: boolean,
    parent?: Piece,
  ) {
    if (w.names.has(id)) throw RangeError("Duplicate Temple instance: " + id);
    w.names.add(id);
    const pose: LocalPose = {
      position: offset,
      rotation: [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)],
    };
    w.parts.push({
      id: local(id),
      type: symbol("part." + role),
      pose,
      ...(parent ? { parent: local(parent.id) } : {}),
    });
    this.at = parent ? parent.point(offset) : offset;
    this.yaw = (parent?.yaw ?? 0) + angle;
    this.co = Math.cos(this.yaw);
    this.si = Math.sin(this.yaw);
  }
  /** Child keys count bays from the entry, never from the number of mesh faces. */
  child(key: string, role: Role, offset: Vec3 = root, yaw = 0, peel = this.peel) {
    return new Piece(this.w, this.id + "." + key, role, offset, yaw, peel, this);
  }
  /** Physical bearing is defined at the base of a floor fixture. The host's
   * receiving seat and the corresponding foot share a 0.1 mm tolerance.
   * The load is a game-side support requirement, not engineering certification. */
  mount(key: string, role: Role, offset: Vec3, yaw = 0, load = 1200) {
    const p = this.child(key, role, offset, yaw);
    const pair = { version: 1, contract: symbol("floorSeat"), required: true, tolerance: 0.0001 };
    this.w.supports.push(
      {
        ...pair,
        id: local(p.id + ".host"),
        part: local(this.id),
        mode: "supports",
        loadNewtons: load,
        pose: { position: offset, rotation: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] },
      },
      {
        ...pair,
        id: local(p.id + ".foot"),
        part: local(p.id),
        mode: "requiresSupport",
        loadNewtons: load,
        pose: { position: root, rotation: [0, 0, 0, 1] },
      },
    );
    return p;
  }
  /** Local right-handed XYZ metres to the common, floor-centred room frame. */
  point([x, y, z]: Vec3): Vec3 {
    return [
      this.at[0] + this.co * x + this.si * z,
      this.at[1] + y,
      this.at[2] - this.si * x + this.co * z,
    ];
  }
  /** Callers supply a nondegenerate, convex triangle or quad. */
  face(coat: Coat, a: Vec3, b: Vec3, c: Vec3, d?: Vec3, layer: Layer = "skin") {
    this.w.face(
      this,
      coat,
      this.point(a),
      this.point(b),
      this.point(c),
      d ? this.point(d) : undefined,
      layer,
    );
  }
  /** Opposite faces have opposite winding; use endpoints to share exact
   * floor and lintel breakpoints between independently sized components. */
  box(
    coat: Coat,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    layer: Layer = "skin",
  ) {
    if (!(x0 < x1 && y0 < y1 && z0 < z1)) throw RangeError("Invalid Temple solid: " + this.id);
    const a: Vec3 = [x0, y0, z0],
      b: Vec3 = [x1, y0, z0],
      c: Vec3 = [x1, y1, z0],
      d: Vec3 = [x0, y1, z0],
      e: Vec3 = [x0, y0, z1],
      f: Vec3 = [x1, y0, z1],
      g: Vec3 = [x1, y1, z1],
      h: Vec3 = [x0, y1, z1];
    this.face(coat, e, f, g, h, layer);
    this.face(coat, b, a, d, c, layer);
    this.face(coat, a, e, h, d, layer);
    this.face(coat, f, b, c, g, layer);
    this.face(coat, d, h, g, c, layer);
    this.face(coat, a, b, f, e, layer);
  }
  /** Flat decorative overlay in the XY plane. No sidewalls hidden in plaster. */
  rect(coat: Coat, x0: number, x1: number, y0: number, y1: number, z: number) {
    this.face(coat, [x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]);
  }
  /** A horizontal inset on a walking surface. Inlays deliberately stop
   * short of seam boundaries and add no physical bumps to the floor. */
  tile(coat: Coat, x0: number, x1: number, z0: number, z1: number, y = 0.004) {
    this.face(coat, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0]);
  }
  /** Revolve the supplied Y/radius profile around local Y. The X radius
   * may be stretched for ovoid statuary and rounded desk corners. Slanted
   * collars use a plane through the column, not a helical open seam. */
  turn(
    coat: Coat,
    rings: readonly Ring[],
    n = this.steps(20, 12, 8),
    wide = 1,
    slope = 0,
    layer: Layer = "skin",
  ) {
    for (let i = 0; i < n; i++) {
      const pt = ([y, r]: Ring, k: number): Vec3 => {
        const t = (tau * ((i + k) % n)) / n;
        return [r * wide * Math.cos(t), y + slope * r * Math.sin(t), r * Math.sin(t)];
      };
      let previous: Ring | undefined;
      for (const ring of rings) {
        if (previous) {
          const a = pt(previous, 0),
            b = pt(previous, 1),
            c = pt(ring, 0),
            d = pt(ring, 1);
          if (!previous[1]) this.face(coat, a, c, d, undefined, layer);
          else if (!ring[1]) this.face(coat, a, c, b, undefined, layer);
          else this.face(coat, a, c, d, b, layer);
        }
        previous = ring;
      }
    }
  }
  /** Near / middle / far sample selector, deliberately not used by physical surfaces. */
  steps(a: number, b: number, c: number) {
    return [a, b, c][this.w.lod] ?? c;
  }
}
