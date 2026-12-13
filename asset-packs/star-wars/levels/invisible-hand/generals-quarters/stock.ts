import type {
  AssetPart,
  AttachmentPort,
  GalleryMesh,
  LocalPose,
  SurfaceRange,
  SurfaceSlot,
  SupportPort,
} from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Detail, ShellControls } from "./controls";
import { key, local, materials, type Paint, type Role } from "./identity";
export const zero: Vec3 = [0, 0, 0];
export const origin: LocalPose = { position: zero, rotation: [0, 0, 0, 1] };
export const tau = Math.PI * 2;
const rgb = (value: number): Vec3 => [
  (value >>> 16) / 255,
  ((value >>> 8) & 255) / 255,
  (value & 255) / 255,
];
/** @param c - Inspector controls in packed sRGB. @returns Independent PBR
 * response and lens illumination. Emissive lenses do not spawn area lights. */
function palette(c: ShellControls) {
  const plate = (value: number, metal = 0.38, rough = c.roughness) => ({
    color: rgb(value),
    metallic: metal * (1 + c.bounce),
    roughness: rough,
    weathering: c.wear,
    emission: 0,
  });
  const stripe = (value: number, power: number) => ({
    ...plate(value, 0, 0.31),
    emission: power * c.glow,
    weathering: 0,
  });
  return {
    armour: plate(c.bulkColor),
    iron: plate(c.rimColor),
    ink: plate(0x101821, 0.15, 0.65),
    shell: plate(c.plateColor, 0.26),
    pewter: plate(c.bevelColor, 0.47, 0.33),
    inset: plate(0x717880),
    band: plate(c.metalColor, 0.54, 0.35),
    seal: plate(0x111820, 0, 0.8),
    shade: plate(0x34383e, 0.1, 0.65),
    porcelain: plate(0xb2b6ae, 0.1),
    smoke: { ...plate(c.glassColor, 0, 0.15), weathering: 0, emission: 0, opacity: c.glass },
    warm: stripe(c.lampColor, 1.14),
    cold: stripe(c.slotColor, 0.62),
    ember: stripe(c.emberColor, 1.18),
    white: stripe(0xfff1cb, 1.1),
  };
}
type Chart = {
  positions: number[];
  normals: number[];
  indices: number[];
  paint: Paint;
  part: string;
  ranges: (SurfaceRange & { part: string })[];
};
type Bound = { min: [number, number, number]; max: [number, number, number] };
const axes = [0, 1, 2] as const;
/** Packed, name-first envelope writer. Each physical component is assigned
 * its own role, parent frame and explicit surface material before batching.
 * Repeated visual parts never acquire their identity from triangle order. */
export class Shell {
  private readonly charts = new Map<string, Chart>();
  private readonly coating: ReturnType<typeof palette>;
  private readonly labels = new Map<string, { role: Role; parent: string; bounds: Bound }>();
  private readonly centres = new Map<string, Vec3>();
  private readonly slotKeys = new Set<string>();
  readonly contact: number[] = [];
  readonly parts: AssetPart[] = [];
  readonly slots: SurfaceSlot[] = [];
  readonly attachments: AttachmentPort[] = [];
  readonly supports: SupportPort[] = [];
  /** All subsequent geometry lives under this logical installation and can
   * be hidden together by the temporary cut without clipping contact. */
  group = "quarters";
  layer = "quarters.structure";
  /** @param c - Complete optical controls. @param lod - One representation. */
  constructor(
    readonly c: ShellControls,
    readonly lod: Detail,
  ) {
    this.coating = palette(c);
    this.centres.set("quarters", zero);
    this.parts.push({ id: local("quarters"), pose: origin, type: key("part.room") });
  }
  /** @param id - Stable root under the room. @param role - Semantic function.
   * @param point - Physical placement; children are authored in room metres. */
  scope(id: string, role: Role, point: Vec3) {
    if (this.centres.has(id)) throw RangeError("Repeated assembly: " + id);
    this.centres.set(id, point);
    this.group = id;
    this.parts.push({
      id: local(id),
      parent: local("quarters"),
      type: key("part." + role),
      pose: { ...origin, position: point },
    });
  }
  /** @param name - Name below active installation. @param role - Surface owner.
   * @param paint - Finish. @param a - First corner. @param b - Next corner.
   * @param d - Third corner. @param e - Optional fourth corner.
   * @param solid - Include these exact triangles in structural contact.
   * @param normal - Optional exposed hemisphere. Reflection reverses winding.
   * Planar quads share four vertices; twisted corner patches are triangulated
   * explicitly by their author. Keep contacts separate from louvers and LEDs. */
  face(
    name: string,
    role: Role,
    paint: Paint,
    a: Vec3,
    b: Vec3,
    d: Vec3,
    e?: Vec3,
    solid = false,
    normal?: Vec3,
  ) {
    const part = this.group + "." + name,
      slot = part + "." + paint;
    const material = this.layer + "." + paint;
    let batch = this.charts.get(material);
    if (!batch) {
      batch = { positions: [], indices: [], normals: [], ranges: [], part: this.layer, paint };
      this.charts.set(material, batch);
    }
    let meta = this.labels.get(part);
    if (!meta) {
      meta = {
        role,
        parent: this.group,
        bounds: { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] },
      };
      this.labels.set(part, meta);
    } else if (meta.role !== role) throw RangeError("Part changes role: " + part);
    if (!this.slotKeys.has(slot)) {
      this.slotKeys.add(slot);
      this.slots.push({
        id: local(slot),
        part: local(part),
        appearance: key("finish." + paint),
        substance: key("stock." + materials[paint]),
        optical:
          paint === "smoke"
            ? { kind: "transmissive", transmittance: 1 - this.c.glass }
            : { kind: "opaque" },
      });
    }
    const u = b[0] - a[0],
      v = b[1] - a[1],
      w = b[2] - a[2],
      x = d[0] - a[0],
      y = d[1] - a[1],
      z = d[2] - a[2];
    const nx = v * z - w * y,
      ny = w * x - u * z,
      nz = u * y - v * x,
      len = Math.hypot(nx, ny, nz);
    if (!(len > 1e-10)) throw RangeError("Collapsed quarters triangle: " + part);
    const flip = normal !== undefined && nx * normal[0] + ny * normal[1] + nz * normal[2] < 0;
    const k = (flip ? -1 : 1) / len,
      firstIndex = batch.indices.length,
      start = batch.positions.length / 3;
    const corners = e ? [a, b, d, e] : [a, b, d];
    for (const p of corners) {
      batch.positions.push(...p);
      batch.normals.push(nx * k, ny * k, nz * k);
      for (const j of axes) {
        meta.bounds.min[j] = Math.min(meta.bounds.min[j], p[j]);
        meta.bounds.max[j] = Math.max(meta.bounds.max[j], p[j]);
      }
    }
    if (flip) batch.indices.push(start, start + 2, start + 1);
    else batch.indices.push(start, start + 1, start + 2);
    if (e) {
      if (flip) batch.indices.push(start, start + 3, start + 2);
      else batch.indices.push(start, start + 2, start + 3);
    }
    if (solid) {
      if (flip) {
        this.contact.push(...a, ...d, ...b);
        if (e) this.contact.push(...a, ...e, ...d);
      } else {
        this.contact.push(...a, ...b, ...d);
        if (e) this.contact.push(...a, ...d, ...e);
      }
    }
    const last = batch.ranges.at(-1),
      count = e ? 6 : 3;
    if (last?.slot === slot)
      batch.ranges[batch.ranges.length - 1] = { ...last, indexCount: last.indexCount + count };
    else batch.ranges.push({ firstIndex, indexCount: count, slot: local(slot), part });
  }
  /** @param name - Stable owner. @param role - Geometry class. @param paint -
   * Coating. @param p - Centre. @param size - XYZ extents. @param yaw - Angle
   * from +X towards +Z. @param solid - Structural. @param lean - World-space
   * translation of top relative to bottom, e.g. an angled window brace. */
  box(
    name: string,
    role: Role,
    paint: Paint,
    p: Vec3,
    size: Vec3,
    yaw = 0,
    solid = false,
    lean: Vec3 = zero,
  ) {
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    const at = (dx: number, dy: number, dz: number): Vec3 => {
      const x = (size[0] * dx) / 2,
        z = (size[2] * dz) / 2;
      return [
        p[0] + x * c - z * s + (dy * lean[0]) / 2,
        p[1] + (dy * size[1]) / 2,
        p[2] + x * s + z * c + (dy * lean[2]) / 2,
      ];
    };
    const a = at(-1, -1, -1),
      b = at(1, -1, -1),
      d = at(1, -1, 1),
      e = at(-1, -1, 1);
    const A = at(-1, 1, -1),
      B = at(1, 1, -1),
      D = at(1, 1, 1),
      E = at(-1, 1, 1);
    this.face(name, role, paint, a, b, d, e, solid);
    this.face(name, role, paint, E, D, B, A, solid);
    this.face(name, role, paint, a, A, B, b, solid);
    this.face(name, role, paint, b, B, D, d, solid);
    this.face(name, role, paint, d, D, E, e, solid);
    this.face(name, role, paint, e, E, A, a, solid);
  }
  /** @returns Exactly one draw per used finish per inspection layer. Part
   * centres are extent midpoints over all emitted faces, never just a first
   * triangle centroid that shifts with retessellation. Call once. */
  finish(): GalleryMesh[] {
    for (const [
      id,
      {
        role,
        parent,
        bounds: { min, max },
      },
    ] of this.labels) {
      const base = this.centres.get(parent);
      if (!base) throw RangeError("Missing installation: " + id);
      const centre = (j: 0 | 1 | 2) => (max[j] + min[j]) / 2 - base[j];
      this.parts.push({
        id: local(id),
        type: key("part." + role),
        parent: local(parent),
        pose: { ...origin, position: [centre(0), centre(1), centre(2)] },
      });
    }
    return Array.from(this.charts.values(), (g) => ({
      ...this.coating[g.paint],
      material: key("finish." + g.paint),
      part: g.part,
      surfaces: g.ranges,
      positions: new Float32Array(g.positions),
      normals: new Float32Array(g.normals),
      indices:
        g.positions.length < 196605 ? new Uint16Array(g.indices) : new Uint32Array(g.indices),
    }));
  }
}
