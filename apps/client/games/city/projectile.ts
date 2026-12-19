import { paneContact } from "@scenurgy/asset-runtime";
import type { Vec3 } from "@scenurgy/contracts";
import type { Instance } from "@scenurgy/generation-pack";
import type { DriveGround, GroundBlock } from "../drive/contact";

/** Game projectile in absolute metres. A rebase between ticks never moves the shot. */
export interface Rocket {
  /** Previous centre. */ point: Vec3;
  /** Metres per second. */ velocity: Vec3;
  /** Remaining simulated flight time in seconds. */ life: number;
}

/** Impact identity is absent on terrain or non-fracturable street furniture. */
export interface Impact {
  /** First contact on the segment in absolute metres. */ readonly point: Vec3;
  /** Exact occurrence id, including any page ownership prefix. */ readonly building?: string;
}

/** @param b - Current committed prism. @param from - Prior world centre.
 * @param d - Entire tick displacement. @returns First contact fraction, or
 * infinity for a miss. Clip all three slabs in member axes. A parallel ray
 * inside one slab imposes no constraint, including at a window edge. */
function sweep(b: GroundBlock, from: Vec3, d: Vec3) {
  const x = from[0] - b.x,
    z = from[2] - b.z,
    c = Math.cos(b.yaw),
    s = Math.sin(b.yaw);
  let start = 0,
    end = 1;
  const clip = (v: number, delta: number, lo: number, hi: number) => {
    if (Math.abs(delta) < 1e-10) return v >= lo && v <= hi;
    const a = (lo - v) / delta,
      t = (hi - v) / delta;
    start = Math.max(start, Math.min(a, t));
    end = Math.min(end, Math.max(a, t));
    return start <= end;
  };
  return clip(from[1], d[1], b.yMin, b.yMax) &&
    clip(x * c - z * s, d[0] * c - d[2] * s, -b.halfWidth, b.halfWidth) &&
    clip(x * s + z * c, d[0] * s + d[2] * c, -b.halfLength, b.halfLength)
    ? start
    : Infinity;
}

/** @param ground - Committed foreground only. @param shot - Mutated in place.
 * @param dt - Fixed simulation seconds. @returns An impact once, or no
 * impact while flying or on expiry. Owner id breaks coincident-face ties.
 * Sweep the grid before testing grade so a wall just above a downhill
 * endpoint still wins. No extrapolation across an unloaded page. */
export function flyRocket(ground: DriveGround, shot: Rocket, dt: number): Impact | undefined {
  if (shot.life <= 0) return;
  if (!(dt > 0 && dt <= 0.1)) throw RangeError("Invalid rocket tick");
  const t = Math.min(shot.life, dt),
    [vx, vy, vz] = shot.velocity,
    from = shot.point;
  const d: Vec3 = [vx * t, (vy - 4.905 * t) * t, vz * t];
  shot.velocity = [vx, vy - 9.81 * t, vz];
  shot.life -= t;
  const x = from[0] + d[0],
    z = from[2] + d[2];
  if (ground.covers && !ground.covers(x, z, 0)) {
    shot.life = 0;
    return;
  }
  let fraction = Infinity,
    id = "",
    building: string | undefined;
  ground.nearby(
    from[0] + d[0] / 2,
    from[2] + d[2] / 2,
    Math.hypot(d[0], d[2]) / 2,
    (b) => {
      if (b.yMin > Math.max(from[1], from[1] + d[1]) || b.yMax < Math.min(from[1], from[1] + d[1]))
        return;
      const f = b.pane ? paneContact(b.pane, from, d) : sweep(b, from, d);
      if (f < fraction || (f === fraction && b.id < id)) {
        fraction = f;
        id = b.id;
        building = "building" in b && typeof b.building === "string" ? b.building : undefined;
      }
    },
    true,
  );
  const grade = ground.sample(x, z);
  if (grade && from[1] + d[1] <= grade.y) {
    const f = d[1] < 0 ? Math.max(0, (grade.y - from[1]) / d[1]) : 0;
    if (f < fraction) {
      fraction = f;
      building = undefined;
    }
  }
  const u = Math.min(1, fraction);
  shot.point = [from[0] + u * d[0], from[1] + u * d[1], from[2] + u * d[2]];
  if (!Number.isFinite(fraction)) return;
  shot.life = 0;
  return { point: shot.point, ...(building && { building }) };
}

/** @param target - Native placement. @param point - Absolute impact.
 * @returns Local asset metres. Invert yaw only after removing world translation. */
export function localImpact(target: Pick<Instance, "yaw" | "at">, point: Vec3): Vec3 {
  const x = point[0] - target.at.x,
    z = point[2] - target.at.z,
    c = Math.cos(target.yaw),
    s = Math.sin(target.yaw);
  return [x * c - z * s, point[1] - target.at.y, x * s + z * c];
}
