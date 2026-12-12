import type { Vec3 } from "@scenurgy/contracts";
import { local } from "./identity";
import {
  decodeWalkwayParameters,
  defaults,
  reject,
  type Controls,
  type WalkwayParameters,
} from "./parameters";

/** Geometry-independent settings inherited by each component of a composite tier. */
type PaintAndSection = Partial<
  Omit<Controls, "length" | "width" | "radius" | "shape" | "yawDegrees" | "sweepDegrees">
>;
interface Datum extends PaintAndSection {
  /** Stable namespace chosen by the composing builder, never a draw index. */ readonly id: string;
  /** Metre datum: start for lines, centre for circles. */ readonly x: number;
  /** Elevation of the flush walking surface, not the soffit. */ readonly y: number;
  /** Metre datum in +Z. */ readonly z: number;
}
/** World-independent local module. Angles are radians, measured from +X toward +Z. */
export interface WalkwaySpec extends Datum {
  /** Signed heading for a line or first radius of a curve. */ readonly yaw: number;
  /** Centerline footprint family. A pad is a disc, a ring has a true aperture. */ readonly shape: Controls["shape"];
  /** Full walking width; pads use their radius instead. */ readonly width: number;
  /** Centre-line distance for a span in metres. */ readonly length?: number;
  /** Centre-line radius in metres except pads, where this is the outer edge. */ readonly radius?: number;
  /** Signed arc turn in radians; the ring owns a complete 2π. */ readonly sweep?: number;
}
/** Equal-spacing ring/link kit. A caller can compose many independent tiers or use one module. */
export interface WalkwayOrbit extends Datum {
  /** Radius to node centres, in metres. */ readonly orbitRadius: number;
  /** +X toward +Z, radians. */ readonly startYaw: number;
  /** Number of ring nodes and interconnecting curved spans. */ readonly count: number;
  /** Radius to the middle of each annular walking strip. */ readonly ringRadius: number;
  /** Full width around the aperture. */ readonly ringWidth: number;
  /** Full width between nodes. */ readonly linkWidth: number;
}
/** A continuous normalized chart shared by optical, structural and contact passes.
 * The inner rail of a pad reduces to the centre, so faces there are triangles. */
export interface Strip {
  /** Key scoped to this one annulus or span. */ readonly id: string;
  /** Checked low-level controls after standalone or composite placement. */ readonly p: WalkwayParameters;
  /** Reference centreline pitch base in metres. */ readonly run: number;
  /** Ordered samples, shared by every representation and contact. */ readonly stations: readonly number[];
  /** Annular outgoing/incoming chord parameters, only on a cut ring. */ readonly cuts?: readonly [
    readonly [number, number],
    readonly [number, number],
  ];
  /** Fill end cross-sections only on open, independent segments. */ readonly caps: boolean;
  /** @param t - Fraction along the path. @param u - Fraction across, inner to outer.
   * @param h - Signed offset from tread level in metres. @returns Metre position. */
  at(t: number, u: number, h?: number): Vec3;
  /** @param t - Station. @returns True for the side cut away at a joint. */
  opening(t: number): boolean;
}
export const tau = Math.PI * 2;
/** @param n - Positive interval count. @returns Explicit endpoints so seams are shared exactly. */
const knots = (n: number) => Array.from({ length: n + 1 }, (_, i) => i / n);
/** @param turns - Signed radians. @param r - Maximum radius.
 * @returns At least 64 sections per turn, more for large curves. A 32 m curve
 * uses 160 sections, limiting silhouette sagitta to approximately 6.2 mm. */
const segments = (turns: number, r: number) =>
  Math.ceil((Math.abs(turns) / tau) * Math.max(64, Math.ceil(28 * Math.sqrt(r))));
/** @param d - Composed datum. @param a - Requested orientation.
 * Keep addresses short enough for repeated member suffixes; reject remote
 * translations that would collapse millimetric strips after Float32 packing. */
function check(d: Datum, a: number) {
  if (
    local(d.id).length > 44 ||
    !Number.isFinite(a) ||
    Math.abs(a) > 1000 ||
    ![d.x, d.y, d.z].every((n) => Number.isFinite(n) && Math.abs(n) <= 512)
  )
    reject("placement");
}
/** @param a - Angular radians. @returns Canonical finite signed degrees suitable for a stored setting. */
function degrees(a: number) {
  return (Math.atan2(Math.sin(a), Math.cos(a)) * 180) / Math.PI;
}
/** @param s - Simple placement. @returns A local editable deck; no ambient hall or lighting dependency. */
export function moduleStrip(s: WalkwaySpec): Strip {
  const { id, shape, x, y, z, yaw, sweep, length, radius, width, ...style } = s;
  check(s, yaw);
  const p = decodeWalkwayParameters({
    ...style,
    shape,
    width,
    yawDegrees: degrees(yaw),
    radius: radius ?? defaults.radius,
    length: length ?? defaults.length,
    sweepDegrees: sweep === undefined ? defaults.sweepDegrees : (sweep / tau) * 360,
  });
  if (shape === "span") {
    const dx = Math.cos(yaw),
      dz = Math.sin(yaw);
    return {
      id,
      p,
      run: p.length,
      stations: [0, 1],
      caps: true,
      opening: () => false,
      at: (t, u, h = 0) => [
        x + dx * t * p.length - dz * (u - 0.5) * p.width,
        y + h,
        z + dz * t * p.length + dx * (u - 0.5) * p.width,
      ],
    };
  }
  const pad = shape === "pad",
    arc = shape === "arc",
    turn = arc ? (sweep ?? (p.sweepDegrees * tau) / 360) : tau,
    outer = pad ? p.radius : p.radius + p.width / 2,
    inner = pad ? 0 : p.radius - p.width / 2;
  return {
    id,
    p,
    run: Math.abs(turn) * p.radius,
    stations: knots(segments(turn, outer)),
    caps: arc,
    opening: () => false,
    at(t, u, h = 0) {
      // Reuse the literal seam angle to remove even floating-point cracks at a completed turn.
      const a = t === 1 && !arc ? yaw : yaw + t * turn,
        r = inner + u * (outer - inner);
      return [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r];
    },
  };
}
/** @param p - Standalone local assignment. @returns A centred span or a circle about the assembly origin. */
export function localStrip(p: WalkwayParameters): Strip {
  const { yawDegrees, sweepDegrees, ...s } = p;
  const yaw = (yawDegrees * tau) / 360,
    shift = p.shape === "span" ? -p.length / 2 : 0;
  return moduleStrip({
    ...s,
    id: "walk",
    x: shift * Math.cos(yaw),
    y: 0,
    z: shift * Math.sin(yaw),
    yaw,
    sweep: (sweepDegrees * tau) / 360,
  });
}
/** @param o - Independent tier assembly.
 * @returns Ring and link strips. A link is not sunk into a second, coplanar
 * annulus: the chord through the two analytic circle intersections cuts the
 * outer arc away. Both surfaces share this chord at each end, with no end cap.
 * The inner annular rail retains all of its samples, keeping the bore circular. */
export function orbitStrips(o: WalkwayOrbit): Strip[] {
  const {
    id,
    x,
    y,
    z,
    orbitRadius: R,
    startYaw,
    count,
    ringRadius,
    ringWidth,
    linkWidth,
    ...style
  } = o;
  check(o, startYaw);
  if (
    !Number.isSafeInteger(count) ||
    count < 3 ||
    count > 24 ||
    !Number.isFinite(R) ||
    R < 1 ||
    R > 128
  )
    reject("orbit");
  const p = decodeWalkwayParameters({
      ...style,
      shape: "ring",
      width: ringWidth,
      radius: ringRadius,
    }),
    link = decodeWalkwayParameters({ ...style, shape: "span", width: linkWidth }),
    r = ringRadius + ringWidth / 2,
    inner = r - ringWidth,
    step = tau / count;
  // At station spacing 2π/n the adjacent centres are 2R·sin(π/n)
  // apart. Require a real link between nodes and non-tangent intersections.
  if (r + 0.04 >= R * Math.sin(step / 2) || linkWidth / 2 + 0.04 >= r) reject("orbitClearance");
  /** @param radius - Inner or outer rail of the connecting route.
   * alpha is measured at the orbit centre; psi at the local node. */
  function intersection(radius: number) {
    const alpha = Math.acos((R * R + radius * radius - r * r) / (2 * R * radius)),
      psi = Math.atan2(radius * Math.sin(alpha), radius * Math.cos(alpha) - R);
    return { alpha, psi, radius };
  }
  const lo = intersection(R - linkWidth / 2),
    hi = intersection(R + linkWidth / 2),
    mid = (lo.psi + hi.psi) / 2,
    half = (lo.psi - hi.psi) / 2,
    chord = r * Math.cos(half);
  // Do not silently cut through the walking strip or spill into the aperture.
  if (
    !(
      chord > inner + 0.08 &&
      step > 2 * Math.max(lo.alpha, hi.alpha) + 1e-4 &&
      hi.psi > 0 &&
      lo.psi < Math.PI
    )
  )
    reject("orbitMouth");
  const exits = [hi.psi, lo.psi, tau - lo.psi, tau - hi.psi].map((a) => a / tau);
  // Discard a nearly coincident old station before inserting a cut, avoiding
  // microscopic facets where the two independently calculated samples meet.
  const stations = [
    ...knots(segments(tau, r)).filter((v) => exits.every((e) => Math.abs(e - v) > 1e-5)),
    ...exits,
  ].sort((a, b) => a - b);
  const offset = (t: number) => Math.abs(Math.min(t, 1 - t) * tau - mid);
  const opening = (t: number) => offset(t) <= half + 1e-9;
  const tracks: Strip[] = [];
  for (let i = 0; i < count; i++) {
    const a = startYaw + i * step,
      cx = x + R * Math.cos(a),
      cz = z + R * Math.sin(a);
    tracks.push({
      id: id + ".ring." + String(i),
      p,
      stations,
      opening,
      caps: false,
      run: tau * ringRadius,
      cuts: [
        [hi.psi / tau, lo.psi / tau],
        [(tau - lo.psi) / tau, (tau - hi.psi) / tau],
      ],
      at(t, u, h = 0) {
        const theta = t === 1 ? a : a + t * tau;
        // A radial ray at angle β meets the cut where d cos(β)=chord.
        const limit = opening(t) ? chord / Math.cos(offset(t)) : r,
          radius = inner + (limit - inner) * u;
        return [cx + radius * Math.cos(theta), y + h, cz + radius * Math.sin(theta)];
      },
    });
    const turn = step - lo.alpha - hi.alpha;
    tracks.push({
      id: id + ".link." + String(i),
      p: { ...link, shape: "arc", radius: R, sweepDegrees: (turn * 360) / tau },
      caps: false,
      run: R * turn,
      opening: () => false,
      stations: knots(Math.max(2, segments(turn, R + linkWidth / 2))),
      at(t, u, h = 0) {
        // Angular endpoints differ for the two rails of an annular link.
        // Interpolating their XZ positions, not the angles, yields the very
        // same planar cut as the ring's clipped outer chord above.
        const b = a + lo.alpha + t * (step - 2 * lo.alpha),
          c = a + hi.alpha + t * (step - 2 * hi.alpha);
        return [
          x + (1 - u) * lo.radius * Math.cos(b) + u * hi.radius * Math.cos(c),
          y + h,
          z + (1 - u) * lo.radius * Math.sin(b) + u * hi.radius * Math.sin(c),
        ];
      },
    });
  }
  return tracks;
}
