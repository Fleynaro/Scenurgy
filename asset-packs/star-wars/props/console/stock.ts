import {
  applyPose,
  composePoses,
  rotateVector,
  type AssetBounds,
  type AssetConstruction,
  type AssetPart,
  type AttachmentPort,
  type ColliderRecipe,
  type GeometryBatch,
  type LocalPose,
  type SupportPort,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseLocalId, type LocalId, type Vec3 } from "@scenurgy/contracts";
import { Facets } from "../../shared/facets";
import { consoleType, key, media, type Paint, type Role } from "./identity";

export type Detail = 0 | 1 | 2;
export const levels = [0, 1, 2] as const;
const zero: Vec3 = [0, 0, 0];
/** @param position - Translation in parent metres. @param yaw - +Z toward +X, radians.
 * @param tilt - Recline from vertical in radians. @returns Rotation first about
 * -X (tip upper edge away from operator), then +Y around the room's vertical. */
export function frame(position: Vec3 = zero, yaw = 0, tilt = 0): LocalPose {
  const c = Math.cos(yaw / 2),
    s = Math.sin(yaw / 2),
    r = Math.cos(tilt / 2),
    q = Math.sin(tilt / 2);
  return { position, rotation: [-c * q, s * r, s * q, c * r] };
}
/** The cut line at a bent join moves as the material moves towards the
 * operator. Each side stores its signed horizontal run per metre of depth. */
export interface Mitre {
  /** Shift of the -X edge. */ readonly left: number;
  /** Shift of the +X edge. */ readonly right: number;
  /** Rotation about local -X, radians. */ readonly tilt: number;
}
/** @param label - Local hierarchical name. @returns Checked, non-transient feature ID. */
const local = (label: string) => parseLocalId(label, "/console/part");
/** @returns A fresh centre-of-deck mating port. The disk or floor socket
 * and this port use matching frames, not opposed face normals. Shoe contacts
 * carry the vertical load separately and cannot move this assembly anchor. */
export function consoleDeckMount(): AttachmentPort {
  return {
    id: local("deck"),
    part: local("console"),
    contract: key("console.deckMount"),
    version: 1,
    pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
    tolerance: 0.001,
    required: true,
  };
}
/** Stable construction feature. The pose is asset-local only in the fabrication
 * table; the public part record still owns a parent-local transform. */
interface Piece {
  readonly id: LocalId;
  readonly absolute: LocalPose;
  /** Stock extents in local axes, metres. For drums X and Y are diameters. */
  readonly size: Vec3;
  readonly paint: Paint;
  readonly options: Profile;
}
/** Fabrication rules. Cutting and rolling do not change the feature address. */
export interface Profile {
  /** Last rendering level retaining this feature. */ readonly through?: Detail;
  /** Cylindrical cross-section perpendicular to local +Z. */ readonly round?: boolean;
  /** Chamfer on XY outline, in metres. */ readonly bevel?: number;
  /** Swept corner cut instead of a planar rectangular end. */ readonly mitre?: Mitre;
  /** Permanent oriented body collider, independent of render LOD. */ readonly solid?: boolean;
}
/** @param piece - One stock item. @param lod - Consumer detail. @returns
 * Number of profile spans, including the closing segment. 20/12/8 keep
 * both cardinal radii exact. The far pass simplifies flat bevels to boxes. */
function spans(piece: Piece, lod: Detail) {
  return piece.options.round ? ([20, 12, 8][lod] ?? 8) : piece.options.bevel && lod === 0 ? 8 : 4;
}
/** @param piece - Nominal stock. @param x - Edge sign. @param y - Edge sign.
 * @param z - Layer sign. @returns Exact corner including the bent joint. */
function corner(piece: Piece, x: number, y: number, z: number): Vec3 {
  const [w, h, d] = piece.size,
    m = piece.options.mitre;
  const Y = (y * h) / 2,
    Z = (z * d) / 2;
  // Depth in the horizontal plane changes along the reclined screen. Both
  // adjoining banks use this identical bisector, even at the rear corners.
  const shift = m ? (x < 0 ? m.left : m.right) * (Z * Math.cos(m.tilt) - Y * Math.sin(m.tilt)) : 0;
  return applyPose([(x * w) / 2 + shift, Y, Z], piece.absolute);
}
const ends = [-1, 1] as const;
/** @param piece - One rectangular or mitred envelope.
 * @returns Conservative box even for a rolled or chamfered silhouette. */
export function corners(piece: Piece): Vec3[] {
  return ends.flatMap((z) => ends.flatMap((y) => ends.map((x) => corner(piece, x, y, z))));
}
/** Common loop orientation: lower left to lower right, then top right and
 * top left as seen by the operator. @param piece - Stock in deck metres.
 * @param side - Near (+1) or rear (-1) face. @param n - Tessellation.
 * @returns Ordered perimeter in asset metres, no duplicate last point. */
function rim(piece: Piece, side: number, n: number): Vec3[] {
  const [w, h, d] = piece.size,
    a = w / 2,
    b = h / 2,
    z = (side * d) / 2;
  const at = (x: number, y: number) => applyPose([x, y, z], piece.absolute);
  if (piece.options.round)
    return Array.from({ length: n }, (_, i) => {
      const u = (2 * Math.PI * i) / n;
      return at(a * Math.cos(u), b * Math.sin(u));
    });
  const c = piece.options.bevel;
  if (c && n === 8)
    return [
      at(-a + c, -b),
      at(a - c, -b),
      at(a, -b + c),
      at(a, b - c),
      at(a - c, b),
      at(-a + c, b),
      at(-a, b - c),
      at(-a, -b + c),
    ];
  return [
    corner(piece, -1, -1, side),
    corner(piece, 1, -1, side),
    corner(piece, 1, 1, side),
    corner(piece, -1, 1, side),
  ];
}
/** @param values - Nonempty ordered profile. @param i - Seam-wrapping
 * nonnegative index. @returns Existing endpoint, or a construction fault. */
function point(values: Vec3[], i: number): Vec3 {
  const v = values[i % values.length];
  if (!v) throw RangeError("Empty console rim");
  return v;
}
/** Reuse the fleet's finish batching. Owners change per stock item, never
 * per scene draw, so individual illuminated keys remain optically pickable. */
class Writer extends Facets<readonly Piece[], Paint> {
  /** @param piece - Fully addressed casting or plate. @param lod - Admitted LOD.
   * Winding is corrected by the shared CCW writer using a point-to-face
   * vector. A convex stock centre is strictly inside all its face planes. */
  write(piece: Piece, lod: Detail) {
    this.owner = piece.id;
    const n = spans(piece, lod),
      back = rim(piece, -1, n),
      front = rim(piece, 1, n);
    const [x, y, z] = piece.absolute.position;
    for (let i = 0; i < n; i++) {
      const u = point(back, i),
        v = point(back, i + 1),
        a = point(front, i + 1),
        b = point(front, i);
      this.face(piece.paint, [u[0] - x, u[1] - y, u[2] - z], u, v, a, b);
    }
    for (const sign of ends) {
      const r = sign > 0 ? front : back,
        normal = rotateVector([0, 0, sign], piece.absolute.rotation);
      // A four-edge face can be a single quad. A convex polygon needs n−2
      // triangles; use a fan from its first existing vertex (no centre vertex).
      if (n === 4)
        this.face(piece.paint, normal, point(r, 0), point(r, 1), point(r, 2), point(r, 3));
      else
        for (let i = 1; i < n - 1; i++)
          this.face(piece.paint, normal, point(r, 0), point(r, i), point(r, i + 1));
    }
  }
}
/** @param pieces - Physical bill of material. @param level - Requested LOD.
 * @returns Exact triangle count and an upper bound on transfer bytes. */
function costs(pieces: Piece[], level: Detail) {
  let maxTriangles = 0;
  const exactParts: LocalId[] = [];
  for (const piece of pieces)
    if (level <= (piece.options.through ?? 2)) {
      exactParts.push(piece.id);
      // n wall quads and two convex cap fans. Each indexed triangle needs at
      // most three distinct vertices (XYZ and normal Float32s) and 3 uint16s.
      maxTriangles += 4 * spans(piece, level) - 4;
    }
  return { maxTriangles, maxBytes: maxTriangles * (3 * 6 * 4 + 3 * 2), exactParts };
}
/** Analytic layout shared by all LODs. No GPU resource or tessellation
 * is produced by preparation. One Draft belongs to one admitted assignment. */
export class Draft {
  private readonly parts: AssetPart[] = [
    { id: local("console"), type: consoleType, pose: frame() },
  ];
  private readonly world = new Map<string, LocalPose>([["console", frame()]]);
  private readonly slots: SurfaceSlot[] = [];
  private readonly colliders: ColliderRecipe[] = [];
  private readonly supports: SupportPort[] = [];
  private readonly pieces: Piece[] = [];
  /** @param id - Known part id. @returns Its precomposed asset-local frame. */
  pose(id: string) {
    const f = this.world.get(id);
    if (!f) throw RangeError("Missing parent " + id);
    return f;
  }
  /** @param name - Stable feature ID. @param parent - Existing owner.
   * @param role - Catalog role. @param pose - Relative to parent.
   * @returns Feature name for child bindings. */
  part(name: string, parent: string, role: Role, pose: LocalPose) {
    if (this.world.has(name)) throw RangeError("Duplicate console role " + name);
    this.parts.push({ id: local(name), parent: local(parent), type: key("console." + role), pose });
    this.world.set(name, composePoses(this.pose(parent), pose));
    return name;
  }
  /** @param parent - Parent ID. @param name - Occurrence label. @param role - Semantic type.
   * @param paint - Appearance and stock. @param position - Centre, parent metres.
   * @param size - Full local extents in metres. @param options - Form and LOD policy.
   * @returns Address used as a parent for details or as a support owner. */
  add(
    parent: string,
    name: string,
    role: Role,
    paint: Paint,
    position: Vec3,
    size: Vec3,
    options: Profile = {},
  ) {
    const id = local(parent + "." + name);
    this.part(id, parent, role, frame(position));
    const piece = { id, size, paint, absolute: this.pose(id), options };
    this.pieces.push(piece);
    this.slots.push({
      id: local(id + "." + paint),
      part: id,
      appearance: key("console.finish." + paint),
      substance: key(media[paint]),
      optical: { kind: "opaque" },
    });
    if (options.solid) {
      const m = options.mitre;
      // A mitred end can be wider at the back. Enlarge only the appropriate
      // axis of this bank, rather than enclosing the whole operator opening.
      const extra = m
        ? Math.max(Math.abs(m.left), Math.abs(m.right)) *
          (size[1] * Math.sin(m.tilt) + size[2] * Math.cos(m.tilt))
        : 0;
      this.colliders.push({
        id,
        part: id,
        pose: frame(),
        response: "solid",
        shape: { kind: "box", size: [size[0] + extra, size[1], size[2]] },
      });
    }
    return id;
  }
  /** @param shoe - Symmetric foot. @param height - Shoe thickness.
   * @param count - Number of feet sharing a nominal 60 kg dead load. */
  bearing(shoe: LocalId, height: number, count: number) {
    this.supports.push({
      id: local(shoe + ".deck"),
      part: shoe,
      contract: key("console.deckMount"),
      version: 1,
      mode: "requiresSupport",
      required: true,
      loadNewtons: (60 * 9.81) / count,
      tolerance: 0.001,
      pose: frame([0, -height / 2, 0]),
    });
  }
  /** @returns Stable envelope over conservative oriented stock corners. */
  bounds(): AssetBounds {
    const min: [number, number, number] = [Infinity, Infinity, Infinity],
      max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const p of this.pieces)
      for (const v of corners(p))
        for (const j of [0, 1, 2] as const) {
          min[j] = Math.min(min[j], v[j]);
          max[j] = Math.max(max[j], v[j]);
        }
    return { min, max };
  }
  /** @returns One SDK contract covering every visual representation. */
  describe(): AssetConstruction {
    const deck = consoleDeckMount();
    return {
      schemaVersion: 1,
      accuracy: "conservative",
      bounds: this.bounds(),
      parts: this.parts,
      slots: this.slots,
      attachments: [deck],
      supports: this.supports,
      colliders: this.colliders,
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("console.displayProp") },
      lods: levels.map((level) => ({
        level,
        deviation: level === 0 ? 0 : level === 1 ? 0.055 : 0.15,
        ports: [deck.id, ...this.supports.map((s) => s.id)],
        ...costs(this.pieces, level),
      })),
    };
  }
  /** @param lod - Select a single output. @param signal - Optional worker fence.
   * @returns Owned SDK geometry with material batches and per-feature intervals. */
  mesh(lod: Detail, signal?: AbortSignal): GeometryBatch[] {
    if (!levels.includes(lod)) throw RangeError("Invalid console detail");
    return new Writer("console", this.pieces, lod, 1).build((writer) => {
      for (const p of this.pieces)
        if (lod <= (p.options.through ?? 2)) {
          signal?.throwIfAborted();
          writer.write(p, lod);
        }
    });
  }
}
