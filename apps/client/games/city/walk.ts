import type { DriveGround, GroundBlock } from "../drive/contact";
import { contactReach, type DriveRig, type DriveSpawn } from "../drive/physics-contract";

/** Absolute sole (or parked rig origin) in metres; yaw turns +Z towards +X. */
export type WalkPose = DriveSpawn;
export type CarSize = Pick<DriveRig, "halfWidth" | "halfLength" | "height">;

/** Camera-relative axes in [-1,1]. The host owns keyboard handedness. */
export interface WalkInput {
  readonly right: number;
  readonly forward: number;
  readonly yaw: number;
  readonly running: boolean;
}

/** Nominal horizontal metres per second, shared by integration and gait retiming. */
export const footSpeed = { walk: 1.65, run: 5.4 } as const;

const radius = 0.31,
  height = 1.85,
  stepHeight = 0.27;
const footSamples = [
  [-0.16, 0],
  [0.16, 0],
  [0, -0.16],
  [0, 0.16],
] as const;

/** @param id - Stable session identity, retained across frame handoffs.
 * @param pose - Absolute stationary rig origin. @param size - Installed envelope.
 * @returns A solid, not breakaway street furniture; used by pedestrians and cars. */
export function parkedBlock(id: string, pose: WalkPose, size: CarSize): GroundBlock {
  return {
    id,
    x: pose.x,
    z: pose.z,
    yaw: pose.yaw,
    yMin: pose.y,
    yMax: pose.y + size.height,
    halfWidth: size.halfWidth,
    halfLength: size.halfLength,
  };
}

/** @param ground - Currently committed foreground. @param at - Previous deck reference.
 * @returns Supported soles, or no step at a drop, water, steep bank or unloaded edge.
 * Check the feet too: a valid centre alone lets a player balance on a seam. */
function support(ground: DriveGround, at: WalkPose): WalkPose | undefined {
  const { x, y, z, yaw } = at;
  if (!Number.isFinite(x + y + z + yaw) || (ground.covers && !ground.covers(x, z, radius))) return;
  const p = ground.sample(x, z, y);
  if (!p || !(p.ny >= 0.74 && Math.abs(p.y - y) <= stepHeight)) return;
  for (const [dx, dz] of footSamples) {
    const q = ground.sample(x + dx, z + dz, p.y);
    if (!q || !(q.ny >= 0.74 && Math.abs(q.y - p.y) <= stepHeight)) return;
  }
  return { x, y: p.y, z, yaw };
}

interface Hit {
  /** Fraction of one sweep; normal points away from the solid in world space. */
  t: number;
  nx: number;
  nz: number;
}

/** @param ground - Indexed static props. @param a - From soles. @param b - To soles.
 * @param parked - Only the session cars, excluding any active chassis.
 * @returns First hit on the whole path, including thin rotated props. Expand
 * the box by the body radius in blocker space, keeping corners conservative.
 * A zero-length sweep is also the static fit test for a door exit. */
function sweep(
  ground: DriveGround,
  a: WalkPose,
  b: WalkPose,
  parked: readonly GroundBlock[],
): Hit | undefined {
  const dx = b.x - a.x,
    dz = b.z - a.z;
  let first: Hit | undefined;
  const visit = (box: GroundBlock) => {
    if (box.yMax <= Math.min(a.y, b.y) + 0.02 || box.yMin >= Math.max(a.y, b.y) + height) return;
    const c = Math.cos(box.yaw),
      s = Math.sin(box.yaw);
    const x = (a.x - box.x) * c - (a.z - box.z) * s,
      z = (a.x - box.x) * s + (a.z - box.z) * c;
    const vx = dx * c - dz * s,
      vz = dx * s + dz * c;
    const w = box.halfWidth + radius,
      l = box.halfLength + radius;
    // Parallel and outside one slab means no intersection on the other axis can matter.
    if ((!vx && Math.abs(x) >= w) || (!vz && Math.abs(z) >= l)) return;
    const tx = vx ? (-Math.sign(vx) * w - x) / vx : -Infinity;
    const tz = vz ? (-Math.sign(vz) * l - z) / vz : -Infinity;
    const enter = Math.max(tx, tz);
    const leave = Math.min(
      vx ? (Math.sign(vx) * w - x) / vx : Infinity,
      vz ? (Math.sign(vz) * l - z) / vz : Infinity,
    );
    if (leave <= 0 || enter > leave || enter > 1 || (first && first.t <= enter)) return;
    if (enter < 0) {
      first = { t: 0, nx: 0, nz: 0 };
      return;
    }
    const side = -Math.sign(tx >= tz ? vx : vz);
    first =
      tx >= tz
        ? { t: enter, nx: c * side, nz: -s * side }
        : { t: enter, nx: s * side, nz: c * side };
  };
  ground.nearby(a.x + dx / 2, a.z + dz / 2, Math.SQRT2 * radius + Math.hypot(dx, dz) / 2, visit);
  for (const car of parked) visit(car);
  return first;
}

/** @param ground - Live foreground. @param pos - Requested soles, not camera height.
 * @param parked - Include the car being exited, not just the other parked cars.
 * @returns Valid standing pose at actual deck height, or undefined when obstructed. */
export function standAt(
  ground: DriveGround,
  pos: WalkPose,
  parked: readonly GroundBlock[] = [],
): WalkPose | undefined {
  const p = support(ground, pos);
  return p && !sweep(ground, p, p, parked) ? p : undefined;
}

/** @param ground - Same committed surface used by the vehicle.
 * @param pose - Previous feet, not interpolated render state. @param input - Camera axes.
 * @param dt - One fixed simulation step in seconds (at most one second).
 * @param parked - Solid stationary cars in absolute coordinates.
 * @returns Next soles, actual horizontal speed in m/s for gait, and obstruction
 * flag. An invalid tick or unloaded support cannot teleport the player. */
export function stepWalk(
  ground: DriveGround,
  pose: WalkPose,
  input: WalkInput,
  dt: number,
  parked: readonly GroundBlock[] = [],
): WalkPose & { speed: number; blocked: boolean } {
  const { forward, right, yaw } = input;
  const magnitude = Math.hypot(forward, right);
  if (!(dt > 0 && dt <= 1 && Number.isFinite(magnitude + yaw)))
    return { ...pose, speed: 0, blocked: true };
  if (!magnitude) return { ...pose, speed: 0, blocked: false };
  const heading = yaw + Math.atan2(right, forward);
  const distance = Math.min(1, magnitude) * (input.running ? footSpeed.run : footSpeed.walk) * dt;
  // Collision is continuous. Only terrain height needs subdivision, to
  // distinguish a kerb from walking off a bridge even on a coarse fixed clock.
  const count = Math.ceil(distance / 0.14);
  let at = pose,
    blocked = false;
  for (let i = 0; i < count; i++) {
    let dx = (Math.sin(heading) * distance) / count,
      dz = (Math.cos(heading) * distance) / count;
    for (let pass = 0; pass < 2; pass++) {
      const next = support(ground, { x: at.x + dx, y: at.y, z: at.z + dz, yaw: at.yaw });
      if (!next) {
        blocked = true;
        break;
      }
      const hit = sweep(ground, at, next, parked);
      if (!hit) {
        at = next;
        break;
      }
      blocked = true;
      // Stop a fraction short of the slab so a tangential follow-up
      // cannot begin embedded. Recheck the slide against a second wall.
      const t = Math.max(0, hit.t - 0.0001);
      const safe = support(ground, { x: at.x + t * dx, y: at.y, z: at.z + t * dz, yaw: at.yaw });
      if (!safe) break;
      at = safe;
      const closing = dx * hit.nx + dz * hit.nz;
      if (closing >= 0) break;
      dx = (dx - hit.nx * closing) * (1 - t);
      dz = (dz - hit.nz * closing) * (1 - t);
      if (Math.hypot(dx, dz) < 1e-7) break;
    }
  }
  const turn = Math.atan2(Math.sin(heading - pose.yaw), Math.cos(heading - pose.yaw));
  return {
    x: at.x,
    y: at.y,
    z: at.z,
    yaw: pose.yaw + Math.max(-dt * 12, Math.min(dt * 12, turn)),
    speed: Math.hypot(at.x - pose.x, at.z - pose.z) / dt,
    blocked,
  };
}

/** @param at - Local frame. @param right - Local X metres. @param along - Local Z metres.
 * @returns Absolute offset without rounding the world origin to render precision. */
function offset(at: WalkPose, right: number, along: number): WalkPose {
  const c = Math.cos(at.yaw),
    s = Math.sin(at.yaw);
  return { x: at.x + right * c + along * s, z: at.z + along * c - right * s, y: at.y, yaw: at.yaw };
}

/** @param a - Parking clearance. @param b - Solid occurrence.
 * @returns True only when both pairs of box axes and the vertical spans overlap. */
function overlap(a: GroundBlock, b: GroundBlock) {
  if (a.yMax <= b.yMin || a.yMin + 0.02 >= b.yMax) return false;
  const dx = a.x - b.x,
    dz = a.z - b.z,
    c = Math.abs(Math.cos(a.yaw - b.yaw)),
    s = Math.abs(Math.sin(a.yaw - b.yaw));
  const separate = (p: GroundBlock, q: GroundBlock) =>
    Math.abs(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) >
      p.halfWidth + c * q.halfWidth + s * q.halfLength ||
    Math.abs(dx * Math.sin(p.yaw) + dz * Math.cos(p.yaw)) >
      p.halfLength + c * q.halfLength + s * q.halfWidth;
  return !separate(a, b) && !separate(b, a);
}

/** @param ground - Committed surfaces. @param at - Lane heading on a road.
 * @param size - Body spans. @returns True only alongside one continuous
 * verge or sidewalk. A hub can have perfectly flat road under every wheel
 * and still leave a cross street blocked if neither flank has an edge. */
function roadside(ground: DriveGround, at: WalkPose, size: CarSize) {
  const l = size.halfLength;
  for (const side of [1, -1]) {
    const edge = [-l, -l / 2, 0, l / 2, l].every((z) => {
      const p = offset(at, side * (size.halfWidth + 1.75), z);
      const q = ground.sample(p.x, p.z, p.y);
      return q && q.kind !== "road" && Math.abs(q.y - p.y) < 0.55;
    });
    if (edge) return true;
  }
  return false;
}

/** @param ground - Committed world. @param at - Candidate near the original start.
 * @param size - Car envelope. @param road - Stay in the original lane or clearing.
 * @param bays - Previous reservations, including the driver access strip.
 * @returns Car and its walk-up only when both the support plane and access fit. */
function bay(
  ground: DriveGround,
  at: WalkPose,
  size: CarSize,
  road: boolean,
  bays: readonly GroundBlock[],
) {
  const { halfWidth: w, halfLength: l, height: h } = size;
  if (
    !(w > 0 && l > 0 && h > 0 && Number.isFinite(w + l + h)) ||
    (ground.covers && !ground.covers(at.x, at.z, contactReach(size)))
  )
    return;
  const p = ground.sample(at.x, at.z, at.y);
  if (!p || p.ny < 0.975 || p.kind !== (road ? "road" : "terrain")) return;
  const car = { ...at, y: p.y };
  if (road && !roadside(ground, car, size)) return;
  // Driver exits to -X. Reserve 1.25 m on that side, 0.25 on the
  // passenger side and one metre of roll-out space at either end.
  const slot = parkedBlock("bay", offset(car, -0.5, 0), {
    halfWidth: w + 0.75,
    halfLength: l + 1,
    height: Math.max(height, h),
  });
  if (bays.some((other) => overlap(slot, other))) return;
  const occupied = { blocked: false };
  ground.nearby(slot.x, slot.z, Math.hypot(slot.halfWidth, slot.halfLength), (body) => {
    if (overlap(slot, body)) occupied.blocked = true;
  });
  if (occupied.blocked) return;
  for (const right of [-w, 0, w])
    for (const along of [-l, -l * 0.6, 0, l * 0.6, l, l + 1]) {
      const q = offset(car, right, along);
      const y = p.y - ((q.x - p.x) * p.nx + (q.z - p.z) * p.nz) / p.ny;
      const foot = ground.sample(q.x, q.z, y);
      if (!foot || foot.ny < 0.95 || foot.kind !== p.kind || Math.abs(foot.y - y) > 0.115) return;
    }
  const walker = standAt(ground, offset(car, -w - 0.9, 0.45), bays);
  if (!walker) return;
  // A free stand next to a lamp is not enough if the actual door opens
  // over a void. Test the whole driver-side approach on this same deck.
  for (const along of [-1, -0.5, 0, 0.5, 1])
    if (!support(ground, offset(car, -w - 0.55, along))) return;
  return { car, walker: { ...walker, yaw: car.yaw + 2 }, slot };
}

/** @param ground - One resident snapshot, never the distant visual apron.
 * @param start - Safe road heading or open-ground origin from DriveGround's host.
 * @param sizes - Selected automobile first, then optional alternatives.
 * @returns One immutable-in-world parking group, not a population per page.
 * Admit a prefix of at most three cars within 18 m, never overlap the rest
 * to make up a quota. If even the first car has no walk-up, refuse the start. */
export function citySpawn(
  ground: DriveGround,
  start: WalkPose,
  sizes: readonly CarSize[],
): { walker: WalkPose; cars: WalkPose[] } | undefined {
  if (!sizes.length || !Number.isFinite(start.x + start.y + start.z + start.yaw)) return;
  const origin = ground.sample(start.x, start.z, start.y);
  if (!origin || origin.kind === "walk" || Math.abs(origin.y - start.y) > stepHeight) return;
  const road = origin.kind === "road";
  const bays: GroundBlock[] = [],
    cars: WalkPose[] = [];
  let walker: WalkPose | undefined;
  const group = sizes.slice(0, 3);
  // Use measured bodies rather than slot numbers or a particular preset:
  // leave enough room for a door and a pull-out even with an oversized car.
  const gap = Math.max(7, ...group.map((q) => 2 * q.halfLength + 2.4));
  const width = Math.max(4.5, ...group.map((q) => 2 * q.halfWidth + 1.9));
  const line = (z: number): readonly [number, number] => [0, z];
  const across = (x: number): readonly [number, number] => [x, 0];
  const first = [0, -3, 3, -6, 6].map(line);
  // Follow a lane backwards first. In a clearing use a side-by-side row.
  const rest = road
    ? [-gap, -2 * gap, -gap - 2, -2 * gap - 2, gap + 2, 2 * gap + 2].map(line)
    : [
        ...[width, 2 * width, -width, -2 * width].map(across),
        ...[-gap, gap, -2 * gap, 2 * gap].map(line),
      ];
  for (const size of group) {
    let found = false;
    for (const [right, along] of cars.length ? rest : first) {
      if (Math.hypot(right, along) > 18) continue;
      const at = offset(start, right, along);
      // Check every metre back to spawn. A third car on a lower road or
      // behind a water cut may fit its own footprint but is not on our lane.
      let atY = start.y;
      if (road && along !== 0) {
        let y = start.y;
        let contiguous = true;
        for (let d = 1; d <= Math.ceil(Math.abs(along)); d++) {
          const p = offset(start, 0, Math.sign(along) * Math.min(d, Math.abs(along)));
          const q = ground.sample(p.x, p.z, y);
          if (!q || q.kind !== "road" || Math.abs(q.y - y) > 0.28) {
            contiguous = false;
            break;
          }
          y = q.y;
        }
        if (!contiguous) continue;
        atY = y;
      }
      const result = bay(ground, { ...at, y: atY }, size, road, bays);
      if (!result) continue;
      cars.push(result.car);
      bays.push(result.slot);
      walker ??= result.walker;
      found = true;
      break;
    }
    if (!found) break;
  }
  return walker ? { walker, cars } : undefined;
}
