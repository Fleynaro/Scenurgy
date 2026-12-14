import {
  applyPose,
  rotateVector,
  type GeometryBatch,
  type LocalPose,
  type SurfaceRange,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { local, type Stock } from "./controls";

export type Level = 0 | 1 | 2;
/** Base stock extrudes along local Y. A through bore is modelled by a second
 * inward-facing shell and two annuli, never by painting a disk black. */
export interface Section {
  /** Stable owner and surface slot. */ readonly id: LocalId;
  /** Centre and proper rotation to asset space. */ readonly pose: LocalPose;
  /** Starting full X and Z dimensions; full axial length Y. */ readonly size: Vec3;
  /** Uniform end-to-start section ratio. */ readonly taper: number;
  /** Constant bore relative to starting width, zero for closed stock. */ readonly bore: number;
  /** Fine for small turned details; hex keeps flats even at distance. */
  readonly shape: "box" | "round" | "fine" | "hex";
}
/** @param s - Profile and bore. @param l - Requested level. @returns Tessellation,
 * vertex and index counts. A solid end has a shared hub, an open end a quad per
 * sector. The side vertices split at seams so annuli and flats have sharp edges. */
export function measure(s: Section, l: Level) {
  const n =
    s.shape === "hex"
      ? 6
      : s.shape === "box"
        ? ([12, 8, 4] as const)
        : s.shape === "fine"
          ? ([12, 8, 6] as const)
          : ([32, 16, 8] as const);
  const sides = typeof n === "number" ? n : n[l];
  return {
    sides,
    vertices: s.bore > 0 ? 16 * sides : 6 * sides + 2,
    triangles: s.bore > 0 ? 8 * sides : 4 * sides,
  };
}
/** @param s - One member. @param n - Admitted section size. @param i - Winding
 * index. @returns X,Z rim point; increasing angle faces downward in XZ.
 * Rectangular stock rounds corners by 14% of the smaller half-span so a
 * narrow fin cannot lose its flat bearing surface. At far, keep true corners. */
function rim(s: Section, n: number, i: number): readonly [number, number] {
  const x = s.size[0] / 2,
    z = s.size[2] / 2;
  if (s.shape !== "box") {
    const a = (i * Math.PI * 2) / n;
    return [x * Math.cos(a), z * Math.sin(a)];
  }
  const k = n / 4,
    q = Math.floor(i / k),
    sx = q === 0 || q === 3 ? 1 : -1,
    sz = q < 2 ? 1 : -1;
  if (k === 1) return [sx * x, sz * z];
  const r = Math.min(x, z) * 0.14,
    a = ((q + (i % k) / (k - 1)) * Math.PI) / 2;
  return [sx * (x - r) + r * Math.cos(a), sz * (z - r) + r * Math.sin(a)];
}
/** @param x - X component. @param y - Y component. @param z - Z component.
 * @returns A unit direction; invalid stock fails before GPU allocation. */
function normal(x: number, y: number, z: number): Vec3 {
  const d = Math.hypot(x, y, z);
  if (!(d > 0)) throw RangeError("Collapsed utility face");
  return [x / d, y / d, z / d];
}

/** @param finish - A single appearance. @param rows - Ordered physical owners.
 * @param level - Requested level only. @param signal - Host cancellation fence.
 * @returns One batch with exact transferable allocation and contiguous surface ranges. */
export function draw(
  finish: Stock,
  rows: readonly Section[],
  level: Level,
  signal: AbortSignal,
): GeometryBatch {
  let vertices = 0,
    triangles = 0;
  for (const s of rows) {
    const c = measure(s, level);
    vertices += c.vertices;
    triangles += c.triangles;
  }
  const positions = new Float32Array(vertices * 3),
    normals = new Float32Array(vertices * 3);
  const indices =
    vertices <= 65536 ? new Uint16Array(triangles * 3) : new Uint32Array(triangles * 3);
  const surfaces: SurfaceRange[] = [];
  let v = 0,
    t = 0;
  for (const s of rows) {
    signal.throwIfAborted();
    const firstIndex = t,
      n = measure(s, level).sides,
      h = s.size[1] / 2;
    // Local +Y is axial; only the normal rotates, no translation or scaling.
    const put = (p: Vec3, d: Vec3) => {
      positions.set(applyPose(p, s.pose), 3 * v);
      normals.set(rotateVector(d, s.pose.rotation), 3 * v);
      return v++;
    };
    const triangle = (a: number, b: number, c: number) => {
      indices[t++] = a;
      indices[t++] = b;
      indices[t++] = c;
    };
    const bottom: Vec3 = [0, -1, 0],
      top: Vec3 = [0, 1, 0];
    const lower = s.bore ? 0 : put([0, -h, 0], bottom),
      upper = s.bore ? 0 : put([0, h, 0], top);
    const smooth = s.shape === "round" || s.shape === "fine";
    for (let i = 0; i < n; i++) {
      const [x, z] = rim(s, n, i),
        [u, w] = rim(s, n, (i + 1) % n);
      const a: Vec3 = [x, -h, z],
        b: Vec3 = [x * s.taper, h, z * s.taper],
        c: Vec3 = [u * s.taper, h, w * s.taper],
        d: Vec3 = [u, -h, w];
      const first = v;
      // For a tapered wall the radial normal also needs a Y component.
      // With radial normal (nx,nz) it must be perpendicular to b-a, so
      // ny=(1-taper)*(nx*x+nz*z)/height. Inner walls use the inverse sign.
      const tangent = (px: number, pz: number, k: number, sign: number) => {
        const nx = smooth ? px / s.size[0] ** 2 : w - z;
        const nz = smooth ? pz / s.size[2] ** 2 : x - u;
        return normal(
          sign * nx,
          (sign * k * (1 - s.taper) * (nx * px + nz * pz)) / (2 * h),
          sign * nz,
        );
      };
      const na = tangent(x, z, 1, 1),
        nc = tangent(u, w, 1, 1);
      put(a, na);
      put(b, na);
      put(c, nc);
      put(d, nc);
      triangle(first, first + 1, first + 2);
      triangle(first, first + 2, first + 3);
      if (!s.bore) {
        // Two rim vertices per sector, one for each cap. A forward index
        // reaches the next sector's cap vertices; the seam wraps to sector 0.
        const next = i + 1 === n ? first + 4 - 6 * i : first + 10;
        triangle(lower, put(a, bottom), next);
        triangle(upper, next + 1, put(b, top));
        continue;
      }
      // Inner radius stays fixed for a flared socket. Scaling it with the
      // outer taper would choke a through-hole at its narrow end.
      const inner = ([px, y, pz]: Vec3): Vec3 => {
        const k = s.bore / (y > 0 ? s.taper : 1);
        return [px * k, y, pz * k];
      };
      const ia = inner(a),
        ib = inner(b),
        ic = inner(c),
        id = inner(d);
      const left = tangent(x, z, 0, -1),
        right = tangent(u, w, 0, -1);
      put(ia, left);
      put(ib, left);
      put(ic, right);
      put(id, right);
      triangle(first + 4, first + 6, first + 5);
      triangle(first + 4, first + 7, first + 6);
      // Reverse upper annulus compared with the lower one: x cross z is -y.
      for (const [p, q, r, m, axis] of [
        [a, d, id, ia, bottom],
        [b, ib, ic, c, top],
      ] as const) {
        const start = put(p, axis);
        put(q, axis);
        put(r, axis);
        put(m, axis);
        triangle(start, start + 1, start + 2);
        triangle(start, start + 2, start + 3);
      }
    }
    surfaces.push({ slot: s.id, firstIndex, indexCount: t - firstIndex });
  }
  if (v !== vertices || t !== indices.length) throw Error("Utility section budget drift");
  return {
    id: local("draw." + finish),
    positions,
    normals,
    indices,
    surfaces,
    mapping: { kind: "triplanar", metresPerUnit: 0.25 },
  };
}
