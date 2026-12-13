import type { Vec3 } from "@scenurgy/contracts";
import { across, add, cross, front, mid, mul, sub } from "../../shared/panel-writer";
import type { Box } from "../../shared/tie/construction";
import { type Layout, type Put, unit } from "../../shared/tie/drawing";
import { mounting } from "../../shared/tie/mounting";
import type { InterceptorParameters } from "./parameters";

/** Map the central vertical panel and canted wings from a shared seam.
 * The longer projection of each tip is +Z. The lower tip chord is the
 * actual contact edge, shifted up by half the rail's axial extent. */
function plan(p: InterceptorParameters, s: number) {
  const x = (s * p.span) / 2,
    h = p.height / 2,
    rise = h - p.notch / 2;
  const fold = (p.cant * Math.PI) / 180;
  const drop = (p.gauge * Math.sin(fold)) / 2;
  const toe = (rise - drop) * Math.tan(fold),
    nose = p.chord * (p.taper / 100),
    aft = nose - p.chord;
  const y = (sign: number) => h + (sign * p.notch) / 2;
  const corner = (sign: number): Vec3 => [x, y(sign), aft];
  const shoulder = (sign: number): Vec3 => [x, y(sign), p.shoulder];
  const sole = (sign: number): Vec3 => [x - s * toe, h + sign * (h - drop), aft + 0.21];
  const knuckle = (sign: number): Vec3 => [x - s * toe, h + sign * (h - drop), p.rake];
  const tip = (sign: number): Vec3 => [x, y(sign), nose];
  const heel = mid(sole(-1), knuckle(-1));
  const contact: Vec3 = [heel[0] + (s * p.gauge * Math.cos(fold)) / 2, 0, heel[2]];
  return { x, h, nose, aft, corner, shoulder, sole, knuckle, tip, contact, fold };
}
/** @returns The midpoint of each actual tilted rail's lower contact edge. */
export function feet(p: InterceptorParameters) {
  return [-1, 1].map((s) => plan(p, s).contact);
}
/** @param a - First point. @param b - Last point. @param t - Affine fraction. */
const mix = (a: Vec3, b: Vec3, t: number) => add(a, mul(sub(b, a), t));
/** One planar photovoltaic subassembly. A normal offset gives proper wall
 * thickness in each wing's frame; neither a photo nor a hidden full rectangle
 * spans the open notch. Signed inward strips follow each convex edge. */
function section(
  p: InterceptorParameters,
  put: Put,
  owner: string,
  name: string,
  normal: Vec3,
  points: readonly Vec3[],
  parkedEdge = -1,
) {
  const midPoint = mul(
      points.reduce((a, b) => add(a, b)),
      1 / points.length,
    ),
    half = p.gauge / 2;
  const move = (q: Vec3, offset: number) => add(q, mul(normal, offset));
  const v = (i: number) => {
    const result = points[i % points.length];
    if (!result) throw Error("Missing panel vertex");
    return result;
  };
  put(name, "cell", owner, midPoint, "cell", (w) => {
    for (const side of [-1, 1])
      for (let i = 1; i < points.length - 1; i++) {
        const d = side * half * 0.48;
        w.sheet(mul(normal, side), move(v(0), d), move(v(i), d), move(v(i + 1), d));
      }
  });
  if (p.channels)
    put(
      name + ".grid",
      "fin",
      name,
      midPoint,
      "conductor",
      (w) => {
        for (let i = 1; i <= p.channels; i++) {
          // Parametric strips interpolate the near and far pair of edges. On the
          // triangle a complete pair collapses to a point, never a filled notch.
          const t = i / (p.channels + 1),
            thick = 0.00175;
          for (const side of [-1, 1]) {
            const d = side * (half * 0.48 + 0.001);
            const edge = (u: number) => move(mix(v(0), v(1), u), d);
            const across = (u: number) => move(mix(v(points.length - 1), v(2), u), d);
            if (points.length === 3)
              w.sheet(mul(normal, side), edge(t), edge(t + thick), across(t));
            else w.sheet(mul(normal, side), edge(t), edge(t + thick), across(t + thick), across(t));
          }
        }
      },
      0,
    );
  for (let i = 0; i < points.length; i++) {
    const a = v(i),
      b = v(i + 1),
      base = mid(a, b),
      edge = name + ".rail" + String(i);
    const raw = unit(cross(normal, sub(b, a))),
      toward = sub(midPoint, base);
    const inside = mul(
      raw,
      raw[0] * toward[0] + raw[1] * toward[1] + raw[2] * toward[2] < 0 ? -1 : 1,
    );
    // Mitre both corners along adjacent edges. A square-cut strip would
    // poke through the deck where the two forward triangular tips meet.
    const offset = (point: Vec3, other: Vec3) => {
      const toward = unit(sub(other, point)),
        projection = Math.abs(
          toward[0] * inside[0] + toward[1] * inside[1] + toward[2] * inside[2],
        );
      return add(
        point,
        mul(toward, Math.min(Math.hypot(...sub(other, point)) * 0.35, p.rim / projection)),
      );
    };
    const ia = offset(a, v(i + points.length - 1)),
      ib = offset(b, v(i + 2));
    const railA = mid(a, ia),
      railB = mid(b, ib);
    put(
      edge,
      i === parkedEdge && p.parked ? "cleat" : "rail",
      name,
      base,
      i === parkedEdge && p.parked ? "joint" : "hull",
      (w) => {
        const outer = mul(inside, -1);
        for (const k of [-1, 1]) {
          const a0 = move(a, k * half),
            b0 = move(b, k * half),
            a1 = move(ia, k * half),
            b1 = move(ib, k * half);
          w.sheet(mul(normal, k), a0, b0, b1, a1);
        }
        w.sheet(outer, move(a, half), move(a, -half), move(b, -half), move(b, half));
        w.sheet(inside, move(ia, half), move(ia, -half), move(ib, -half), move(ib, half));
      },
    );
    put(
      edge + ".trim",
      "trim",
      edge,
      base,
      "edge",
      (w) => {
        const d = half + 0.005;
        // End the trim shy of each corner, including the lower deck edge.
        for (const s of [-1, 1])
          w.bar(
            move(mix(railA, railB, 0.04), s * d),
            move(mix(railA, railB, 0.96), s * d),
            normal,
            p.rim * 0.32,
            0.015,
          );
      },
      1,
    );
    for (let j = 0; j < 4; j++) {
      // End hardware cannot extend lower than the tilted shoe. Narrower
      // rims admit less stand-off at a given angle of inward cant.
      const standoff = Math.min(0.016, p.rim * 0.1);
      const t = 0.13 + j * 0.24,
        c = move(mix(railA, railB, t), half + standoff);
      put(
        edge + ".shoe" + String(j),
        "plate",
        edge,
        c,
        "metal",
        (w) => {
          w.bar(
            move(mix(railA, railB, t - 0.016), half + standoff),
            move(mix(railA, railB, t + 0.016), half + standoff),
            normal,
            p.rim * 0.56,
            0.019,
          );
        },
        0,
      );
    }
  }
}
/** @param s - Side of the common module. The forward V is a spatial void,
 * not a subtractive effect limited to one camera or LOD. */
export function interceptorWing(p: InterceptorParameters, l: Layout, put: Put, s: number) {
  const { x, h, corner, shoulder, sole, knuckle, tip, fold } = plan(p, s),
    id = s < 0 ? "port" : "starboard";
  const hub: Vec3 = [x, h, 0];
  put(id, "wing", "pod", hub, "edge", (w) => {
    w.bar([x, h - p.notch / 2, 0], [x, h + p.notch / 2, 0], across, p.spoke * 1.83, p.gauge * 1.32);
  });
  section(p, put, id, id + ".waist", mul(across, s), [
    corner(-1),
    shoulder(-1),
    shoulder(1),
    corner(1),
  ]);
  for (const k of [-1, 1]) {
    const root = id + (k < 0 ? ".lower" : ".upper"),
      n: Vec3 = [s * Math.cos(fold), k * Math.sin(fold), 0];
    const a = corner(k),
      b = shoulder(k),
      c = knuckle(k),
      d = sole(k),
      end = tip(k);
    section(p, put, id, root + ".aft", n, [a, b, c, d], k < 0 ? 2 : -1);
    section(p, put, id, root + ".sweep", n, [b, end, c]);
    // A diagonal stiffener bridges the meeting line of the two panels.
    put(root + ".brace", "spoke", id, mid(b, c), "metal", (w) => {
      w.bar(mix(b, c, 0.11), mix(b, c, 0.86), n, p.spoke * 1.24, p.gauge + 0.064);
    });
    put(
      root + ".trim",
      "trim",
      id,
      mid(b, c),
      "edge",
      (w) => {
        w.bar(
          add(mix(b, c, 0.115), mul(n, p.gauge / 2 + 0.035)),
          add(mix(b, c, 0.85), mul(n, p.gauge / 2 + 0.035)),
          n,
          p.spoke * 0.46,
          0.018,
        );
      },
      1,
    );
    // Two distinct tips survive as separate closed silhouettes. These are
    // stationary sculpted end caps only, with no behaviour or special effects.
    put(root + ".cap", "plate", id, end, "metal", (w) => {
      w.box(end, [p.gauge * 1.27, p.rim, 0.31]);
    });
    put(
      root + ".plug",
      "socket",
      root + ".cap",
      end,
      "edge",
      (w) => {
        w.tube(add(end, mul(front, 0.13)), add(end, mul(front, 0.24)), 0.056, 0.042, 8);
      },
      1,
    );
    put(
      root + ".rail",
      "trim",
      id,
      mid(b, end),
      "metal",
      (w) => {
        w.bar(mix(b, end, 0.065), mix(b, end, 0.96), across, p.spoke * 0.53, p.gauge + 0.04);
      },
      1,
    );
  }
  mounting(p, l, put, s, id);
}
/** Piecewise proxies shrink with chord; in particular no collision box spans
 * from the upper to lower wing ahead of the waist. Rotation is about Z. */
export function interceptContacts(p: InterceptorParameters, l: Layout, box: Box) {
  for (const s of [-1, 1]) {
    const id = s < 0 ? "port" : "starboard";
    const { corner, shoulder, sole, knuckle, tip, fold } = plan(p, s);
    const start = p.radius - 0.07,
      end = p.span / 2;
    box(
      id + ".spar",
      "brace",
      [(s * (start + end)) / 2, l.cy, 0],
      [end - start, p.spar * 2.5, p.spar * 2.5],
    );
    box(id, "waist", mid(corner(-1), shoulder(1)), [p.gauge, p.notch, p.shoulder - corner(1)[2]]);
    for (const k of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const a = corner(k),
          b = tip(k),
          d = sole(k),
          c = knuckle(k),
          t = (i + 0.5) / 10;
        const aft = mix(a, d, t),
          fwd = mix(b, c, t),
          rot = (s * k * fold) / 2;
        box(
          id,
          (k < 0 ? "low" : "high") + String(i),
          mid(aft, fwd),
          [p.gauge, Math.hypot(...sub(d, a).slice(0, 2)) / 10, fwd[2] - aft[2]],
          [0, 0, Math.sin(rot), Math.cos(rot)],
        );
      }
  }
}
