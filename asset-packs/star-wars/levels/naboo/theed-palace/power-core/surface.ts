import type { GalleryMesh, SurfaceRange } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { Vec3 } from "@scenurgy/contracts";
import type { HallControls, HallDetail } from "./controls";

export const tau = 2 * Math.PI;
/** @param n - Packed sRGB8. @returns Three normalized sRGB components, never linear light. */
const rgb = (n: number): Vec3 => [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
/** @param c - Admitted coatings and light. @returns One finish per actual
 * response; opacity, emission and metallicity are not inferred from hue. */
function palette(c: HallControls) {
  const alloy = (color: number, metallic = 0.34, roughness = 0.52) => ({
    color: rgb(color),
    metallic,
    roughness,
    weathering: 0.12,
  });
  const light = (color: number, emission: number, opacity = 1) => ({
    color: rgb(color),
    metallic: 0,
    roughness: 0.45,
    emission,
    opacity,
  });
  // A warmer white centre and a wider, faint outer skin separate the bright
  // filament from the coloured penumbra. No actor collider follows this light.
  const axis = (t: number) => rgb(c.beamColor).map((v) => Math.round(255 * (v + (1 - v) * t)));
  const tint = (t: number) => {
    const [r = 0, g = 0, b = 0] = axis(t);
    return (r << 16) | (g << 8) | b;
  };
  return {
    plate: alloy(c.wallColor),
    navy: alloy(0x233144),
    recess: alloy(0x131d29),
    rib: alloy(0x182331),
    cabinet: alloy(0x427091),
    lip: alloy(0x7596ac),
    silver: alloy(0x9eafc2, 0.62, 0.32),
    aluminum: alloy(0x71869b, 0.47),
    deck: alloy(c.deckColor),
    seam: alloy(0x161922),
    panel: alloy(0x343942),
    ochre: { ...alloy(c.stoneColor, 0, 0.81), weathering: 0.24 },
    mortar: alloy(0x795f49, 0, 0.85),
    pearl: light(c.lightColor, 1.1),
    pale: light(0xb8defd, 0.8),
    red: light(0xfe544b, 1.3),
    core: { ...light(tint(0.22), c.glow, c.opacity), frontFacesOnly: true as const },
    veil: { ...light(c.beamColor, 0.42 * c.glow, 0.25 * c.opacity), frontFacesOnly: true as const },
    glint: light(tint(0.4), 1.35 * c.glow, 0.56 * c.opacity),
  };
}
export type Paint = keyof ReturnType<typeof palette>;
type Draw = {
  readonly part: string;
  readonly paint: Paint;
  readonly points: number[];
  readonly normals: number[];
  readonly indices: number[];
  readonly ranges: (SurfaceRange & { part: string })[];
};
/** @param p - World origin. @param yaw - XZ direction from +X toward +Z.
 * @param x - Along. @param y - Up. @param z - Perpendicular; same units.
 * @returns Proper rigid frame; no reflected winding on the far side. */
export function local(p: Vec3, yaw: number, x: number, y: number, z: number): Vec3 {
  const co = Math.cos(yaw),
    si = Math.sin(yaw);
  return [p[0] + x * co - z * si, p[1] + y, p[2] + x * si + z * co];
}
/** Light-weight structural mesh emitter. All tapered quads are planar. Keep
 * optical IDs at the source and coalesce adjacent triangles with one owner,
 * rather than issuing a renderer draw for each distinguishable light. */
export class HallSurface {
  private readonly groups = new Map<string, Draw>();
  readonly contact: number[] = [];
  readonly colors: ReturnType<typeof palette>;
  /** Inspection mask is metadata only; physical assembly always stays intact. */
  section = "hall.perimeter";
  /** @param c - Validated dimensions. @param lod - The only detail to construct. */
  constructor(
    readonly c: HallControls,
    readonly lod: HallDetail,
  ) {
    this.colors = palette(c);
  }
  /** @param id - Stable local owner. @param paint - Prepared material channel.
   * @param a - First vertex. @param b - Second vertex. @param d - Third vertex.
   * @param e - Optional fourth vertex. @param solid - Retain in static contact.
   * @returns After winding and exact index ownership have been recorded. */
  face(id: string, paint: Paint, a: Vec3, b: Vec3, d: Vec3, e?: Vec3, solid = false) {
    const key = this.section + "." + paint;
    let draw = this.groups.get(key);
    if (!draw) {
      draw = { part: this.section, paint, points: [], indices: [], normals: [], ranges: [] };
      this.groups.set(key, draw);
    }
    const x = b[0] - a[0],
      y = b[1] - a[1],
      z = b[2] - a[2],
      u = d[0] - a[0],
      v = d[1] - a[1],
      w = d[2] - a[2];
    const nx = y * w - z * v,
      ny = z * u - x * w,
      nz = x * v - y * u,
      n = Math.hypot(nx, ny, nz);
    if (!(n > 1e-9)) throw new RangeError("Collapsed power hall face: " + id);
    const index = draw.points.length / 3,
      firstIndex = draw.indices.length,
      count = e ? 6 : 3,
      part = "hall." + id;
    draw.points.push(...a, ...b, ...d);
    draw.indices.push(index, index + 1, index + 2);
    if (solid) this.contact.push(...a, ...b, ...d);
    if (e) {
      draw.points.push(...e);
      draw.indices.push(index, index + 2, index + 3);
      if (solid) this.contact.push(...a, ...d, ...e);
    }
    for (let i = 0; i < (e ? 4 : 3); i++) draw.normals.push(nx / n, ny / n, nz / n);
    const last = draw.ranges.at(-1);
    if (last?.part === part)
      draw.ranges[draw.ranges.length - 1] = { ...last, indexCount: last.indexCount + count };
    else
      draw.ranges.push({
        part,
        slot: parseLocalId(part + "." + paint, ""),
        firstIndex,
        indexCount: count,
      });
  }
  /** @param id - Stable component. @param paint - Finish. @param p - Centre.
   * @param size - Full X/Y/Z extents. @param yaw - Radians +X to +Z.
   * @param solid - Structural contact. @param shift - Shift top in local X/Z;
   * service flares and sloping buttresses are shears, not rotated boxes.
   * @returns After six outward CCW faces, each sharing one surface ID. */
  box(
    id: string,
    paint: Paint,
    p: Vec3,
    size: Vec3,
    yaw = 0,
    solid = false,
    shift: readonly [number, number] = [0, 0],
  ) {
    const [x, y, z] = size;
    if (!(Math.min(...size) > 0)) throw new RangeError("Invalid hall box " + id);
    const point = (sx: number, sy: number, sz: number) =>
      local(
        p,
        yaw,
        (sx * x) / 2 + (sy * shift[0]) / 2,
        (sy * y) / 2,
        (sz * z) / 2 + (sy * shift[1]) / 2,
      );
    const a = point(-1, -1, -1),
      b = point(1, -1, -1),
      d = point(1, -1, 1),
      e = point(-1, -1, 1);
    const A = point(-1, 1, -1),
      B = point(1, 1, -1),
      D = point(1, 1, 1),
      E = point(-1, 1, 1);
    this.face(id, paint, a, b, d, e, solid);
    this.face(id, paint, A, E, D, B, solid);
    this.face(id, paint, a, A, B, b, solid);
    this.face(id, paint, b, B, D, d, solid);
    this.face(id, paint, d, D, E, e, solid);
    this.face(id, paint, e, E, A, a, solid);
  }
  /** @param id - Column address. @param paint - Finish. @param x - Centre X.
   * @param z - Centre Z. @param lo - Lower face. @param hi - Upper face.
   * @param r - Radius. @param sides - Deterministic segment count.
   * @param capped - Close exposed ends. @param solid - LOD-invariant contact.
   * @returns After axis-aligned cylinder or optical sleeve. */
  tube(
    id: string,
    paint: Paint,
    x: number,
    z: number,
    lo: number,
    hi: number,
    r: number,
    sides: number,
    capped = true,
    solid = false,
  ) {
    const point = (i: number, y: number): Vec3 => [
      x + r * Math.cos((tau * i) / sides),
      y,
      z + r * Math.sin((tau * i) / sides),
    ];
    for (let i = 0; i < sides; i++) {
      const a = point(i, lo),
        b = point(i, hi),
        d = point(i + 1, hi),
        e = point(i + 1, lo);
      this.face(id, paint, a, b, d, e, solid);
      if (capped) {
        this.face(id, paint, [x, lo, z], a, e, undefined, solid);
        this.face(id, paint, [x, hi, z], d, b, undefined, solid);
      }
    }
  }
  /** @returns One transferable draw per inspection group and PBR finish. */
  draws(): GalleryMesh[] {
    return Array.from(this.groups.values(), (g) => ({
      part: g.part,
      material: "star-wars:hall." + g.paint,
      ...this.colors[g.paint],
      positions: new Float32Array(g.points),
      normals: new Float32Array(g.normals),
      indices:
        g.points.length / 3 < 65536 ? new Uint16Array(g.indices) : new Uint32Array(g.indices),
      surfaces: g.ranges,
    }));
  }
}
