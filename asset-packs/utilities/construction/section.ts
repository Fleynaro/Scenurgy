import {
  applyPose,
  rotateVector,
  type GeometryBatch,
  type GalleryGeometryQuality as Tier,
  type LocalPose,
  type SurfaceRange,
} from "@scenurgy/asset-sdk";
import type { LocalId, Vec3 } from "@scenurgy/contracts";
import { local, type Stock } from "./controls";

export type Level = 0 | 1 | 2;
/** Base stock extrudes along local Y. A through bore is modelled by a second
 * inward-facing shell and two annuli, never by painting a disk black. */
export interface Section {
  /** Physical use determines which edges may be dressed. */ readonly role: string;
  /** Stable owner and surface slot. */ readonly id: LocalId;
  /** Centre and proper rotation to asset space. */ readonly pose: LocalPose;
  /** Starting full X and Z dimensions; full axial length Y. */ readonly size: Vec3;
  /** Uniform end-to-start section ratio. */ readonly taper: number;
  /** Constant bore relative to starting width, zero for closed stock. */ readonly bore: number;
  /** Fine for small turned details; hex keeps flats even at distance. */
  readonly shape: "box" | "round" | "fine" | "hex";
}
/** A station travels from bottom to top in unit height. A returned lip
 * may double back into a solid end. Never return into a hollow section:
 * the bore radius and both annular seats are physical features. */
type Station = readonly [height: number, scale: number, slope?: number];

/** @param s - Stock with a semantic role, not a preset or model name.
 * @param tier - Near-only finish. Uniform stock needs no extra profile. */
function pressing(s: Section, tier: Tier): readonly Station[] | undefined {
  if (tier !== "high" && tier !== "ultra") return;
  const ultra = tier === "ultra";
  if (s.role === "crown" && s.taper < 1 && !s.bore) {
    // A spun crown starts tangent to the barrel and keeps the real top
    // landing for its fastener. Share the analytic derivative across bands.
    const count = ultra ? 10 : 5;
    return Array.from({ length: count + 1 }, (_, i): Station => {
      const t = i / count;
      return [t, 1 - (1 - s.taper) * t * t, -2 * (1 - s.taper) * t];
    });
  }
  if (s.role === "insulator")
    return ultra
      ? [
          [0, 0.86],
          [0.12, 1],
          [0.29, 1],
          [0.65, 0.65],
          [1, s.taper],
        ]
      : [
          [0, 1],
          [0.3, 1],
          [1, s.taper],
        ];
  if (!s.bore && s.taper === 1 && (s.role === "badge" || s.role === "hub" || s.shape === "hex")) {
    // Chamfer the flats but do not turn hex hardware into cylinders. A
    // stamped recess is part of the metal itself and owns no extra draw.
    return ultra
      ? [
          [0, 1],
          [0.88, 1],
          [1, 0.89],
          [1, 0.6],
          [0.87, 0.51],
        ]
      : [
          [0, 1],
          [0.88, 1],
          [1, 0.89],
        ];
  }
  if (s.role === "lamp" && !s.bore)
    return ultra
      ? [
          [0, 1],
          [0.42, 1],
          [0.74, 0.93],
          [0.93, 0.72],
          [1, 0.42],
        ]
      : [
          [0, 1],
          [0.67, 1],
          [1, 0.71],
        ];
  if (s.taper !== 1) return;
  // Rolled cast edges, panel returns and fitted lips only. Avoid multiplying
  // every fin, split pin and repeated thin guard wire by another ring.
  switch (s.role) {
    case "case":
    case "frame":
    case "door":
    case "handle":
    case "hinge":
    case "cap":
    case "flange":
    case "rim":
    case "collar":
    case "base":
    case "beam":
    case "tap":
    case "outlet":
    case "foot":
    case "bar":
    case "skirt":
    case "sleeve":
    case "visor":
      break;
    default:
      return;
  }
  const [x, y, z] = s.size;
  // Bound both the tangent length and radial bite. In particular an
  // access-cover tread can be much thinner than the casting below it.
  const d = Math.min(0.18 * y, 0.07 * Math.min(x, z), 0.2 * (1 - s.bore) * Math.min(x, z));
  const h = d / y,
    r = (2 * d) / Math.max(x, z);
  if (d < 0.00015 || r * Math.min(x, z) < 0.00006) return;
  return ultra
    ? [
        [0, 1 - r],
        [0.293 * h, 1 - 0.293 * r],
        [h, 1],
        [1 - h, 1],
        [1 - 0.293 * h, 1 - 0.293 * r],
        [1, 1 - r],
      ]
    : [
        [0, 1 - r],
        [h, 1],
        [1 - h, 1],
        [1, 1 - r],
      ];
}

/** Near budgets apply only to visual sampling. The fixed survey stations
 * at Mid and Far keep native placement providers and their bounds unchanged. */
const near = {
  eco: { round: 20, fine: 8, box: 8, hex: 6 },
  standard: { round: 32, fine: 12, box: 12, hex: 6 },
  high: { round: 48, fine: 16, box: 16, hex: 6 },
  ultra: { round: 72, fine: 24, box: 24, hex: 6 },
} as const;
const mid = { round: 16, fine: 8, box: 8, hex: 6 };
const far = { round: 8, fine: 6, box: 4, hex: 6 };

/** @param s - Profile and bore. @param l - Requested level.
 * @param tier - Local welded stock budget, independent of material quality.
 * @returns Counts for the same section used by the writer. Each additional
 * band contributes four side vertices and two triangles per sector. */
export function measure(s: Section, l: Level, tier: Tier = "standard") {
  const quality = l === 0 ? tier : "standard";
  const sides = (l === 0 ? near[quality] : l === 1 ? mid : far)[s.shape];
  const profile = pressing(s, quality);
  const extra = (profile?.length ?? 2) - 2;
  return {
    sides,
    profile,
    vertices: (s.bore > 0 ? 16 * sides : 6 * sides + 2) + 4 * sides * extra,
    triangles: (s.bore > 0 ? 8 * sides : 4 * sides) + 2 * sides * extra,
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
 * @param tier - Admitted inspection detail, Standard for signed requests.
 * @returns One batch with exact transferable allocation and contiguous surface ranges. */
export function draw(
  finish: Stock,
  rows: readonly Section[],
  level: Level,
  signal: AbortSignal,
  tier: Tier = "standard",
): GeometryBatch {
  let vertices = 0,
    triangles = 0;
  for (const s of rows) {
    const c = measure(s, level, tier);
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
      section = measure(s, level, tier),
      n = section.sides,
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
    const curved = s.shape === "round" || s.shape === "fine";
    const profile: readonly Station[] = section.profile ?? [
      [0, 1],
      [1, s.taper],
    ];
    const lo = profile[0],
      hi = profile[profile.length - 1];
    if (!lo || !hi) throw Error("Missing utility profile");
    const lower = s.bore ? 0 : put([0, -h, 0], bottom),
      upper = s.bore ? 0 : put([0, (2 * hi[0] - 1) * h, 0], top);
    const stride = 4 * (profile.length - 1) + 2;
    for (let i = 0; i < n; i++) {
      const [x, z] = rim(s, n, i),
        [u, w] = rim(s, n, (i + 1) % n);
      // On dressed rectangular stock smooth only the quarter-circle
      // corners. At each endpoint its normal agrees with the planar run.
      const tangent = (
        px: number,
        pz: number,
        index: number,
        rise: number,
        run: number,
        sign = 1,
      ) => {
        let nx = curved ? px / s.size[0] ** 2 : w - z;
        let nz = curved ? pz / s.size[2] ** 2 : x - u;
        if (s.shape === "box" && n > 12) {
          const k = n / 4,
            angle = ((Math.floor(index / k) + (index % k) / (k - 1)) * Math.PI) / 2;
          nx = Math.cos(angle);
          nz = Math.sin(angle);
        }
        // The sign of rise also handles the inner wall of a stamped
        // recess. A horizontal return has no radial normal component.
        return normal(
          sign * rise * nx,
          (sign * (run === 0 ? 0 : -run) * (nx * px + nz * pz)) / (2 * h),
          sign * rise * nz,
        );
      };
      const station = ([height, k]: Station, px: number, pz: number): Vec3 => [
        px * k,
        height === 0 ? -h : height === 1 ? h : (2 * height - 1) * h,
        pz * k,
      ];
      const a = station(lo, x, z),
        b = station(hi, x, z),
        c = station(hi, u, w),
        d = station(lo, u, w);
      if (!section.profile) {
        // Common path (all World and distant geometry): no per-band
        // sampling and no duplicate evaluations at either end of the run.
        const start = v,
          left = tangent(x, z, i, 1, s.taper - 1),
          right = tangent(u, w, i + 1, 1, s.taper - 1);
        put(a, left);
        put(b, left);
        put(c, right);
        put(d, right);
        triangle(start, start + 1, start + 2);
        triangle(start, start + 2, start + 3);
      } else {
        let previous = lo;
        for (let band = 1; band < profile.length; band++) {
          const next = profile[band];
          if (!next) throw Error("Missing utility station");
          const rise = next[0] - previous[0],
            run = next[1] - previous[1];
          const direction = (ring: Station, px: number, pz: number, k: number) =>
            tangent(px, pz, k, ring[2] === undefined ? rise : 1, ring[2] ?? run);
          const start = v;
          put(station(previous, x, z), direction(previous, x, z, i));
          put(station(next, x, z), direction(next, x, z, i));
          put(station(next, u, w), direction(next, u, w, i + 1));
          put(station(previous, u, w), direction(previous, u, w, i + 1));
          triangle(start, start + 1, start + 2);
          triangle(start, start + 2, start + 3);
          previous = next;
        }
      }
      if (!s.bore) {
        // Each sector ends with its two cap vertices. Wrap the seam to
        // sector zero regardless of how many bands precede those vertices.
        const next = i + 1 === n ? v - stride * i : v + stride;
        triangle(lower, put(a, bottom), next);
        triangle(upper, next + 1, put(b, top));
        continue;
      }
      // Inner radius stays fixed for a flared socket. Scaling it with the
      // outer taper would choke a through-hole at its narrow end.
      const innerTop = (p: number) => p * s.taper * (s.bore / s.taper);
      const ia: Vec3 = [x * s.bore, -h, z * s.bore],
        ib: Vec3 = [innerTop(x), h, innerTop(z)],
        ic: Vec3 = [innerTop(u), h, innerTop(w)],
        id: Vec3 = [u * s.bore, -h, w * s.bore];
      const left = tangent(x, z, i, 1, 0, -1),
        right = tangent(u, w, i + 1, 1, 0, -1);
      const first = v;
      put(ia, left);
      put(ib, left);
      put(ic, right);
      put(id, right);
      triangle(first, first + 2, first + 1);
      triangle(first, first + 3, first + 2);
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
