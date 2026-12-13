import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId, type Vec3 } from "@scenurgy/contracts";
import { limestone } from "./limestone";
import type { HangarControls, Detail } from "./controls";

/** Positive bearing takes the local +X axis toward world +Z. Even opposite
 * berths use this rotation rather than a reflection, preserving CCW winding.
 * @param at - Local datum. @param yaw - Bearing in radians.
 * @param x - Forward metres. @param y - Up metres. @param z - Across metres.
 * @returns World position in the same frame as the Levels socket. */
export function frame(at: Vec3, yaw: number, x: number, y: number, z: number): Vec3 {
  const c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [at[0] + x * c - z * s, at[1] + y, at[2] + x * s + z * c];
}
/** sRGB pigments, not intensity. Lit glass is emissive, while the pale stone
 * stays diffuse even for identical input colours. Separate shades supply
 * permanent crevice occlusion without painting the wall with a view or ship.
 * @param c - Pigments and response. @returns PBR coats indexed by material. */
function finishes(c: HangarControls) {
  const coat = (n: number, shade: number, metallic: number, roughness: number, emission = 0) => {
    const v = (bits: number) => Math.min(1, (((n >>> bits) & 255) / 255) * shade);
    return {
      color: [v(16), v(8), v(0)] as const,
      metallic,
      roughness,
      emission,
      weathering: emission ? 0 : c.wear,
      weatheringScale: 0.7,
    };
  };
  return {
    stone: coat(c.stone, 1.11, 0, 0.79),
    cap: coat(c.stone, 1.11, 0, 0.68),
    shadow: coat(c.stone, 0.64, 0, 0.84),
    joint: coat(c.stone, 0.48, 0, 0.85),
    shaft: coat(c.alloy, 1.38, 0.38, 0.42),
    collar: coat(c.alloy, 0.58, 0.51, 0.43),
    plate: coat(c.floor, 1, 0.26, 0.51),
    seam: coat(c.floor, 1.39, 0.3, 0.47),
    dark: coat(0x17191d, 1, 0.27, 0.56),
    void: coat(0x07090d, 1, 0.1, 0.97),
    gold: coat(c.brass, 1, 0.55, 0.4),
    edge: coat(c.brass, 0.65, 0.54, 0.56),
    pearl: coat(c.light, 1, 0, 0.32, c.glow),
    red: coat(0xe94534, 1, 0, 0.35, c.glow),
  };
}
export type Paint = keyof ReturnType<typeof finishes>;
/** Draws are partitioned only where a genuine material response or the
 * inspection mask differs. A triangle hit still resolves to an occurrence. */
type Batch = {
  readonly section: string;
  readonly paint: Paint;
  readonly p: number[];
  readonly i: number[];
  readonly n: number[];
  readonly ranges: (SurfaceRange & { part: string })[];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
/** @param a - Nonzero axis. @returns Unit vector; fail before writing NaNs. */
function unit(a: Vec3): Vec3 {
  const d = Math.hypot(...a);
  if (!(d > 1e-9)) throw new RangeError("Collapsed hangar surface");
  return [a[0] / d, a[1] / d, a[2] / d];
}
/** Bounded, renderer-free emitter. The static contact stream is written only
 * for structural patches, never lamps, paint lines, or LOD-dependent trims. */
export class Masonry {
  readonly contact: number[] = [];
  readonly pigment: ReturnType<typeof finishes>;
  private readonly batches = new Map<string, Batch>();
  private faces = 0;
  section = "building";
  /** @param c - Validated data. @param lod - The single representation to emit. */
  constructor(
    readonly c: HangarControls,
    readonly lod: Detail,
    readonly assembly = false,
  ) {
    this.pigment = finishes(c);
  }
  /** @param id - Occurrence key. @param paint - PBR response. @param a -
   * First CCW point. @param b - Second. @param d - Third. @param e -
   * Optional fourth (planar). @param solid - Add same triangles to contact. */
  face(id: string, paint: Paint, a: Vec3, b: Vec3, d: Vec3, e?: Vec3, solid = false) {
    const key = this.section + "." + paint;
    let g = this.batches.get(key);
    if (!g) {
      g = { section: this.section, paint, p: [], n: [], i: [], ranges: [] };
      this.batches.set(key, g);
    }
    const normal = unit(cross(sub(b, a), sub(d, a)));
    const count = e ? 6 : 3,
      part = "hangar." + id,
      offset = g.i.length,
      v = g.p.length / 3;
    this.faces += count / 3;
    if (this.faces > 190000) throw new RangeError("Architecture triangle budget exhausted");
    g.p.push(...a, ...b, ...d);
    g.i.push(v, v + 1, v + 2);
    g.n.push(...normal, ...normal, ...normal);
    if (e) {
      g.p.push(...e);
      g.i.push(v, v + 2, v + 3);
      g.n.push(...normal);
    }
    if (solid) {
      this.contact.push(...a, ...b, ...d);
      if (e) this.contact.push(...a, ...d, ...e);
    }
    const last = g.ranges.at(-1);
    if (last?.part === part)
      g.ranges[g.ranges.length - 1] = { ...last, indexCount: last.indexCount + count };
    else
      g.ranges.push({
        part,
        slot: parseLocalId(part + "." + paint, ""),
        firstIndex: offset,
        indexCount: count,
      });
  }
  /** @param id - Occurrence. @param paint - Finish. @param p - Centre.
   * @param size - Full XYZ lengths. @param yaw - Bearing. @param solid -
   * Structural, not a trim. @param offset - Top relative to bottom along X,
   * a shear for sloping struts that keeps planar joints at both ends. */
  box(id: string, paint: Paint, p: Vec3, size: Vec3, yaw = 0, solid = false, offset = 0) {
    const [x, y, z] = size;
    if (!(Math.min(x, y, z) > 0)) throw new RangeError("Invalid hangar section " + id);
    const q = (i: number, j: number, k: number) =>
      frame(p, yaw, (i * x + j * offset) / 2, (j * y) / 2, (k * z) / 2);
    const a = q(-1, -1, -1),
      b = q(1, -1, -1),
      d = q(1, -1, 1),
      e = q(-1, -1, 1);
    const A = q(-1, 1, -1),
      B = q(1, 1, -1),
      D = q(1, 1, 1),
      E = q(-1, 1, 1);
    this.face(id, paint, a, b, d, e, solid);
    this.face(id, paint, A, E, D, B, solid);
    this.face(id, paint, a, A, B, b, solid);
    this.face(id, paint, b, B, D, d, solid);
    this.face(id, paint, d, D, E, e, solid);
    this.face(id, paint, e, E, A, a, solid);
  }
  /** @param id - Tube. @param paint - Finish. @param a - Start centre.
   * @param b - End centre. @param r - Radius. @param n - Radial resolution.
   * @param cap - End caps can be omitted where both ends enter masonry.
   * A perpendicular pair spans the circular section; switch guide axis at
   * vertical to avoid magnifying roundoff when crossing a nearly axial pair. */
  tube(
    id: string,
    paint: Paint,
    a: Vec3,
    b: Vec3,
    r: number,
    n = ([12, 8, 5] as const)[this.lod],
    cap = true,
  ) {
    const axis = unit(sub(b, a)),
      u = unit(cross(axis, Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0])),
      v = cross(axis, u);
    const ring = (p: Vec3, j: number): Vec3 => {
      const s = (2 * Math.PI * j) / n,
        h = r * Math.cos(s),
        k = r * Math.sin(s);
      return [p[0] + h * u[0] + k * v[0], p[1] + h * u[1] + k * v[1], p[2] + h * u[2] + k * v[2]];
    };
    for (let j = 0; j < n; j++) {
      const A = ring(a, j),
        B = ring(a, j + 1),
        C = ring(b, j + 1),
        D = ring(b, j);
      this.face(id, paint, A, B, C, D);
      if (cap) {
        this.face(id, paint, a, B, A);
        this.face(id, paint, b, D, C);
      }
    }
  }
  /** @param id - Ownership. @param paint - Coating. @param x - Centre X.
   * @param y - Visible top. @param z - Centre depth. @param dx - Full width.
   * @param dz - Full depth. Floor paint has no underside and no contact. */
  tile(id: string, paint: Paint, x: number, y: number, z: number, dx: number, dz: number) {
    this.face(
      id,
      paint,
      [x - dx / 2, y, z - dz / 2],
      [x - dx / 2, y, z + dz / 2],
      [x + dx / 2, y, z + dz / 2],
      [x + dx / 2, y, z - dz / 2],
    );
  }
  /** @returns Owned transferable buffers for this requested LOD only. */
  draws(): GalleryMesh[] {
    const sides = Array.from(this.batches.values()).some(
      (b) => b.section === "east" || b.section === "west",
    );
    const coat = sides ? limestone(this.c, this.lod) : undefined;
    return Array.from(this.batches.values(), (g) => {
      const positions = new Float32Array(g.p);
      const arcade =
        (g.section === "east" || g.section === "west") &&
        ["shaft", "stone", "cap", "shadow"].includes(g.paint);
      const stone = arcade && coat ? coat(positions, this.assembly ? this.c.bays : 1) : undefined;
      // The turntable's directional light is occluded by the solid vault.
      // Approximate broad indirect contact under the parked courier and at
      // the wall feet using existing deck vertices, never a transparent decal.
      const colors =
        this.assembly && g.section === "deck" && (g.paint === "plate" || g.paint === "seam")
          ? new Float32Array((4 * positions.length) / 3)
          : undefined;
      if (colors)
        for (let i = 0, k = 0; i < positions.length; i += 3, k += 4) {
          const x = Math.abs(positions[i] ?? 0),
            z = positions[i + 2] ?? 0;
          const span = 5 + 10 * Math.exp(-(((z + 8) / 13) ** 2));
          const ship = this.c.royal ? 0.52 * Math.exp(-((x / span) ** 2) - (z / 33) ** 4) : 0;
          const tint = 1 - ship - 0.33 * Math.exp(-Math.abs(this.c.span / 2 - x) / 3);
          colors[k] = tint;
          colors[k + 1] = tint;
          colors[k + 2] = tint;
          colors[k + 3] = 1;
        }
      return {
        part: "hangar." + g.section,
        material: "star-wars:theed-" + g.paint,
        ...this.pigment[g.paint],
        positions,
        ...(stone ? { surfaceMap: stone } : {}),
        ...(colors ? { colors } : {}),
        normals: new Float32Array(g.n),
        indices: g.p.length / 3 <= 65536 ? new Uint16Array(g.i) : new Uint32Array(g.i),
        surfaces: g.ranges,
      };
    });
  }
}
