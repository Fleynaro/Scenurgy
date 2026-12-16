import type { SpacePose, Vec3 } from "../physics";

export const vaporPerCraft = 10;

interface VaporSlot {
  readonly id: string;
  readonly age: number;
  readonly span: number;
}

/** All trails share one fixed pool. A busy hull cannot saturate it even
 * with two failed bells; replace its oldest puff before borrowing another. */
export function claimVapor<T extends VaporSlot>(pool: readonly T[], id: string): T | undefined {
  let vacant: T | undefined, oldest: T | undefined, ownOldest: T | undefined, owned = 0;
  for (const p of pool) {
    if (p.age < 0) { vacant ??= p; continue; }
    const age = p.age / p.span;
    if (!oldest || age > oldest.age / oldest.span) oldest = p;
    if (p.id === id) {
      owned++;
      if (!ownOldest || age > ownOldest.age / ownOldest.span) ownOldest = p;
    }
  }
  return owned >= vaporPerCraft ? ownOldest : vacant ?? oldest;
}

/** @returns One world-frame velocity sampled at release. The pipe points
 * away from its own hull; its leak can billow toward the outer side of that
 * particular ring, independently of roll and camera orientation. */
export function vaporVelocity(
  ship: Pick<SpacePose, "position" | "velocity">,
  lip: Vec3,
  axis: Vec3,
  radius: number,
  seed: number,
): Vec3 {
  const x = lip.x - ship.position.x, y = lip.y - ship.position.y, z = lip.z - ship.position.z;
  const along = x * axis.x + y * axis.y + z * axis.z;
  let sx = x - axis.x * along, sy = y - axis.y * along, sz = z - axis.z * along;
  let size = Math.hypot(sx, sy, sz);
  if (size < 1e-5) {
    // A centrally mounted bell has no outboard direction. Choose a stable
    // normal plane rather than introducing a world-space gravity direction.
    const ref = Math.abs(axis.y) < .8 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
    const dot = ref.x * axis.x + ref.y * axis.y + ref.z * axis.z;
    sx = ref.x - dot * axis.x; sy = ref.y - dot * axis.y; sz = ref.z - dot * axis.z;
    size = Math.hypot(sx, sy, sz);
  }
  sx /= size; sy /= size; sz /= size;
  const tx = axis.y * sz - axis.z * sy, ty = axis.z * sx - axis.x * sz, tz = axis.x * sy - axis.y * sx;
  const phase = seed * Math.PI * 2;
  const fan = radius * (.67 + .68 * Math.cos(phase));
  const swirl = radius * 1.14 * Math.sin(phase);
  const jet = radius * (4.65 + 1.9 * seed);
  const inherited = .69 + .13 * seed;
  return {
    x: ship.velocity.x * inherited + axis.x * jet + sx * fan + tx * swirl,
    y: ship.velocity.y * inherited + axis.y * jet + sy * fan + ty * swirl,
    z: ship.velocity.z * inherited + axis.z * jet + sz * fan + tz * swirl,
  };
}
