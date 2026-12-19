import type {
  AssetConstruction,
  AssetPart,
  GalleryGeometryQuality,
  GalleryMesh,
  GalleryModel,
  GalleryStock,
  LocalPose,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";
import type { Vec3 } from "@scenurgy/contracts";
import { Jig } from "../theed-palace/interiors/kit/stock";
import type { TheedControls } from "./controls";
import { id, key, media, type Finish, type Role } from "./identity";
import type { Module, TheedPlan } from "./plan";

export { Jig };
export const tau = 2 * Math.PI;
/** X across, +Z forward, +Y upwards. Tint is a pigment sample, not an
 * irradiance. Native stocks are procedural in metres; the shared Babylon
 * host selects Eco/Standard/HD/Ultra without altering this construction. */
function finish(c: TheedControls, floor = 0xe1cba9) {
  const paint = (v: number, roughness: number, metallic: number, stock?: GalleryStock) => {
    const color: Vec3 = [(v >>> 16) / 255, ((v >>> 8) & 255) / 255, (v & 255) / 255];
    return { color, roughness, metallic, ...(stock ? { stock, stockStrength: c.patina } : {}) };
  };
  return {
    wall: paint(c.stone, 0.76, 0, "ashlar"),
    rib: paint(c.trim, 0.64, 0, "stone"),
    paving: paint(floor, 0.72 - 0.33 * c.polish, 0, "paving"),
    inlay: paint(c.tile, 0.65 - 0.38 * c.polish, 0, "stone"),
    grout: paint(0x534540, 0.71, 0, "stone"),
    column: paint(0xf0d6a9, 0.58 - 0.34 * c.polish, 0, "stone"),
    copper: paint(c.roof, 0.61, 0.34, "metal"),
    gold: paint(0xd49c4e, 0.3, 0.71, "metal"),
    bronze: paint(0x5b4030, 0.46, 0.59, "metal"),
    slate: paint(0x385457, 0.68, 0, "stone"),
    glass: { ...paint(0x6ea69f, 0.17, 0), opacity: 0.48, clearFinish: 0.52 },
    amber: { ...paint(0xffd398, 0.3, 0), emission: 1.95 * c.lamps },
    pool: { ...paint(c.pool, 0.19, 0.12), clearFinish: 0.58, opacity: 0.88 },
    cascade: { ...paint(0x73c5ba, 0.13, 0.07), opacity: 0.58, clearFinish: 0.8 },
    lace: { ...paint(0xe9fcfa, 0.39, 0), opacity: 0.8 },
    timber: paint(0x5e4434, 0.86, 0, "timber"),
    leaf: paint(0x446542, 0.86, 0),
    spray: paint(0x627f46, 0.79, 0),
    cloth: { ...paint(c.banner, 0.83, 0), detail: { kind: "weave" as const, strength: 0.67 } },
  };
}
const origin: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
interface Draw {
  vertices: number[];
  normals: number[];
  indices: number[];
  ranges: {
    slot: ReturnType<typeof id>;
    part: string;
    firstIndex: number;
    indexCount: number;
    partType: ReturnType<typeof key>;
    substance: ReturnType<typeof key>;
  }[];
}
/** A short-lived compiler. Each module has a semantic station, each visible
 * item a position relative to that station. Draws are material-major and
 * carry exact contiguous triangle ranges, including every moving gate trim. */
interface Architecture {
  c: TheedControls;
  pieces: readonly unknown[];
  joints: readonly unknown[];
  attachments: TheedPlan["attachments"];
  coast: boolean;
}
export class Mason<P extends Architecture = Architecture> {
  readonly parts: AssetPart[] = [{ id: id("quarter"), pose: origin, type: key("part.precinct") }];
  readonly slots: SurfaceSlot[] = [];
  readonly contacts: number[] = [];
  readonly water: NonNullable<GalleryModel["water"]>[number][] = [];
  readonly controls: MechanismControl[] = [];
  c: TheedControls;
  readonly detail: number;
  readonly count: number;
  readonly palette: ReturnType<typeof finish>;
  private readonly owners = new Map<string, { role: Role; paint: Finish }>();
  private readonly batches = new Map<Finish, Draw>();
  private module = "quarter";
  private datum: Vec3 = [0, 0, 0];
  constructor(
    readonly plan: P,
    quality: GalleryGeometryQuality = "standard",
    floor?: number,
  ) {
    this.c = plan.c;
    this.palette = finish(this.c, floor);
    // Only non-contact curves change with device budget. Collision proxies,
    // the routed seams and the clear aperture do not depend on this value.
    this.detail = { eco: 0.64, standard: 1, high: 1.4, ultra: 1.8 }[quality];
    this.count = Math.max(
      6,
      Math.round(((this.c.lod === 2 ? 8 : this.c.lod === 1 ? 12 : 18) * this.detail) / 2) * 2,
    );
  }
  beginSite() {
    this.c = this.plan.c;
    this.module = "quarter";
    this.datum = origin.position;
  }
  begin(m: Pick<Module, "entry" | "controls" | "id">) {
    this.c = m.controls;
    this.module = m.id;
    this.datum = m.entry.at;
    this.parts.push({
      id: id(m.id),
      parent: id("quarter"),
      type: key("part.module"),
      pose: { ...origin, position: this.datum },
    });
  }
  /** Contacts are a linear stream of triangles separate from render LOD.
   * The input perimeter is counter-clockwise as viewed from outside. */
  face(
    name: string,
    role: Role,
    paint: Finish,
    a: Vec3,
    b: Vec3,
    d: Vec3,
    e?: Vec3,
    solid = false,
    shading?: Quad,
  ) {
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      x = d[0] - a[0],
      y = d[1] - a[1],
      z = d[2] - a[2];
    const X = v * z - w * y,
      Y = w * x - u * z,
      Z = u * y - v * x,
      n = Math.hypot(X, Y, Z);
    if (!(n > 1e-9)) throw RangeError("Collapsed stone: " + name);
    const old = this.owners.get(name),
      partType = key("part." + role),
      substance = key("material." + media[paint]),
      slot = id(name + ".coat");
    if (!old) {
      this.owners.set(name, { role, paint });
      const [px, py, pz] = this.datum,
        response = this.palette[paint];
      const opacity = "opacity" in response ? response.opacity : 1;
      this.parts.push({
        id: id(name),
        parent: id(this.module),
        type: partType,
        pose: {
          ...origin,
          position: [(a[0] + d[0]) / 2 - px, (a[1] + d[1]) / 2 - py, (a[2] + d[2]) / 2 - pz],
        },
      });
      this.slots.push({
        id: slot,
        part: id(name),
        substance,
        appearance: key("finish." + paint),
        optical:
          opacity === 1 ? { kind: "opaque" } : { kind: "transmissive", transmittance: 1 - opacity },
      });
    } else if (old.role !== role || old.paint !== paint)
      throw RangeError("Ambiguous owner: " + name);
    let draw = this.batches.get(paint);
    if (!draw) {
      draw = { vertices: [], normals: [], indices: [], ranges: [] };
      this.batches.set(paint, draw);
    }
    const j = draw.vertices.length / 3,
      last = draw.ranges.at(-1),
      count = e ? 6 : 3;
    if (last?.part === name) last.indexCount += count;
    else
      draw.ranges.push({
        part: name,
        partType,
        substance,
        slot,
        firstIndex: draw.indices.length,
        indexCount: count,
      });
    let corner = 0;
    for (const p of e ? [a, b, d, e] : [a, b, d]) {
      draw.vertices.push(...p);
      const smooth = shading?.[corner++];
      if (smooth) draw.normals.push(...smooth);
      else draw.normals.push(X / n, Y / n, Z / n);
    }
    draw.indices.push(j, j + 1, j + 2);
    if (e) draw.indices.push(j, j + 2, j + 3);
    if (solid) {
      this.contacts.push(...a, ...b, ...d);
      if (e) this.contacts.push(...a, ...d, ...e);
    }
  }
  /** Swept quadrilateral between two matching CCW end profiles. Works for
   * a rectangular voussoir, a skew parapet or a conventional solid block. */
  prism(name: string, role: Role, paint: Finish, p: Quad, q: Quad, solid = false) {
    const [a, b, c, d] = p,
      [e, f, g, h] = q;
    const side = (a: Vec3, b: Vec3, c: Vec3, d: Vec3) =>
      this.face(name, role, paint, a, b, c, d, solid);
    side(e, f, g, h);
    side(d, c, b, a);
    side(a, b, f, e);
    side(b, c, g, f);
    side(c, d, h, g);
    side(d, a, e, h);
  }
  /** Local end planes z0<z1; x/y are extents, not centre and dimensions. */
  box(
    f: Jig,
    name: string,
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
    if (!(x0 < x1 && y0 < y1 && z0 < z1)) throw RangeError("Inverted block: " + name);
    const at = (z: number): Quad => [
      f.p(x0, y0, z),
      f.p(x1, y0, z),
      f.p(x1, y1, z),
      f.p(x0, y1, z),
    ];
    this.prism(name, role, paint, at(z0), at(z1), solid);
  }
  /** Surface of revolution about +Y. Adjacent rings share their sampled
   * endpoints, not separate caps. A refined preview can turn more flutes
   * than the collision cage; the cage stays byte-identical at every LOD. */
  lathe(
    f: Jig,
    name: string,
    role: Role,
    paint: Finish,
    profile: readonly (readonly [number, number])[],
    n = this.count,
    solid = false,
    refinement?: number,
  ) {
    const start = profile.at(0),
      end = profile.at(-1);
    if (!start || !end || profile.length < 2) throw RangeError("Missing profile");
    const smooth = refinement !== undefined;
    const emit = (segments: number, cage: boolean) => {
      const angles = Array.from({ length: segments }, (_, i) => (i * tau) / segments);
      const point = (j: number, [y, r]: readonly [number, number]) => {
        const t = Number(angles[j % segments]);
        return f.p(r * Math.cos(t), y, r * Math.sin(t));
      };
      const band = (a: Vec3, b: Vec3, c: Vec3, d?: Vec3, lighting?: Quad) => {
        if (cage) {
          this.contacts.push(...a, ...b, ...c);
          if (d) this.contacts.push(...a, ...c, ...d);
        } else this.face(name, role, paint, a, b, c, d, solid && !smooth, lighting);
      };
      for (let i = 0; i < segments; i++) {
        let previous = start;
        for (const next of profile.slice(1)) {
          // The projected flank normal is (dy, -dr). Rotate it to the
          // meridian, but never average across a moulding or a flat cap.
          let lighting: Quad | undefined;
          if (smooth && !cage) {
            const dy = next[0] - previous[0],
              dr = next[1] - previous[1],
              inv = 1 / Math.hypot(dy, dr);
            const normal = (j: number): Vec3 => {
              const t = Number(angles[j % segments]) - f.yaw;
              return [dy * inv * Math.cos(t), -dr * inv, dy * inv * Math.sin(t)];
            };
            const a = normal(i),
              b = normal(i + 1);
            lighting = [a, a, b, b];
          }
          band(
            point(i, previous),
            point(i, next),
            point(i + 1, next),
            point(i + 1, previous),
            lighting,
          );
          previous = next;
        }
        band(f.p(0, start[0], 0), point(i, start), point(i + 1, start));
        band(f.p(0, end[0], 0), point(i + 1, end), point(i, end));
      }
    };
    if (solid && smooth) emit(n, true);
    emit(refinement ?? n, false);
  }
  /** Buffers belong only to this request. No mutable atlas, no remote I/O.
   * Occupancy excludes light, cloth, water and the movable leaves. */
  async finish(dress?: (paint: Finish, m: GalleryMesh) => GalleryMesh) {
    const meshes: GalleryMesh[] = [];
    let bytes = 0,
      triangles = 0;
    const lo: [number, number, number] = [Infinity, Infinity, Infinity],
      hi: [number, number, number] = [-Infinity, -Infinity, -Infinity];
    for (const [paint, b] of this.batches) {
      const positions = new Float32Array(b.vertices),
        normals = new Float32Array(b.normals),
        indices =
          positions.length / 3 > 65535 ? new Uint32Array(b.indices) : new Uint16Array(b.indices);
      bytes += positions.byteLength + normals.byteLength + indices.byteLength;
      triangles += indices.length / 3;
      for (const [i, v] of positions.entries()) {
        const a = (i % 3) as 0 | 1 | 2;
        lo[a] = Math.min(lo[a], v);
        hi[a] = Math.max(hi[a], v);
      }
      const bare: GalleryMesh = {
        part: "quarter." + paint,
        material: key("finish." + paint),
        positions,
        normals,
        indices,
        surfaces: b.ranges,
        ...this.palette[paint],
      };
      const dressed = dress ? dress(paint, bare) : bare;
      if (dressed.surfaceMap)
        bytes += dressed.surfaceMap.rgba.byteLength + dressed.surfaceMap.uv.byteLength;
      meshes.push(dressed);
    }
    const contact = new Float32Array(this.contacts);
    const digest = Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", contact)), (n) =>
      n.toString(16).padStart(2, "0"),
    ).join("");
    const ports = this.plan.attachments.map((p) => p.id);
    const construction: AssetConstruction = {
      schemaVersion: 1,
      accuracy: "conservative",
      parts: this.parts,
      slots: this.slots,
      attachments: this.plan.attachments,
      supports: [],
      bounds: { min: lo, max: hi },
      body: { kind: "static" },
      fracture: { kind: "none", reason: key("fixed") },
      colliders: [
        {
          id: id("quarter.structural"),
          part: id("quarter"),
          response: "solid",
          shape: { kind: "mesh", digest },
          pose: origin,
        },
      ],
      lods: [0, 0.24, 0.76].map((deviation, level) => ({
        level,
        deviation,
        ports,
        maxBytes: budget.maxBytes,
        maxTriangles: budget.maxTriangles,
        exactParts: level === this.c.lod ? this.slots.map((s) => s.part) : [],
      })),
    };
    if (
      triangles > budget.maxTriangles ||
      bytes > budget.maxBytes ||
      this.parts.length + this.slots.length + ports.length > budget.maxRecords
    )
      throw RangeError("Theed budget exhausted: " + triangles + " triangles, " + bytes + " bytes");
    const facts = {
      LOD: this.c.lod,
      Modules: this.plan.pieces.length,
      Joints: this.plan.joints.length,
      Triangles: triangles,
      Bytes: bytes,
      Parts: this.parts.length,
      "Contact faces": contact.length / 9,
    };
    const model: GalleryModel = {
      meshes,
      facts,
      ...(this.controls.length
        ? { mechanisms: { schemaVersion: 1, controls: this.controls } }
        : {}),
      ...(this.water.length ? { water: this.water } : {}),
    };
    return { model, construction, contact, plan: this.plan, facts };
  }
}
export type Quad = readonly [Vec3, Vec3, Vec3, Vec3];
/** Stay inside the shared local editing window even at Ultra geometry. */
export const budget = { maxTriangles: 220000, maxBytes: 32 * 1024 * 1024, maxRecords: 65536 };
