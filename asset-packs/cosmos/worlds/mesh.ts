import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { parseLocalId } from "@scenurgy/contracts";
import type { CosmosVec3 as V } from "../geometry";
import type { Body } from "./controls";

/** Right-handed angles: full turn in radians and one degree in radians. */
export const turn = 2 * Math.PI,
  degree = Math.PI / 180;
/** @param x - Physical shading/interpolation factor. @returns Display gamut, not input coercion. */
export function unit(x: number): number {
  return Math.max(0, Math.min(1, x));
}
/** @param start - Zero point. @param end - One point (may be lower for a falloff).
 * @param x - Sample. @returns Hermite ramp with a horizontal tangent at each edge. */
export function ramp(start: number, end: number, x: number): number {
  const t = unit((x - start) / (end - start));
  return t * t * (3 - 2 * t);
}
/** @param rgb - Packed sRGB8. @returns Linear reflectance; use the sRGB transfer curve before blending. */
export function pigment(rgb: number): V {
  const decode = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return [decode((rgb >>> 16) / 255), decode(((rgb >> 8) & 255) / 255), decode((rgb & 255) / 255)];
}
/** @param a - Linear colour. @param b - Second colour. @param t - Fraction of b. @returns Linear mixture. */
export function mix(a: V, b: V, t: number): V {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}
/** @param c - Linear pigment. @param k - Nonnegative exposure. @returns Luminance-adjusted pigment. */
export function shade(c: V, k: number): V {
  return [unit(c[0] * k), unit(c[1] * k), unit(c[2] * k)];
}
/** @param values - Packed numeric stream. @param i - Scalar index. @returns Required element.
 * Internal mistakes must not silently write NaN to transferable arrays. */
export function get(values: ArrayLike<number>, i: number): number {
  const v = values[i];
  if (v === undefined) throw new RangeError("Cosmos mesh index out of bounds");
  return v;
}
/** @param body - Orientation in degrees. @returns A cached rigid transform from body to inspector coordinates.
 * Longitude spins +X toward +Z around north. Roll about Z inclines the pole and equatorial rings together. */
export function frame(body: Body): (v: V) => V {
  const a = body.tilt * degree,
    b = body.longitude * degree,
    ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  return ([x, y, z]) => {
    const u = x * cb - z * sb;
    return [u * ca - y * sa, u * sa + y * ca, x * sb + z * cb];
  };
}
/** @param part - Stable semantic owner. @param firstIndex - Aligned stream offset. @param indexCount - Whole triangles.
 * @returns Exact index partition with a stable independently addressable slot. */
export function surface(part: string, firstIndex: number, indexCount: number) {
  return { part, slot: parseLocalId(part, "cosmos/worlds/slot"), firstIndex, indexCount };
}

/** Every shell starts at the same origin before translation; radial samples must stay positive. */
export interface Sample {
  /** Point in object coordinates, before spin and axial tilt. */
  readonly point: V;
  /** Linear RGB, already multiplied by the pigment response. */
  readonly color: V;
  /** Optical coverage in [0,1], defaults to opaque. */
  readonly alpha?: number;
  /** Optional child semantic facet, e.g. shelf versus deep sea. */
  readonly region?: string;
}

/** @param points - Transformed xyz, still centred at zero. @param faces - Outward triangles.
 * @returns Area-weighted normals on the actual relief, including both sides of the meridian.
 * Each vertex contributes the same face cross product, so area is intrinsic in its length. For
 * extreme contact necks a smoothed normal can point through an incident face. In those cases the
 * vertex radius vector is outward for *all* its faces: radial scaling and positive axial scales
 * preserve the sign of det(a,b,c) = a·((b-a)×(c-a)) of the undeformed unit sphere. */
function deriveNormals(points: Float32Array, faces: Uint16Array): Float32Array {
  const n = new Float32Array(points.length);
  for (let pass = 0; pass < 2; pass++)
    for (let j = 0; j < faces.length; j += 3) {
      const a = get(faces, j) * 3,
        b = get(faces, j + 1) * 3,
        c = get(faces, j + 2) * 3;
      const ux = get(points, b) - get(points, a),
        uy = get(points, b + 1) - get(points, a + 1),
        uz = get(points, b + 2) - get(points, a + 2);
      const vx = get(points, c) - get(points, a),
        vy = get(points, c + 1) - get(points, a + 1),
        vz = get(points, c + 2) - get(points, a + 2);
      const x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      for (const p of [a, b, c]) {
        if (!pass) {
          n[p] = get(n, p) + x;
          n[p + 1] = get(n, p + 1) + y;
          n[p + 2] = get(n, p + 2) + z;
        } else if (get(n, p) * x + get(n, p + 1) * y + get(n, p + 2) * z <= 0) {
          n[p] = get(points, p);
          n[p + 1] = get(points, p + 1);
          n[p + 2] = get(points, p + 2);
        }
      }
    }
  for (let i = 0; i < n.length; i += 3) {
    const x = get(n, i),
      y = get(n, i + 1),
      z = get(n, i + 2),
      r = Math.hypot(x, y, z);
    n[i] = x / r;
    n[i + 1] = y / r;
    n[i + 2] = z / r;
  }
  return n;
}

/** @param body - Common local axes and orientation.
 * @param segments - Even longitude count, clamped by design to 320 for unsigned 16-bit vertices.
 * @param style - Stable parent group and SDK material.
 * @param sample - Direction-space displacement, paint and optional child owner.
 * @param origin - Centre in oriented display metres, used for satellites and fragments.
 * @returns Closed sphere topology with one vertex at each pole, no open seam, one draw.
 * Grouping complete triangles by majority owner prevents per-biome draw overhead. A 3-way tie
 * uses the leading vertex. Unresolved small features merge into the parent at distant LOD. */
export function shell(
  body: Body,
  segments: number,
  style: Pick<
    GalleryMesh,
    "part" | "material" | "roughness" | "metallic" | "opacity" | "clearFinish"
  >,
  sample: (d: V) => Sample,
  origin: V = [0, 0, 0],
): GalleryMesh {
  if (!Number.isSafeInteger(segments) || segments < 6 || segments > 320 || segments % 2 !== 0)
    throw new RangeError("Invalid shell tessellation");
  const rows = segments / 2,
    count = 2 + (rows - 1) * segments,
    orient = frame(body);
  const positions = new Float32Array(3 * count),
    colors = new Float32Array(4 * count),
    owners: string[] = [];
  let i = 0;
  for (let row = 0; row <= rows; row++) {
    const pole = row === 0 || row === rows,
      latitude = Math.PI * (0.5 - row / rows),
      r = pole ? 0 : Math.cos(latitude),
      y = Math.sin(latitude);
    for (let j = 0; j < (pole ? 1 : segments); j++, i++) {
      const a = (turn * j) / segments;
      const { point, color, alpha = 1, region } = sample([r * Math.cos(a), y, r * Math.sin(a)]);
      positions.set(orient(point), i * 3);
      colors.set(color, i * 4);
      colors[i * 4 + 3] = alpha;
      owners.push(region ? style.part + "." + region : style.part);
    }
  }
  // Horizontal wrap is modular, not a second row of almost coincident seam vertices.
  const at = (row: number, j: number) =>
    row === 0 ? 0 : row === rows ? count - 1 : 1 + (row - 1) * segments + (j % segments);
  const groups = new Map<string, number[]>();
  const triangle = (a: number, b: number, c: number) => {
    const owner = (owners[b] === owners[c] ? owners[b] : owners[a]) ?? style.part;
    let group = groups.get(owner);
    if (!group) {
      group = [];
      groups.set(owner, group);
    }
    group.push(a, b, c);
  };
  for (let row = 0; row < rows; row++)
    for (let j = 0; j < segments; j++) {
      // Increasing longitude followed by decreasing latitude yields outward CCW faces.
      const a = at(row, j),
        b = at(row, j + 1),
        c = at(row + 1, j),
        d = at(row + 1, j + 1);
      if (row > 0) triangle(a, b, c);
      if (row + 1 < rows) triangle(b, d, c);
    }
  const indices = new Uint16Array(6 * segments * (rows - 1)),
    surfaces = [];
  let offset = 0;
  for (const [part, group] of groups) {
    indices.set(group, offset);
    surfaces.push(surface(part, offset, group.length));
    offset += group.length;
  }
  const normals = deriveNormals(positions, indices);
  for (let j = 0; j < positions.length; j += 3) {
    positions[j] = get(positions, j) + origin[0];
    positions[j + 1] = get(positions, j + 1) + origin[1];
    positions[j + 2] = get(positions, j + 2) + origin[2];
  }
  return { ...style, positions, indices, normals, colors, color: [1, 1, 1], surfaces };
}
