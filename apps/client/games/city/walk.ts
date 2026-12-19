import type { VehicleChassis } from "@scenurgy/vehicles-pack/motion";
import type { DriveGround, GroundBlock } from "../drive/contact";
import { contactReach, type DriveRig, type DriveSpawn } from "../drive/physics-contract";

/** Absolute sole (or parked rig origin) in metres; yaw turns +Z towards +X. */
export type WalkPose = DriveSpawn & {
  /** Recheck a removable floor even without horizontal input. */
  readonly structural?: true;
  /** Only present off the street. Keep the underlying deck independent of
   * vertical motion so the apex cannot switch the player's road to a bridge.
   * Omitted vy means grounded on a solid. Zero vy can be mid-flight. */
  readonly elevated?: {
    readonly ground: number;
    readonly vy?: number;
    readonly clearance?: number;
  };
};
export type CarSize = Pick<DriveRig, "halfWidth" | "halfLength" | "height">;

/** Camera-relative axes in [-1,1]. The host owns keyboard handedness. */
export interface WalkInput {
  readonly right: number;
  readonly forward: number;
  readonly yaw: number;
  readonly running: boolean;
  /** Smoothed commanded movement speed, before input and collision. */
  readonly pace?: number;
  /** One rising edge, consumed this tick whether grounded or not. */
  readonly jump?: boolean;
}

/** Nominal horizontal metres per second, shared by integration and gait retiming. */
export const footSpeed = { walk: 1.65, run: 5.4 } as const;

const radius = 0.31,
  height = 1.85,
  stepHeight = 0.27,
  footRadius = 0.09,
  // Arcade calibration in metres and seconds. Apex v²/(2g) = 2 m;
  // enough for a saloon roof with one second of street-to-street airtime.
  jumpSpeed = 8,
  gravity = 16;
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

/** @param car - Full stationary vehicle collider. @param rig - Provider contacts.
 * @returns Nested pedestrian supports in absolute metres, calculated on park
 * rather than by picking render triangles at each simulation step. */
export function walkingDecks(
  car: GroundBlock,
  rig: Pick<VehicleChassis, "walkDecks">,
): GroundBlock[] {
  if (!rig.walkDecks?.length) return [car];
  return rig.walkDecks.map(({ rear, front, halfWidth, top }, index) => {
    const centre = (rear + front) / 2;
    return {
      ...car,
      id: `${car.id}:${String(index)}`,
      x: car.x + centre * Math.sin(car.yaw),
      z: car.z + centre * Math.cos(car.yaw),
      yMax: car.yMin + top,
      halfWidth,
      halfLength: (front - rear) / 2,
    };
  });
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
    // A real floor edge can have a lower deck under the front toe. The
    // vertical solver takes over once the centre actually leaves that edge.
    // Unknown terrain and high risers remain forbidden.
    if (!q || q.ny < 0.74 || q.y - p.y > stepHeight || (!p.structural && p.y - q.y > stepHeight))
      return;
  }
  return { x, y: p.y, z, yaw, ...(p.structural && { structural: true }) };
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
    const sole = Math.min(a.y, b.y);
    if (box.yMax <= sole + 0.02 || box.yMin >= Math.max(a.y, b.y) + height) return;
    // Native low treads also exist in the support index. Grounded feet
    // may pass the riser *only* at the existing step limit; the next
    // support query chooses the real top. Tall entrances, unrelated props,
    // airborne characters and all vehicles keep their usual solid sweep.
    const stepping = box.walkTread && a.elevated === undefined && b.elevated === undefined;
    if (stepping && box.yMax <= sole + stepHeight) return;
    const c = Math.cos(box.yaw),
      s = Math.sin(box.yaw);
    const x = (a.x - box.x) * c - (a.z - box.z) * s,
      z = (a.x - box.x) * s + (a.z - box.z) * c;
    const vx = dx * c - dz * s,
      vz = dx * s + dz * c;
    // A verified, grounded stair riser is tested against the feet. Its next
    // riser may be closer than the shoulder radius (0.296 m native treads),
    // but it cannot touch the wearer at shoulder height. The centre and four
    // support probes still cap the rise on the actual indexed triangles.
    const clearance = stepping ? footRadius : radius;
    const w = box.halfWidth + clearance,
      l = box.halfLength + clearance;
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
      // When walking off a roof the shoulders still overlap its expanded
      // slab after the feet clear the edge. Permit parallel or outward travel
      // on the exposed side, never a static fit or a move through the wall.
      if (
        (vx || vz) &&
        ((Math.abs(x) >= box.halfWidth + footRadius && x * vx >= -1e-12) ||
          (Math.abs(z) >= box.halfLength + footRadius && z * vz >= -1e-12))
      )
        return;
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

/** @param ground - Active road deck. @param from - Sole after the last sweep.
 * @param dx - Global X step. @param dz - Global Z step.
 * @returns Laterally displaced soles. Never enter water, a gap or unreleased
 * terrain, even in the air. Terrain and block elevations are not interchangeable. */
function lateral(
  ground: DriveGround,
  from: WalkPose,
  dx: number,
  dz: number,
): WalkPose | undefined {
  const { x, y, z, yaw, elevated } = from;
  const p = support(ground, {
    x: x + dx,
    y: elevated?.ground ?? y,
    z: z + dz,
    yaw,
  });
  if (!p && from.structural && (!ground.covers || ground.covers(x + dx, z + dz, radius))) {
    // Bridge the discontinuity using actual lower support, never a fake
    // ramp or a fall through the boundary of the loaded physics window.
    const lower = ground.sample(x + dx, z + dz, y);
    if (lower && lower.y < y - stepHeight && lower.ny >= 0.74)
      return {
        ...from,
        x: x + dx,
        z: z + dz,
        elevated: { ...elevated, ground: lower.y, vy: elevated?.vy ?? 0 },
      };
  }
  if (!p || !elevated) return p;
  return { ...p, y: Math.max(y, p.y), elevated: { ...elevated, ground: p.y } };
}

/** @param ground - Same indexed solids used by the car controller.
 * @param pose - Sole after horizontal travel. @param jump - One takeoff edge.
 * @param dt - Physics seconds. @param parked - Fixed local vehicle supports.
 * @returns Swept vertical contacts, including narrow props, platforms and
 * their undersides. Re-evaluate a raised support even at zero input: walking
 * off the edge or losing a prop must start a fall without another key. */
function vertical(
  ground: DriveGround,
  pose: WalkPose,
  jump: boolean,
  dt: number,
  parked: readonly GroundBlock[],
): WalkPose {
  const { x, y, z, yaw, elevated } = pose;
  if (!elevated && !jump) return pose;
  const road = elevated?.ground ?? y;
  const structural = pose.structural ? { structural: true as const } : {};
  let floor = road,
    ceiling = Infinity;
  const visit = (box: GroundBlock) => {
    const above = box.yMin >= y + height;
    if (!above && (box.yMax > y + 0.02 || box.yMax <= floor)) return;
    const c = Math.cos(box.yaw),
      s = Math.sin(box.yaw);
    // A shoulder near a low overhang hits it, but a shoulder brushing the
    // edge of a bonnet isn't enough to hold the player in the air.
    const r = above ? radius : footRadius;
    if (
      Math.abs((x - box.x) * c - (z - box.z) * s) >= box.halfWidth + r ||
      Math.abs((x - box.x) * s + (z - box.z) * c) >= box.halfLength + r
    )
      return;
    if (above) ceiling = Math.min(ceiling, box.yMin - height);
    else floor = box.yMax;
  };
  ground.nearby(x, z, Math.SQRT2 * radius, visit);
  for (const car of parked) visit(car);
  const grounded = elevated?.vy === undefined && y <= floor + 1e-6;
  const vy = jump && grounded ? jumpSpeed : (elevated?.vy ?? 0);
  // Integrate constant gravity exactly over this step and clamp to the
  // first crossed plane. Zeroing upward velocity allows an immediate fall.
  const next = y + (vy - 0.5 * gravity * dt) * dt;
  if (next <= floor)
    return floor > road
      ? { x, y: floor, z, yaw, ...structural, elevated: { ground: road } }
      : { x, y: road, z, yaw, ...(ground.sample(x, z, road)?.structural && { structural: true }) };
  const sole = Math.min(next, ceiling);
  return {
    x,
    y: sole,
    ...structural,
    z,
    yaw,
    elevated: {
      ground: road,
      vy: next >= ceiling ? 0 : vy - gravity * dt,
      clearance: sole - floor,
    },
  };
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
): WalkPose & { speed: number; blocked: boolean; waiting?: boolean } {
  const { forward, right, yaw } = input;
  const magnitude = Math.hypot(forward, right);
  if (!(dt > 0 && dt <= 1 && Number.isFinite(magnitude + yaw)))
    return { ...pose, speed: 0, blocked: true };
  // Only previously surveyed soles can lose support to a fracture. Ordinary
  // parked idle players keep their constant-cost path and ledge constraints.
  if (pose.structural) {
    const base = pose.elevated?.ground ?? pose.y;
    const floor = ground.sample(pose.x, pose.z, base);
    if (floor && floor.y < base - 0.02)
      pose = {
        ...pose,
        elevated: { ...pose.elevated, ground: floor.y, vy: pose.elevated?.vy ?? 0 },
      };
  }
  if (!magnitude && !input.jump && !pose.elevated)
    return {
      x: pose.x,
      y: pose.y,
      z: pose.z,
      yaw: pose.yaw,
      ...(pose.structural && { structural: true }),
      speed: 0,
      blocked: false,
    };
  const heading = magnitude ? yaw + Math.atan2(right, forward) : pose.yaw;
  const stride = input.pace ?? (input.running ? footSpeed.run : footSpeed.walk);
  // Preserve the fixed 120 Hz solver's ordering for coarser callers in
  // flight. Grounded horizontal sweeps only subdivide to distinguish kerbs.
  const count =
    pose.elevated || input.jump
      ? Math.ceil(dt * 120)
      : Math.max(1, Math.ceil((stride * dt) / 0.14));
  const tick = dt / count;
  let at = pose,
    waiting = false,
    blocked = false;
  for (let i = 0; i < count; i++) {
    const jumping = i === 0 && input.jump === true;
    // Carry a little forward motion on a walking takeoff. A running leap
    // keeps its higher speed; neither forces motion without a direction.
    const air = jumping || at.elevated?.vy !== undefined;
    const distance = Math.min(1, magnitude) * (air ? Math.max(stride, 2.35) : stride) * tick;
    let dx = Math.sin(heading) * distance,
      dz = Math.cos(heading) * distance;
    for (let pass = 0; distance && pass < 2; pass++) {
      const next = lateral(ground, at, dx, dz);
      if (!next) {
        waiting = blocked = true;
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
      const safe = lateral(ground, at, t * dx, t * dz);
      if (!safe) break;
      at = safe;
      const closing = dx * hit.nx + dz * hit.nz;
      if (closing >= 0) break;
      dx = (dx - hit.nx * closing) * (1 - t);
      dz = (dz - hit.nz * closing) * (1 - t);
      if (Math.hypot(dx, dz) < 1e-7) break;
    }
    at = vertical(ground, at, jumping, tick, parked);
  }
  const turn = Math.atan2(Math.sin(heading - pose.yaw), Math.cos(heading - pose.yaw));
  return {
    x: at.x,
    y: at.y,
    z: at.z,
    yaw: pose.yaw + Math.max(-dt * 12, Math.min(dt * 12, turn)),
    ...(at.elevated && { elevated: at.elevated }),
    ...(at.structural && { structural: true }),
    ...(waiting && !at.elevated && { waiting: true }),
    speed: Math.hypot(at.x - pose.x, at.z - pose.z) / dt,
    blocked,
  };
}

/** @param at - Local frame. @param right - Local X metres. @param along - Local Z metres.
 * @returns Absolute offset without rounding the world origin to render precision. */
function offset(at: WalkPose, right: number, along: number): WalkPose {
  const c = Math.cos(at.yaw),
    s = Math.sin(at.yaw);
  return {
    x: at.x + right * c + along * s,
    z: at.z + along * c - right * s,
    y: at.y,
    yaw: at.yaw,
  };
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
