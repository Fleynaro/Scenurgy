import type { MotionVec as V } from "@scenurgy/asset-sdk";
import type { DriveGround, GroundBlock } from "../drive/contact";
import { standAt, type WalkPose } from "./walk";

/** An arcade light toy. No real weapon specifications, patterns or training. */
const phases = { raise: 0.32, lower: 0.24, pulse: 0.49, charge: 0.84 } as const;
export const capacity = 4;
const release = 0.195;
export type ToolPhase = "away" | "raise" | "ready" | "pulse" | "charge" | "lower";
export type PulseAction = "equip" | "recharge" | "pulse";
export type PulseSight = readonly [
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
];

export class PulseTool {
  private state: ToolPhase = "away";
  private time = 0;
  private cells = capacity;
  private committed = false;
  private requestedSight: PulseSight | undefined;
  private releasedSight: PulseSight | undefined;

  status() {
    return { phase: this.state, time: this.time, cells: this.cells };
  }

  private enter(stage: ToolPhase) {
    this.state = stage;
    this.time = 0;
    this.committed = false;
    this.requestedSight = undefined;
  }

  input(action: PulseAction, sight?: PulseSight): boolean {
    switch (action) {
      case "equip":
        if (this.state === "away") {
          this.enter("raise");
          return true;
        }
        if (this.state === "ready") {
          this.enter("lower");
          return true;
        }
        return false;
      case "recharge":
        if (this.state !== "ready" || this.cells === capacity) return false;
        this.enter("charge");
        return true;
      case "pulse":
        if (this.state !== "ready" || this.cells <= 0) return false;
        this.releasedSight = undefined;
        this.enter("pulse");
        // Bind to what the player actually saw on the accepted input frame.
        // Later camera motion doesn't steer this animation's pending cue.
        this.requestedSight = sight && [...sight];
        return true;
    }
  }

  /** The visible action reaches its marker before payment or an emitted cue. */
  step(dt: number): boolean {
    if (this.state === "away" || !Number.isFinite(dt) || dt <= 0) return false;
    this.time += dt;
    if (this.state === "ready") return false;
    let fired = false;
    if (this.state === "pulse" && !this.committed && this.time >= release) {
      this.committed = true;
      this.cells--;
      this.releasedSight = this.requestedSight;
      this.requestedSight = undefined;
      fired = true;
    }
    if (this.time >= phases[this.state]) {
      if (this.state === "charge") this.cells = capacity;
      this.enter(this.state === "lower" ? "away" : "ready");
    }
    return fired;
  }

  /** Consume at most one intent. Contact geometry is still sampled live. */
  takeSight() {
    const sight = this.releasedSight;
    this.releasedSight = undefined;
    return sight;
  }

  /** Pause discards uncommitted input; an already-spent cell stays spent. */
  cancel() {
    this.releasedSight = undefined;
    if (this.state === "pulse" || this.state === "charge") this.enter("ready");
    if (this.state === "raise" || this.state === "lower") this.enter("away");
  }

  stow() {
    this.releasedSight = undefined;
    this.enter("away");
  }
  reset() {
    this.stow();
    this.cells = capacity;
  }
}

export const subtract = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const offset = (p: V, d: V, t: number): V => [
  p[0] + d[0] * t,
  p[1] + d[1] * t,
  p[2] + d[2] * t,
];

function crossTime(a: V, d: V, b: GroundBlock, limit: number): number | undefined {
  const c = Math.cos(b.yaw),
    s = Math.sin(b.yaw),
    x = a[0] - b.x,
    z = a[2] - b.z;
  const planes = [
    [x * c - z * s, d[0] * c - d[2] * s, -b.halfWidth, b.halfWidth],
    [a[1], d[1], b.yMin, b.yMax],
    [x * s + z * c, d[0] * s + d[2] * c, -b.halfLength, b.halfLength],
  ] as const;
  let lo = 0,
    hi = limit;
  for (const [o, v, min, max] of planes) {
    if (Math.abs(v) < 1e-8) {
      if (o < min || o > max) return;
      continue;
    }
    const t = (min - o) / v,
      u = (max - o) / v;
    lo = Math.max(lo, Math.min(t, u));
    hi = Math.min(hi, Math.max(t, u));
    if (lo > hi) return;
  }
  return lo;
}

export interface PulseContact {
  readonly at: V;
  readonly id?: string;
  readonly distance: number;
}

/** Nearest intersection with the existing scene blockers and loaded terrain.
 * Identical analytic bounds are used regardless of render LOD. The ray does
 * not target an object for the player; it tests the line they selected. */
export function pulseContact(
  ground: DriveGround,
  a: V,
  b: V,
  targets: readonly GroundBlock[] = [],
): PulseContact {
  const delta = subtract(b, a),
    span = Math.hypot(...delta);
  if (!Number.isFinite(span) || span < 0.00001) return { at: a, distance: 0 };
  const d: V = [delta[0] / span, delta[1] / span, delta[2] / span];
  let chosen = span,
    id: string | undefined;
  const visit = (body: GroundBlock) => {
    const t = crossTime(a, d, body, chosen);
    if (t !== undefined && t < chosen) {
      chosen = t;
      id = body.id;
    }
  };
  ground.nearby((a[0] + b[0]) * 0.5, (a[2] + b[2]) * 0.5, span * 0.5 + 0.02, visit);
  for (const target of targets) visit(target);
  const inside = (t: number) => {
    const [x, y, z] = offset(a, d, t);
    if (ground.covers && !ground.covers(x, z, 0)) return false;
    const p = ground.sample(x, z, y);
    return !p || p.y <= y;
  };
  // Terrain is a separate indexed sheet rather than a GroundBlock. Keep
  // the march bounded in the finite arcade volume and refine its first hit.
  const checks = Math.min(120, Math.max(2, Math.ceil(chosen * 3)));
  const solid = chosen;
  let prior = 0;
  for (let i = 1; i <= checks; i++) {
    const t = (solid * i) / checks;
    if (!inside(t)) {
      let from = prior,
        to = t;
      for (let j = 0; j < 8; j++) {
        const mid = (from + to) * 0.5;
        if (inside(mid)) from = mid;
        else to = mid;
      }
      chosen = to;
      id = undefined;
      break;
    }
    prior = t;
  }
  return { at: offset(a, d, chosen), distance: chosen, ...(id && { id }) };
}

/** Prefer reachable space close to spawn without disturbing the parked fleet. */
export function practiceSites(
  ground: DriveGround,
  start: WalkPose,
  cars: readonly GroundBlock[],
): readonly GroundBlock[] {
  const map = ([x, z]: readonly [number, number]): WalkPose => ({
    x: start.x + x * Math.cos(start.yaw) + z * Math.sin(start.yaw),
    z: start.z + z * Math.cos(start.yaw) - x * Math.sin(start.yaw),
    y: start.y,
    yaw: start.yaw,
  });
  const sites: GroundBlock[] = [];
  // A live ResidentGround owns its surface index on a class instance.
  // Spreading it silently drops prototype methods and their receiver.
  const area: DriveGround = {
    ...(ground.covers && { covers: ground.covers.bind(ground) }),
    sample: ground.sample.bind(ground),
    nearby(x, z, r, visit) {
      ground.nearby(x, z, r, visit);
      for (const car of cars) visit(car);
    },
  };
  const by = [
    [0.36, 4.2],
    [-0.36, 4.2],
    [-1.85, 5.4],
    [1.85, 5.4],
    [-3.2, 4.3],
    [3.2, 4.3],
    [-4.2, 1.0],
    [4.2, 1.0],
    [-2.2, -4.1],
    [2.2, -4.1],
    [0, -4.9],
    [-4, -3],
    [4, -3],
    [0, 6.1],
  ] as const;
  for (const v of by) {
    const p = standAt(ground, map(v), cars);
    if (!p || sites.some((s) => Math.hypot(p.x - s.x, p.z - s.z) < 1.5)) continue;
    const target: GroundBlock = {
      id: "pulse-beacon-" + String(sites.length + 1),
      x: p.x,
      z: p.z,
      yMin: p.y,
      yMax: p.y + 1.55,
      halfWidth: 0.33,
      halfLength: 0.32,
      yaw: p.yaw,
    };
    const from: V = [start.x, start.y + 1.3, start.z],
      to: V = [p.x, p.y + 1.2, p.z];
    const witness = pulseContact(area, from, to, [target]);
    if (witness.id !== target.id) continue;
    sites.push(target);
    if (sites.length === 3) break;
  }
  return sites;
}
