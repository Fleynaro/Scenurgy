import { rotateVector, validateLocalPose, type AttachmentPort } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { local, symbol } from "./identity";
import { moduleStrip, type Strip, type WalkwaySpec } from "./layout";

/** Extra profile data on the ordinary SDK attachment. Unlike a corridor
 * opening, a deck seam makes no assertion about a surrounding room or roof. */
export interface WalkwayPort extends AttachmentPort {
  /** Chord between the two actual walking-surface corners, metres. */ readonly width: number;
  /** Distance between the top plane and underside of the beam, metres. */ readonly thickness: number;
  /** Lower shoulder inset at the seam, metres per side. */ readonly inset: number;
}
export interface WalkwayJoin {
  /** Outward-facing socket on the annular stock. */ readonly ring: WalkwayPort;
  /** Matching, independently measured link cut. */ readonly link: WalkwayPort;
}
const tolerance = 0.0001;
const join = symbol("join");
/** @param s - Stock chart. @param name - Stable cut label. @param a - First tread corner.
 * @param b - Second corner. @param inside - A point on the stock side of the cut.
 * @returns Outward frame in assembly space, with +X normal, +Y vertical, +Z across.
 * Measuring the actual chord matters: an oblique orbital end is slightly
 * wider than its sweep's nominal radial band. No width is guessed from a radius. */
function port(s: Strip, name: string, a: Vec3, b: Vec3, inside: Vec3): WalkwayPort {
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    width = Math.hypot(dx, dz),
    x = (a[0] + b[0]) / 2,
    z = (a[2] + b[2]) / 2;
  const sign = (x - inside[0]) * -dz + (z - inside[2]) * dx > 0 ? 1 : -1;
  const half = -Math.atan2(sign * dx, -sign * dz) / 2;
  if (!(width > 0)) throw new RangeError("No mating section");
  return {
    id: local(s.id + "." + name),
    part: local(s.id),
    contract: join,
    version: 1,
    required: true,
    tolerance,
    pose: { position: [x, a[1], z], rotation: [0, Math.sin(half), 0, Math.cos(half)] },
    width,
    thickness: s.p.thickness,
    inset: s.caps ? Math.min(0.12 * width, 0.6 * s.p.thickness) * s.p.bevel : 0,
  };
}
/** @param s - Finite open span or sweep. @param end - 0 selects the first end.
 * @returns Native datum of the actual endpoint. Midpoints on this chart lie in the assembly frame. */
function endPort(s: Strip, end: 0 | 1) {
  return port(s, end ? "out" : "in", s.at(end, 0), s.at(end, 1), s.at(end ? 0.98 : 0.02, 0.5));
}
/** @param s - Standalone module. @returns Two open ends. Uncut circular
 * stock has no real flat cut and cannot promise an arbitrary radial connection. */
export function openPorts(s: Strip): readonly WalkwayPort[] {
  return s.caps ? [endPort(s, 0), endPort(s, 1)] : [];
}
/** @param p - Deck-only contact contract. @returns Its forward axis; reject
 * upside-down surfaces even when their XY projection appears to coincide. */
function direction(p: WalkwayPort) {
  validateLocalPose(p.pose, "/walkway/port");
  const n = rotateVector([0, 1, 0], p.pose.rotation);
  if (
    p.contract !== join ||
    p.version !== 1 ||
    !(p.width > 0 && p.thickness > 0 && p.inset >= 0 && p.tolerance > 0) ||
    ![p.width, p.thickness, p.inset, p.tolerance].every(Number.isFinite) ||
    Math.hypot(n[0], n[1] - 1, n[2]) > 1e-6
  )
    throw new RangeError("Invalid walkway profile");
  return rotateVector([1, 0, 0], p.pose.rotation);
}
/** @param a - Fixed deck. @param b - Candidate mate in the same assembly frame.
 * @returns Normally only for coincident centres, opposite outward directions
 * and like-sized sections. Mismatched stock requires an explicit adapter. */
export function assertWalkwayJoin(a: WalkwayPort, b: WalkwayPort): void {
  const x = direction(a),
    y = direction(b),
    p = a.pose.position,
    q = b.pose.position;
  const limit = Math.min(tolerance, a.tolerance, b.tolerance);
  if (
    Math.max(
      Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]),
      Math.abs(a.width - b.width),
      Math.abs(a.thickness - b.thickness),
      Math.abs(a.inset - b.inset),
    ) > limit ||
    Math.hypot(x[0] + y[0], x[1] + y[1], x[2] + y[2]) > 1e-5
  )
    throw new RangeError("Incompatible walkway seam");
}
/** @param fixed - Existing outward port. @param next - Local span/arc with
 * dimensions but no placement. @param end - Which end of that module to mate.
 * @returns Rigid placement, never stretching the supplied stock or closing a hole.
 * The incoming arc's centre, not its mouth, is the datum used by moduleStrip. */
export function attachWalkway(
  fixed: WalkwayPort,
  next: Omit<WalkwaySpec, "x" | "y" | "z" | "yaw">,
  end: 0 | 1 = 0,
): WalkwaySpec {
  const zero = { ...next, x: 0, y: 0, z: 0, yaw: 0 };
  if (next.shape !== "span" && next.shape !== "arc") throw new RangeError("Deck has no open end");
  const a = direction(fixed),
    b = direction(endPort(moduleStrip(zero), end));
  const yaw = Math.atan2(-a[2], -a[0]) - Math.atan2(b[2], b[0]);
  const q = endPort(moduleStrip({ ...zero, yaw }), end).pose.position,
    p = fixed.pose.position;
  const placed = { ...next, x: p[0] - q[0], y: p[1] - q[1], z: p[2] - q[2], yaw };
  assertWalkwayJoin(fixed, endPort(moduleStrip(placed), end));
  return placed;
}
/** @param tracks - Paired ring/link sequence. @returns Two verified mating
 * pairs per link. The ring points come from clipped geometry, never a copy of
 * the link's position; either chart drifting will invalidate composition. */
export function orbitJoins(tracks: readonly Strip[]): readonly WalkwayJoin[] {
  const result: WalkwayJoin[] = [];
  for (let i = 0; i < tracks.length; i += 2) {
    const run = tracks[i + 1];
    if (!run) throw new RangeError("Missing orbital run");
    for (const end of [0, 1] as const) {
      const s = tracks[(i + 2 * end) % tracks.length];
      if (!s?.cuts) throw new RangeError("Missing orbital cut");
      const [a, b] = s.cuts[end];
      const ring = port(s, end ? "previous" : "next", s.at(a, 1), s.at(b, 1), s.at((a + b) / 2, 0));
      const link = endPort(run, end);
      assertWalkwayJoin(ring, link);
      result.push({ ring, link });
    }
  }
  return result;
}
