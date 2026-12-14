import { flightProfile as traceFlight } from "./flight-profile";
import type { Vec2, Vec3 } from "@scenurgy/contracts";
import type { Page } from "@scenurgy/generation-pack";
import { PAGE_SIZE } from "@scenurgy/generation-pack/authoring";
import type { FlightEye, FlightRange } from "../rendering/flight";
import type { FrameData } from "./gateway";
import { windowBounds, pageKey } from "./window";

/** Keep the authoritative eye in metres. Only the final projection into a
 * Babylon scene subtracts the centre of the currently published window. */
export function offset({ x, z }: Page): Vec2 {
  return [(x + 0.5) * PAGE_SIZE, (z + 0.5) * PAGE_SIZE];
}

/** @param frame - Full packet-validated projection, not a requested radius.
 * @param ceiling - Highest rendered mesh in world metres.
 * @returns A high camera corridor with at least one populated page left
 * on each side. Neither the coarse apron nor clipped survey grants room. */
export function surveyRunway(frame: FrameData, ceiling: number) {
  const h = frame.horizon;
  if (!h || !frame.radius || frame.map.mode !== "exterior" || !Number.isFinite(ceiling)) return;
  // Survey admission already checked terrain and de-duplicated signed cells
  // outside the native 3×3 square. Signed world limits can truncate it.
  const needed = (2 * h + 1) ** 2 - 9;
  if (frame.stats.horizon?.cells !== needed || frame.surround?.length !== needed) return;
  return { reach: (h - 0.5) * PAGE_SIZE, height: ceiling + PAGE_SIZE / 2 };
}

interface Demand {
  /** @param candidate - Optional replacement to check BEFORE publication.
   * Only the active lease can currently grant observer movement. */
  runway?(candidate?: FrameData): ReturnType<typeof surveyRunway>;
  readonly anticipate?: boolean;
  /** Optional camera-clock interval and speculative page sink. This is
   * not a second source of authoritative coverage. */
  forecast?: { seconds: () => number; warm: (page: Page) => void; close(): void };
  /** A prepared candidate can replace picking, shadows and origin only
   * on the same presentation opportunity as its first submitted draw. */
  canPublish?(): boolean;
  load(page: Page): Promise<FrameData>;
  cancel(): void;
  replace(frame: FrameData): void;
  notice(message: string): void;
}

/** The guard clips at the last covered edge, not at the page we are
 * requesting. That gives a neighbourhood another 120 metres of runway while
 * a Worker finishes. A single-page view shares only its exact boundary:
 * crossing is a directed handoff at that edge, never an idle toggle. */
export function follow(eye: FlightEye, center: Page, radius: 0 | 1, demand: Demand): FlightRange {
  let origin = offset(center),
    box = windowBounds(center, radius);
  const resume: FlightEye = {
    ...eye,
    position: [eye.position[0] + origin[0], eye.position[1], eye.position[2] + origin[1]],
  };
  // An orbit camera can begin outside the request. Do not teleport the
  // observer on entering flight; allow a return trip from this initial view.
  let lowerX = Math.min(box.min.x, resume.position[0]),
    upperX = Math.max(box.max.x, resume.position[0]);
  let lowerZ = Math.min(box.min.z, resume.position[2]),
    upperZ = Math.max(box.max.z, resume.position[2]);
  let prior = resume.position;
  let airborne = false;
  const inside = (x: number, z: number) =>
    x >= box.min.x && x <= box.max.x && z >= box.min.z && z <= box.max.z;
  const guard = ([x, z]: Vec2): Vec2 => [
    Math.min(upperX, Math.max(lowerX, x)),
    Math.min(upperZ, Math.max(lowerZ, z)),
  ];
  function observerGuard(point: Vec2): Vec2 {
    const strip = radius && demand.runway?.();
    if (!strip || (!airborne && !inside(prior[0], prior[2]))) return guard(point);
    // A newly committed view may contain taller geometry. Never teleport
    // or allow further outward travel below its clearance; return or climb.
    const reach = prior[1] >= strip.height ? strip.reach : PAGE_SIZE * 1.5;
    const clip = (v: number, c: number, last: number) =>
      Math.min(Math.max(last, c + reach), Math.max(Math.min(last, c - reach), v));
    const x = clip(point[0], origin[0], prior[0]),
      z = clip(point[1], origin[1], prior[2]);
    if (x !== point[0] || z !== point[1])
      traceFlight?.push("clipped", { x, z, dx: point[0] - x, dz: point[1] - z, reach });
    return [x, z];
  }
  let speculative = false;
  let alive = true,
    attempt = 0,
    pending: Page | undefined,
    accepted: FrameData | undefined;
  let blocked: string | undefined, reason: string | undefined;
  const cancel = () => {
    if (pending) demand.cancel();
    speculative = false;
    attempt++;
    accepted = undefined;
    pending = undefined;
  };
  const deny = (key: string, error: unknown) => {
    cancel();
    blocked = key;
    reason = error instanceof Error ? error.message : "Could not extend this window.";
    demand.notice("At edge · " + reason);
  };
  const request = (next: Page, early = false) => {
    const key = pageKey(next);
    cancel();
    blocked = reason = undefined;
    const ticket = attempt;
    pending = next;
    speculative = early;
    demand.notice((early ? "Preparing " : "Loading page ") + key);
    void demand.load(next).then(
      (result) => {
        if (!alive || ticket !== attempt) return;
        if (
          pageKey(result.center) !== key ||
          result.radius !== radius ||
          !result.instances.length
        ) {
          deny(key, Error("No coverage at " + key));
          return;
        }
        accepted = result;
        // Wake a stationary renderer exactly once after the last transfer.
        demand.notice((speculative ? "Prepared " : "Installing page ") + key);
      },
      (error: unknown) => {
        if (alive && ticket === attempt) deny(key, error);
      },
    );
  };

  function stepAt(value: number, movement: number, axis: "x" | "z") {
    const lo = center[axis] * PAGE_SIZE,
      hi = lo + PAGE_SIZE;
    if (radius) {
      if (value < lo - 8) return -1;
      if (value > hi + 8) return 1;
      // A pending request survives small reversals within the seam band.
      if (pending && !speculative && (value < lo || value > hi))
        return pending[axis] - center[axis];
    } else {
      if (value <= lo && (movement < 0 || (pending && pending[axis] < center[axis]))) return -1;
      if (value >= hi && (movement > 0 || (pending && pending[axis] > center[axis]))) return 1;
    }
    return 0;
  }

  function project(position: Vec3, travel: Vec2) {
    if (!alive) return { position, origin };
    const [x, y, z] = position;
    const strip = radius && demand.runway?.();
    airborne =
      !!strip &&
      !inside(x, z) &&
      (airborne || (prior[1] >= strip.height && inside(prior[0], prior[2])));
    if (airborne && strip) {
      // A downward input outside native coverage is discarded, not queued
      // for replay. The camera can still move laterally or climb.
      position = [x, Math.max(y, Math.min(strip.height, prior[1])), z];
    }
    if (x >= box.min.x && x <= box.max.x) {
      lowerX = box.min.x;
      upperX = box.max.x;
    }
    if (z >= box.min.z && z <= box.max.z) {
      lowerZ = box.min.z;
      upperZ = box.max.z;
    }
    const dx = stepAt(x, travel[0], "x"),
      dz = stepAt(z, travel[1], "z");
    let next = { x: center.x + dx, z: center.z + dz };
    if (airborne && strip) {
      // Keep a useful in-flight ticket when a fast observer overtakes it.
      // Otherwise every new cell would cancel the same worker. On the next
      // tick after publication catch up directly to the observed address.
      next = { x: Math.floor(x / PAGE_SIZE), z: Math.floor(z / PAGE_SIZE) };
      if (pending) {
        const [px, pz] = offset(pending);
        // An incoming ring may be clipped or include a taller summit.
        // Do not commit it under a distant eye unless it too clears that
        // eye. A native catch-up around the eye is always acceptable.
        const incoming = accepted ? demand.runway?.(accepted) : strip;
        const reach = incoming && position[1] >= incoming.height ? incoming.reach : 1.5 * PAGE_SIZE;
        const nearer = (px - x) ** 2 + (pz - z) ** 2 < (origin[0] - x) ** 2 + (origin[1] - z) ** 2;
        if (nearer && Math.max(Math.abs(px - x), Math.abs(pz - z)) <= reach) next = pending;
      }
    }
    // Estimate where this high, fast observer will encounter the current
    // guard while the lease for the existing request is still uploading.
    // Never cancel that request, extend a guard, or install a forecast.
    if (demand.forecast && airborne && strip && pending && !accepted && y >= strip.height) {
      const dt = demand.forecast.seconds();
      if (dt > 0 && Math.hypot(...travel) > dt * PAGE_SIZE) {
        const u = travel[0] / dt,
          v = travel[1] / dt;
        const edge = (offset: number, speed: number) =>
          speed ? (strip.reach - Math.sign(speed) * offset) / Math.abs(speed) : Infinity;
        const tx = edge(x - origin[0], u),
          tz = edge(z - origin[1], v);
        // Only speculate over the last 1.25 s. Use the exact signed boundary
        // coordinate for the first axis to avoid negative-floor drift.
        const eta = Math.min(tx, tz);
        if (eta >= 0 && eta <= 1.25) {
          const ahead = (pos: number, speed: number, origin: number, t: number, other: number) =>
            Math.floor(
              (t <= other ? origin + Math.sign(speed) * strip.reach : pos + speed * other) /
                PAGE_SIZE,
            );
          demand.forecast.warm({
            x: ahead(x, u, origin[0], tx, tz),
            z: ahead(z, v, origin[1], tz, tx),
          });
        }
      }
    }
    const key = pageKey(next);
    const vx = x - prior[0],
      vz = z - prior[2];
    prior = position;
    if (!dx && !dz) {
      // One runway, never an unbounded queue. Start 48 metres sooner on
      // sustained outward travel; no movement means no new speculative
      // work, including an orbit camera's initial yaw. Do not publish the
      // prepared result until the same authoritative seam as before.
      if (radius && demand.anticipate) {
        const u = x - origin[0],
          v = z - origin[1];
        if (speculative && pending && (pending.x - center.x) * u + (pending.z - center.z) * v > 12)
          return { position, origin };
        if (!pending && !blocked) {
          const etaX =
            Math.abs(u) >= 24 && u * vx > 0 ? (72 - Math.abs(u)) / Math.abs(vx) : Infinity;
          const etaZ =
            Math.abs(v) >= 24 && v * vz > 0 ? (72 - Math.abs(v)) / Math.abs(vz) : Infinity;
          if (Number.isFinite(Math.min(etaX, etaZ))) {
            request(
              etaX <= etaZ
                ? { x: center.x + Math.sign(u), z: center.z }
                : { x: center.x, z: center.z + Math.sign(v) },
              true,
            );
            return { position, origin };
          }
        }
      }
      if (pending || blocked) {
        cancel();
        blocked = reason = undefined;
        demand.notice("");
      }
    } else if (blocked !== key && (!pending || pageKey(pending) !== key)) {
      request(next);
    } else if (speculative && !accepted) {
      speculative = false;
      demand.notice("Loading page " + key);
    } else if (accepted && (demand.canPublish?.() ?? true)) {
      // Synchronous handoff on the active presentation tick. Flight keeps
      // its TargetCamera, mouse capture, held actions and logical pose.
      try {
        demand.replace(accepted);
        center = accepted.center;
        origin = offset(center);
        box = windowBounds(center, radius);
        if (airborne) {
          airborne = !inside(x, z);
          lowerX = box.min.x;
          upperX = box.max.x;
          lowerZ = box.min.z;
          upperZ = box.max.z;
        } else {
          lowerX = Math.min(box.min.x, x);
          upperX = Math.max(box.max.x, x);
          lowerZ = Math.min(box.min.z, z);
          upperZ = Math.max(box.max.z, z);
        }
        accepted = undefined;
        pending = undefined;
        speculative = false;
        demand.notice("");
      } catch (error) {
        deny(key, error);
      }
    }
    return { position, origin };
  }
  return {
    resume,
    status: () => (pending && !speculative ? "loading" : blocked ? "blocked" : "streaming"),
    reason: () => reason,
    guard,
    observerGuard,
    project,
    close() {
      alive = false;
      cancel();
      demand.forecast?.close();
      demand.notice("");
    },
  };
}
