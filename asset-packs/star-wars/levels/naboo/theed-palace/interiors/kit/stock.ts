import type {
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  LocalPose,
  SupportPort,
  SurfaceRange,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { parseSymbol, type Vec3 } from "@scenurgy/contracts";
import type { InteriorControls, InteriorLod } from "../controls";
import { finishes, key, roomId, type Finish, type Role } from "../identity";
import { makeStoneFinish, type PalaceStoneAtlas } from "./materials";

export const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
export const tau = Math.PI * 2;
/** Yaw rotates +Z towards +X. Rotation around Y is always a proper
 * transform, including on the opposite wall: winding is never mirrored. */
export const rotation = (yaw: number): LocalPose["rotation"] => [
  0,
  Math.sin(yaw / 2),
  0,
  Math.cos(yaw / 2),
];
export const floorContract = parseSymbol("star-wars:palace.floorMount", "");
export const wallContract = parseSymbol("star-wars:palace.wallMount", "");
/** A local construction jig. A panel's X is horizontal, Y vertical, +Z into the room. */
export class Jig {
  readonly co: number;
  readonly si: number;
  /** @param at - Frame origin in metres. @param yaw - Radians about Y. */
  constructor(
    readonly at: Vec3 = [0, 0, 0],
    readonly yaw = 0,
  ) {
    this.co = Math.cos(yaw);
    this.si = Math.sin(yaw);
  }
  /** @returns Point in assembly coordinates. */
  p(x: number, y: number, z: number): Vec3 {
    return [
      this.at[0] + this.co * x + this.si * z,
      this.at[1] + y,
      this.at[2] - this.si * x + this.co * z,
    ];
  }
  /** @returns Translated local frame without a change of orientation. */
  move(x: number, y: number, z: number) {
    return new Jig(this.p(x, y, z), this.yaw);
  }
}
export const centre = new Jig();
type Batch = {
  section: string;
  paint: Finish;
  vertices: number[];
  normals: number[];
  indices: number[];
  ranges: (SurfaceRange & { part: string })[];
};
export type FurnishingKind =
  | "sconce"
  | "urn"
  | "statue"
  | "throne"
  | "high-back-chair"
  | "council-desk";
/** Locations are declared by architectural stock, geometry by the separate furniture pack. */
export interface Mount {
  readonly kind: FurnishingKind;
  readonly id: string;
  readonly target: AttachmentPort;
  readonly at: Vec3;
  readonly yaw: number;
  readonly installed: boolean;
}
/** One writer per build. Flat, material-major buffers preserve a separate
 * semantic address for every visible range. Contacts are added explicitly:
 * e.g. a gilded strip cannot become an invisible obstacle after batching. */
export class PalaceKit {
  readonly parts: AssetPart[] = [{ id: roomId("palace"), pose: origin, type: key("part.shell") }];
  readonly slots: SurfaceSlot[] = [];
  readonly contacts: number[] = [];
  readonly attachments: AttachmentPort[] = [];
  readonly supports: SupportPort[] = [];
  readonly mounts: Mount[] = [];
  private readonly origins = new Map<string, Vec3>([["palace", origin.position]]);
  private readonly seenSlots = new Set<string>();
  private readonly batches = new Map<string, Batch>();
  section = "structure";
  constructor(
    readonly c: InteriorControls,
    readonly lod: InteriorLod,
  ) {}
  /** @param at - The physical feature datum in the room's frame.
   * Child components stay under one rig-free shell. Their pose is a datum,
   * not an additional transform to be applied to already placed triangles. */
  part(id: string, role: Role, at: Vec3) {
    if (!this.origins.has(id)) {
      this.origins.set(id, at);
      this.parts.push({
        id: roomId(id),
        parent: roomId("palace"),
        type: key("part." + role),
        pose: { ...origin, position: at },
      });
    }
  }
  /** @returns Native part-local port at an independently measured assembly point. */
  port(
    id: string,
    part: string,
    contract: AttachmentPort["contract"],
    at: Vec3,
    yaw: number,
  ): AttachmentPort {
    const p = this.origins.get(part);
    if (!p) throw RangeError("No owner for " + id);
    return {
      id: roomId(id),
      part: roomId(part),
      contract,
      version: 1,
      required: true,
      tolerance: 0.0001,
      pose: { position: [at[0] - p[0], at[1] - p[1], at[2] - p[2]], rotation: rotation(yaw) },
    };
  }
  /** Model load is a declared game constraint (N), not a real structural certification. */
  support(part: string, at: Vec3, load: number) {
    this.supports.push({
      ...this.port(part + ".bearing", part, floorContract, at, 0),
      mode: "supports",
      loadNewtons: load,
    });
  }
  /** @param part - Existing floor, post or wall. Sconce frames point into the
   * chamber; all other feet land at their host's actual top surface. */
  seat(kind: FurnishingKind, id: string, part: string, at: Vec3, yaw: number, installed: boolean) {
    const target = this.port(
      id + ".target",
      part,
      kind === "sconce" ? wallContract : floorContract,
      at,
      yaw,
    );
    this.attachments.push(target);
    this.mounts.push({ id, kind, target, at, yaw, installed });
  }
  /** @param solid - True only for the stable structural contact pass.
   * Vertices follow a consistent CCW perimeter. The diagonal cross product
   * rejects a collapsed triangle instead of writing a NaN into the GPU stream. */
  face(id: string, role: Role, paint: Finish, a: Vec3, b: Vec3, d: Vec3, e?: Vec3, solid = false) {
    const vx = b[0] - a[0],
      vy = b[1] - a[1],
      vz = b[2] - a[2],
      ux = d[0] - a[0],
      uy = d[1] - a[1],
      uz = d[2] - a[2];
    const nx = vy * uz - vz * uy,
      ny = vz * ux - vx * uz,
      nz = vx * uy - vy * ux,
      n = Math.hypot(nx, ny, nz);
    if (!(n > 1e-10)) throw RangeError("Collapsed palace face: " + id);
    if (!this.origins.has(id))
      this.part(id, role, [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2, (a[2] + d[2]) / 2]);
    const name = this.section + "." + paint;
    let out = this.batches.get(name);
    if (!out) {
      out = { section: this.section, paint, vertices: [], normals: [], indices: [], ranges: [] };
      this.batches.set(name, out);
    }
    const slot = roomId(id + "." + paint);
    if (!this.seenSlots.has(slot)) {
      this.seenSlots.add(slot);
      this.slots.push({
        id: slot,
        part: roomId(id),
        appearance: key("finish." + paint),
        substance: key("substance." + finishes[paint]),
        optical:
          paint === "glazing"
            ? { kind: "transmissive", transmittance: 1 - this.c.glassOpacity }
            : { kind: "opaque" },
      });
    }
    const previous = out.ranges.at(-1),
      count = e ? 6 : 3;
    if (previous?.slot === slot)
      out.ranges[out.ranges.length - 1] = { ...previous, indexCount: previous.indexCount + count };
    else out.ranges.push({ part: id, slot, firstIndex: out.indices.length, indexCount: count });
    const j = out.vertices.length / 3;
    for (const p of e ? [a, b, d, e] : [a, b, d]) {
      out.vertices.push(...p);
      out.normals.push(nx / n, ny / n, nz / n);
    }
    out.indices.push(j, j + 1, j + 2);
    if (e) out.indices.push(j, j + 2, j + 3);
    if (solid) {
      this.contacts.push(...a, ...b, ...d);
      if (e) this.contacts.push(...a, ...d, ...e);
    }
  }
  /** A rectangular block in the local jig. Opposite faces have opposite
   * winding. Supplying endpoints rather than centre and size avoids rounding
   * the two sides of a socket independently. */
  box(
    f: Jig,
    id: string,
    role: Role,
    paint: Finish,
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z0: number,
    z1: number,
    solid = false,
  ) {
    if (!(x1 > x0 && y1 > y0 && z1 > z0)) throw RangeError("Bad palace block: " + id);
    this.part(id, role, f.p((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2));
    const p = f.p(x0, y0, z0),
      q = f.p(x1, y0, z0),
      r = f.p(x1, y1, z0),
      s = f.p(x0, y1, z0);
    const a = f.p(x0, y0, z1),
      b = f.p(x1, y0, z1),
      c = f.p(x1, y1, z1),
      d = f.p(x0, y1, z1);
    const side = (i: Vec3, j: Vec3, k: Vec3, l: Vec3) => {
      this.face(id, role, paint, i, j, k, l, solid);
    };
    side(a, b, c, d);
    side(q, p, s, r);
    side(p, a, d, s);
    side(b, q, r, c);
    side(s, d, c, r);
    side(p, q, b, a);
  }
  /** A frustum along +Y. Structural shafts keep one collision profile over
   * distance. Loose turned details use fewer sides at mid/far. */
  turned(
    id: string,
    role: Role,
    paint: Finish,
    at: Vec3,
    h: number,
    r: number,
    top: number,
    n: number,
    solid = false,
  ) {
    const [x, y, z] = at;
    this.part(id, role, [x, y + h / 2, z]);
    const edge = (i: number, dy: number, radius: number): Vec3 => [
      x + radius * Math.cos((tau * (i % n)) / n),
      y + dy,
      z + radius * Math.sin((tau * (i % n)) / n),
    ];
    for (let i = 0; i < n; i++) {
      const a = edge(i, 0, r),
        b = edge(i + 1, 0, r),
        t = edge(i, h, top),
        u = edge(i + 1, h, top);
      this.face(id, role, paint, a, t, u, b, solid);
      this.face(id, role, paint, at, a, b, undefined, solid);
      this.face(id, role, paint, [x, y + h, z], u, t, undefined, solid);
    }
  }
  /** @returns Actual batched renders, one material response per cutaway region. */
  meshes(atlas?: PalaceStoneAtlas): GalleryMesh[] {
    const coating = makeStoneFinish(this.c, this.lod, atlas);
    return [...this.batches.values()].map((b) => {
      const positions = new Float32Array(b.vertices),
        normals = new Float32Array(b.normals);
      const indices =
        b.vertices.length / 3 > 65535 ? new Uint32Array(b.indices) : new Uint16Array(b.indices);
      return {
        part: "palace." + b.section,
        material: key("finish." + b.paint),
        positions,
        normals,
        indices,
        surfaces: b.ranges,
        ...coating(b.paint, positions, normals),
      };
    });
  }
}
