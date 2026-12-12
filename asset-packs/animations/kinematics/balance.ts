import { applyPose, type MotionVec as V } from "@scenurgy/asset-sdk";
import { add, clamp, dot, length, scale, sub } from "./geometry";
import type { Goal } from "./solver";
import type { Joint, Skeleton } from "./skeleton";

/** @param a - First edge vertex. @param b - Second vertex. @param c - Query point.
 * @returns Twice signed area in projected XZ square metres, positive for an
 * interior point when following the counterclockwise support boundary. */
function area(a: V, b: V, c: V) {
  return (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]);
}

/** @param points - Contact patch corners. @returns Convex support polygon
 * in projected XZ order. Keep actual elevations for the debugger. */
function hull(points: V[]) {
  points.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  /** @returns One monotone chain. Remove interior and collinear corners. */
  function half() {
    const chain: V[] = [];
    for (const p of points) {
      while (chain.length >= 2) {
        const a = chain.at(-2),
          b = chain.at(-1);
        if (!a || !b || area(a, b, p) > 1e-12) break;
        chain.pop();
      }
      chain.push(p);
    }
    chain.pop();
    return chain;
  }
  const first = half();
  points.reverse();
  return first.concat(half());
}

/** @param body - Current pose. @param goals - At most one winning goal per joint.
 * @param planned - Before IK use contact intent. Afterwards require achieved
 * contact, and include quiet standing feet at their original ground height.
 * @returns Support area in world space. Wrist grips are not assumed load-bearing. */
export function support(body: Skeleton, goals: ReadonlyMap<Joint, Goal>, planned = false) {
  const corners: V[] = [];
  for (const side of ["left", "right"] as const) {
    const end = body.byId.get(side + "Foot");
    if (!end) continue;
    const goal = goals.get(end);
    if (goal) {
      if (!goal.contact || (!planned && length(sub(end.position, goal.at)) >= 0.003)) continue;
    } else if (planned || Math.abs(end.position[1] - end.bind.at[1]) > 0.003) continue;
    const pose = planned && goal ? { position: goal.at, rotation: goal.turn ?? end.rotation } : end;
    const ball = body.byId.get(side + "Toes");
    // An adult sole extends about 65 mm behind and 175 mm ahead of the ankle
    // at a 120 mm metatarsal offset. Use the actual offset where available.
    const stride = ball ? Math.abs(ball.offset[2]) : 0.068 * body.height;
    const width = 0.38 * stride;
    for (const x of [-width, width])
      for (const z of [-0.56 * stride, 1.45 * stride])
        corners.push(applyPose([x, -end.bind.at[1], z], pose));
  }
  return hull(corners);
}

/** @param center - Mass estimate in world coordinates. @param polygon - Wound
 * support hull. @returns Shortest horizontal correction to its interior, metres. */
export function supportOffset(center: V, polygon: readonly V[]): V {
  let nearest: V = [0, 0, 0],
    best = Infinity,
    outside = false;
  for (const [i, a] of polygon.entries()) {
    const b = polygon[(i + 1) % polygon.length];
    if (!b) continue;
    outside ||= area(a, b, center) < 0;
    const dir: V = [b[0] - a[0], 0, b[2] - a[2]];
    const to: V = [center[0] - a[0], 0, center[2] - a[2]];
    const t = clamp(dot(to, dir) / Math.max(1e-12, dot(dir, dir)));
    const correction = sub(scale(dir, t), to);
    const d = dot(correction, correction);
    if (d < best) {
      nearest = correction;
      best = d;
    }
  }
  return outside ? nearest : [0, 0, 0];
}

/** @param body - Current posture before IK. @param goals - Active constraints.
 * Apply a bounded quasi-static centre-of-mass correction when standing on
 * authored supports. Do not force moving bodies to balance statically during a
 * running transfer. Under a fade, ease the correction out along with the feet. */
export function transfer(body: Skeleton, goals: ReadonlyMap<Joint, Goal>) {
  let weight = 0;
  for (const g of goals.values()) {
    if (g.source.kind === "gait") return;
    if (g.end.role === "Foot" && g.contact) weight = Math.max(weight, g.source.weight ?? 1);
  }
  if (!weight) return;
  const correction = supportOffset(body.center(), support(body, goals, true));
  const d = length(correction);
  if (!d) return;
  // The hands and feet will move less than the root. A 15% overcorrection
  // covers their share of mass. Limit to 7% of stature to preserve intention.
  const shift = scale(correction, weight * Math.min(1.15, (0.07 * body.height) / d));
  body.root.move = add(body.root.move, shift);
  body.forward();
}
