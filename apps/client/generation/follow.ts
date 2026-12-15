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
  const singleLead = !radius && demand.anticipate;
  let forecast: string | undefined;
  let seamHeading: Vec2 | undefined;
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
    return [clip(point[0], origin[0], prior[0]), clip(point[1], origin[1], prior[2])];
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
    // The first project() carries the orbit gaze, not a movement request.
    if (singleLead && prior === resume.position && x === prior[0] && z === prior[2]) {
      prior = position;
      return { position, origin };
    }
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
    const key = pageKey(next);
    const vx = x - prior[0],
      vz = z - prior[2];
    const last = prior;
    prior = position;
    if (singleLead) {
      // Predict only the first edge along actual in-page motion. A coarse
      // step cap excludes teleports; input integration never exceeds 7%
      // of a page. A pause, reversal or reset immediately revokes the lead.
      const distance = Math.hypot(vx, vz);
      const previous = forecast;
      const heading = seamHeading;
      seamHeading = undefined;
      forecast = undefined;
      if (
        !dx &&
        !dz &&
        inside(x, z) &&
        inside(last[0], last[2]) &&
        distance > 1e-6 &&
        distance <= PAGE_SIZE / 8 &&
        Math.hypot(vx - travel[0], vz - travel[1]) < 1e-6
      ) {
        const tx = vx ? ((vx < 0 ? box.min.x : box.max.x) - x) / vx : Infinity;
        const tz = vz ? ((vz < 0 ? box.min.z : box.max.z) - z) / vz : Infinity;
        const ticks = Math.min(tx, tz);
        const target = {
          x: center.x + (tx <= tz ? Math.sign(vx) : 0),
          z: center.z + (tz <= tx ? Math.sign(vz) : 0),
        };
        forecast = pageKey(target);
        if (forecast === blocked || (speculative && pending && forecast === pageKey(pending)))
          return { position, origin };
        // Two agreeing steps, up to 24 input samples ahead, capped to
        // three quarters of the current page. Never queue a second ticket.
        // A near-corner traverse can have only one unconstrained step
        // between seams. Accept the crossing as the first sample only
        // when this next real step agrees to within about 2.5 degrees.
        const straight = heading && vx * heading[0] + vz * heading[1] >= 0.999 * distance;
        if (
          (previous === forecast || straight) &&
          ticks <= 24 &&
          ticks * distance <= PAGE_SIZE * 0.75
        ) {
          request(target, true);
          return { position, origin };
        }
      }
    }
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
        if (singleLead) {
          // Preserve a direction, not a ticket. Do not issue any work on
          // publication, while idle, or on a teleport or backward step.
          const speed = Math.hypot(...travel);
          if (speed > 1e-6 && speed <= PAGE_SIZE / 8 && travel[0] * dx + travel[1] * dz > 0) {
            seamHeading = [travel[0] / speed, travel[1] / speed];
          }
        }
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
      demand.notice("");
    },
  };
}
