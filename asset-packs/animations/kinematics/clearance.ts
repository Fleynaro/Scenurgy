import { rotateVector, type MotionVec as V } from "@scenurgy/asset-sdk";
import {
  add,
  axis,
  clamp,
  cross,
  dot,
  inverse,
  length,
  mix,
  scale,
  sub,
  unit,
  zero,
} from "./geometry";
import type { Prop } from "./input";
import { solveLinks, type Chain } from "./links";
import type { References } from "./references";
import type { Joint } from "./skeleton";
import type { Goal } from "./solver";

/** @param p - Query centre in local metres. @param extent - Box half spans.
 * @param r - Probe radius. @returns Shortest separating translation.
 * Outside an edge use the closest point, inside use the cheapest exit face. */
function box(p: V, extent: V, r: number): V {
  const [x, y, z] = p,
    [a, b, c] = extent;
  const d = sub(p, [clamp(x, -a, a), clamp(y, -b, b), clamp(z, -c, c)]);
  const n = length(d);
  if (n > 0) return n >= r ? zero : scale(d, (r - n) / n);
  const dx = a - Math.abs(x),
    dy = b - Math.abs(y),
    dz = c - Math.abs(z);
  if (dx <= dy && dx <= dz) return [(x < 0 ? -1 : 1) * (dx + r), 0, 0];
  if (dy <= dz) return [0, (y < 0 ? -1 : 1) * (dy + r), 0];
  return [0, 0, (z < 0 ? -1 : 1) * (dz + r)];
}

/** @param prop - Display shape. @param p - Probe centre in prop metres.
 * @param r - Probe radius. @returns Translation to leave the expanded proxy.
 * Circular forms are exact for equal diameters. For nonuniform curved forms
 * use a conservative enclosing radius. A ring retains a traversable hole. */
function solid(prop: Prop, p: V, r: number): V {
  const half = scale(prop.size, 0.5);
  const [a, b, c] = half,
    [x, y, z] = p;
  switch (prop.shape) {
    case "actor":
      // Actor origins are at their feet. A standing envelope follows that
      // frame independently of a partner's private articulated program.
      return box(sub(p, [0, b, 0]), half, r);
    case "box":
      return box(p, half, r);
    case "sphere": {
      const depth = Math.max(a, b, c) + r - length(p);
      return depth > 0 ? scale(unit(p, [0, 0, -1]), depth) : zero;
    }
    case "cup":
    case "cylinder": {
      // The cylinder has a Y axis. Its intersection with a radial plane is
      // a rectangle, so the same rounded-corner distance applies at the rim.
      const n = Math.hypot(x, z);
      const [radial, up] = box([n, y, 0], [Math.max(a, c), b, Infinity], r);
      return n ? [(radial * x) / n, up, (radial * z) / n] : [radial, up, 0];
    }
    case "ring": {
      const minor = Math.min(0.45 * Math.min(a, b), c);
      const radial = unit([x, y, 0], [1, 0, 0]);
      const off = sub(p, scale(radial, Math.min(a, b) - minor));
      const depth = Math.max(minor, c) + Math.abs(a - b) + r - length(off);
      return depth > 0 ? scale(unit(off, [0, 0, -1]), depth) : zero;
    }
  }
}

/** @param p - Sphere centre. @param a - First capsule pivot. @param b - Last
 * pivot. @param radius - Combined radii. @param fallback - Normal for coincident
 * centres. @returns Shortest displacement out of the inflated capsule. */
function capsule(p: V, a: V, b: V, radius: number, fallback: V) {
  const d = sub(b, a);
  const t = clamp(dot(d, sub(p, a)) / Math.max(1e-12, dot(d, d)));
  const off = sub(p, mix(a, b, t));
  const depth = radius - length(off);
  return depth > 0 ? scale(unit(off, fallback), depth) : zero;
}

/** @param refs - Current solid prop and body frames. @param joint - Probe owner.
 * @param p - Tentative centre in world metres. @returns Correction for the
 * deepest local overlap, with stable order at exact ties. */
export function penetration(refs: References, joint: Joint, p: V) {
  let best: V = zero;
  const r = joint.limit.radius;
  if (joint.role === "Hand" || joint.role === "Forearm") {
    const neck = refs.body.byId.get("neck"),
      head = refs.body.byId.get("head");
    const fallback = rotateVector([joint.sign, 0, 0], refs.actor.rotation);
    // A narrow core models the rib cage, pelvis and abdomen. Keep the shoulder
    // sockets outside it. Clothing and individual soft tissue vary by provider.
    if (neck)
      best = capsule(
        p,
        refs.body.root.position,
        neck.position,
        0.062 * refs.body.height + r,
        fallback,
      );
    if (head) {
      const off = capsule(p, head.position, head.position, head.limit.radius + r, fallback);
      if (dot(off, off) > dot(best, best)) best = off;
    }
  }
  for (const prop of refs.solids) {
    const frame = refs.prop(prop.id);
    if (!frame) continue;
    const local = rotateVector(sub(p, frame.position), inverse(frame.rotation));
    const off = solid(prop, local, r);
    if (dot(off, off) > dot(best, best)) best = rotateVector(off, frame.rotation);
  }
  return best;
}

/** @param refs - Current collision snapshot. @param g - Resolved effector goal.
 * @returns Soft goal respecting available room. Retain hard requests and
 * explicit contacts for residual reporting. Preserve the original marker. */
export function project(refs: References, g: Goal) {
  if (g.contact || g.source.hard) return g.at;
  let p = g.at;
  // Recheck the deepest obstacle after each correction. Three iterations
  // resolve an ordinary corner without unbounded cycling in a narrow gap.
  for (let i = 0; i < 3; i++) {
    const push = penetration(refs, g.end, p);
    if (length(push) < 1e-6) break;
    p = add(p, push);
  }
  return p;
}

/** @param refs - Current collision snapshot. @param mid - Elbow or knee.
 * @param root - Proximal pivot in world metres. @param chain - Measured geometry.
 * @param goal - Relative reach. @param pole - Preferred world bend direction.
 * @param pinned - True for a hard authored pole.
 * @returns The best bounded swivel correction. Rotating the pole about
 * the reach axis moves only the bend, preserving endpoint distance exactly. */
export function swivel(
  refs: References,
  mid: Joint,
  root: V,
  chain: Chain,
  goal: V,
  pole: V,
  pinned: boolean,
) {
  let ik = solveLinks(chain, goal, pole);
  if (pinned || (mid.role !== "Forearm" && !refs.solids.length)) return ik;
  const n = unit(goal, [0, -1, 0]);
  // A point on the elbow circle has derivative n × (elbow - root) with
  // respect to swivel in radians. Least-squares projection of the collision
  // response onto this tangent gives a one-dimensional damped update.
  for (let i = 0; i < 3; i++) {
    const elbow = rotateVector(chain.upper, ik.rotation);
    const push = penetration(refs, mid, add(root, elbow));
    if (length(push) < 0.0005) break;
    const jacobian = cross(n, elbow);
    const step = clamp(dot(push, jacobian) / (dot(jacobian, jacobian) + 0.0004), -0.4, 0.4);
    if (Math.abs(step) < 1e-6) break;
    pole = rotateVector(pole, axis(n, step));
    const candidate = solveLinks(chain, goal, pole);
    const next = add(root, rotateVector(chain.upper, candidate.rotation));
    if (length(penetration(refs, mid, next)) >= length(push)) break;
    ik = candidate;
  }
  return ik;
}
