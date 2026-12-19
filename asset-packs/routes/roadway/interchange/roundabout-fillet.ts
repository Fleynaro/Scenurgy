import type { Point, RoutePort } from "../../core/index";

type Boundary = { readonly inner: Point; readonly outer: Point; readonly width: number };
type Bank = { readonly mouth: RoutePort; readonly side: -1 | 1; readonly corner: Boundary };
const tau = 2 * Math.PI;
const xy = (c: Point, radius: number, yaw: number): Point =>
  [c[0] + radius * Math.sin(yaw), c[1], c[2] + radius * Math.cos(yaw)];
const locate = (c: Point, arm: RoutePort, x: number, z: number): Point =>
  [c[0] + x * arm.right[0] + z * arm.forward[0], c[1], c[2] + x * arm.right[2] + z * arm.forward[2]];
const localAxis = (c: Point, p: Point, v: Point) => (p[0] - c[0]) * v[0] + (p[2] - c[2]) * v[2];
const bearing = (c: Point, v: Point) => Math.atan2(v[0] - c[0], v[2] - c[2]);
const positive = (a: number) => ((a % tau) + tau) % tau;
const align = (a: number, around: number) => around + Math.atan2(Math.sin(a-around),Math.cos(a-around));
function quadratic(a: Point, b: Point, c: Point, t: number): Point {
  const u = 1 - t;
  return [u*u*a[0] + 2*u*t*b[0] + t*t*c[0], a[1],
    u*u*a[2] + 2*u*t*b[2] + t*t*c[2]];
}

/** Direction of circle contact dictated by the actual outer tyre envelope.
 * The curb begins in the straight public socket's own direction, then
 * approaches the roundabout tangent. If two corners overlap there's no fit. */
function tangent(c: Point, bank: Bank, radius: number, allowance: number) {
  const { corner, mouth, side } = bank;
  const x = localAxis(c, corner.inner, mouth.right);
  const z = localAxis(c, corner.inner, mouth.forward);
  const cut = Math.sqrt(radius * radius - x * x);
  if (!Number.isFinite(cut) || z < cut + 0.82) return;
  // Reduce the setback of the tangent control on oblique mouths, rather
  // than hiding an overlapping fillet underneath a painted splitter.
  const step = Math.min(0.42, Math.max(0.08, allowance * 0.48));
  const ctrl = locate(c, mouth, x, cut + step);
  const angle = bearing(c, ctrl);
  const length = Math.hypot(ctrl[0] - c[0], ctrl[2] - c[2]);
  const yaw = angle + side * Math.acos(radius / length);
  const az = bearing(c, locate(c, mouth, 0, 1));
  const minimum = Math.asin(Math.min(.94,(Math.abs(localAxis(c,corner.outer,mouth.right))+.20) /
    (radius + corner.width)));
  const onSide = Math.abs(align(yaw, az) - az);
  return az + side * Math.max(onSide,minimum);
}

/** Outer and inner passes share their radial tangent azimuth. Solving
 * H·T=R² places the control on the real arm kerb line AND on the circle's
 * tangent; this makes both ends curvature-compatible rather than bevelled. */
function path(c: Point, rail: Bank, radius: number, yaw: number, outer: boolean) {
  const p = outer ? rail.corner.outer : rail.corner.inner;
  const w = outer ? rail.corner.width : 0;
  const r = radius + w;
  const t = xy(c, r, yaw);
  const x = localAxis(c, p, rail.mouth.right);
  const fx = localAxis(c, t, rail.mouth.right) / r, fz = localAxis(c, t, rail.mouth.forward) / r;
  const at = localAxis(c, p, rail.mouth.forward);
  const z = (r - fx*x) / fz;
  if (!Number.isFinite(z) || fz < 0.39 || z < 0 || z > at - 0.18 ||
      Math.abs(localAxis(c, t, rail.mouth.forward) - z) < .045) return;
  const h = locate(c, rail.mouth, x, z);
  return (u: number) => u === 0 ? p : u === 1 ? t : quadratic(p, h, t, u);
}

/** A shaped gap between two real approach ends; never a filled fan between
 * straight arms. The central part of its exterior is an actual circular
 * kerb (same radius around the hub); each end is a distinct fillet between
 * the tangent of that curving kerb and the leg's own straight alignment.
 * Returns intermediate and last points; the caller already owns the first. */
export function roundaboutFillet(
  c: Point, a: Bank, b: Bank, aHeading: number, bHeading: number, radius: number,
): readonly Boundary[] | undefined {
  const separation = positive(bHeading - aHeading);
  // Wide three-arm splay works through a true circular arc; treat merges
  // or very acute four-arm sites as unsupported, not as a guessed curb.
  if (separation < Math.PI * .34 || separation > Math.PI * 1.18) return;
  const allowance = radius * Math.max(0, separation - Math.PI / 2);
  const ra = tangent(c, a, radius, allowance), rb = tangent(c, b, radius, allowance);
  if (ra === undefined || rb === undefined) return;
  const start = align(ra, aHeading), stop = align(rb, aHeading + separation);
  if (stop - start < .13 || stop - start > Math.PI * 1.1) return;
  const ai = path(c, a, radius, start, false), ao = path(c, a, radius, start, true);
  const bi = path(c, b, radius, stop, false), bo = path(c, b, radius, stop, true);
  if (!ai || !ao || !bi || !bo) return;
  const samples: Boundary[] = [];
  const steps = 6;
  for (let k = 1; k <= steps; k++)
    samples.push({ inner: ai(k/steps), outer: ao(k/steps), width: a.corner.width });
  const n = Math.ceil((stop - start) / (Math.PI / 32));
  for (let k = 1; k < n; k++) {
    const u = k / n, yaw = start + u*(stop-start);
    const width = a.corner.width*(1-u) + b.corner.width*u;
    samples.push({ inner: xy(c,radius,yaw), outer: xy(c,radius+width,yaw), width });
  }
  for (let k = steps; k >= 1; k--) {
    const u = k / steps;
    samples.push({ inner: bi(u), outer: bo(u), width: b.corner.width });
  }
  samples.push(b.corner);
  return samples;
}
