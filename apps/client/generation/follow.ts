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

interface Demand {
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
    const [x, , z] = position;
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
    const next = { x: center.x + dx, z: center.z + dz };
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
        lowerX = Math.min(box.min.x, x);
        upperX = Math.max(box.max.x, x);
        lowerZ = Math.min(box.min.z, z);
        upperZ = Math.max(box.max.z, z);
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
    guard: ([x, z]) => [
      Math.min(upperX, Math.max(lowerX, x)),
      Math.min(upperZ, Math.max(lowerZ, z)),
    ],
    project,
    close() {
      alive = false;
      cancel();
      demand.notice("");
    },
  };
}
