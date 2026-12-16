import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, radians, sub, type Put } from "../surfaces";
import type { Eta2Controls } from "../parameters";
import type { Refinement } from "./controls";
import { actisShoulderBeam, altitude, halfDepth } from "../wings";

/** @param p - Admitted dimensions and split angles. @param side - Wing sign.
 * @param sign - Upper (+1) or lower (-1).
 * @returns A rigid orthonormal hinge shared by the leaf, edging and proxy.
 * The rail has the wing's actual slope. Simply adding an altitude correction
 * to a vertical leaf shears it (the chord is then not normal to the hinge).
 * Rotate about the pitched axis instead; v is distance along that axis. */
export function actisHinge(p: Eta2Controls, side: number, sign: number) {
  const z = -0.965 + p.sweep,
    x = (side * actisShoulderBeam * p.span) / 100,
    y = altitude(p, z) + sign * (halfDepth(p) + 0.053),
    angle = radians(sign === 1 ? p.upperFoils : p.lowerFoils),
    pitch = -Math.atan(altitude(p, 1) - altitude(p, 0)),
    origin: Vec3 = [x, y, z],
    along: Vec3 = [0, -Math.sin(pitch), Math.cos(pitch)],
    rise: Vec3 = [0, Math.cos(pitch), Math.sin(pitch)],
    chord = add(mul(across, -side * Math.cos(angle)), mul(rise, sign * Math.sin(angle))),
    n = add(mul(across, side * Math.sin(angle)), mul(rise, sign * Math.cos(angle)));
  // The lower edge must never penetrate the pad plane at 90°. Limit the
  // part in manufacture, not at a particular pose: no telescoping foils.
  const width = Math.min((0.764 * p.foilWidth) / 100, sign > 0 ? 1 : y - 0.061);
  const point = (u: number, v: number, h: number) =>
    add(origin, add(mul(chord, u * width), add(mul(along, v), mul(n, h))));
  return { origin, angle, pitch, width, point, n };
}

/** @param p - Principal frame. @param fit - Rib pitch and tip cut.
 * @param side - Transverse sign. @param sign - Upper or lower.
 * @param put - Stable component sink. The forward tip rakes aft enough to
 * leave the off-centre cassette clear in the narrowest folded configuration.
 * Braces follow the shrinking trapezoid, including the last rib at high taper. */
export function leaf(p: Eta2Controls, fit: Refinement, side: number, sign: number, put: Put) {
  const root = side < 0 ? "port" : "starboard",
    id = root + (sign === 1 ? ".upper" : ".lower"),
    { point, n, origin } = actisHinge(p, side, sign),
    outer = sub(origin, point(1, 0, 0));
  // v=0 is the trailing rim, v=1 the leading rim. Tip taper changes
  // the unsupported aft edge only; the forward edge protects the socket.
  const at = (u: number, v: number, h: number) => {
    const back = -0.585 + u * (0.018 + 0.0023 * fit.taper),
      fore = 0.54 - 0.408 * u;
    return point(u, back + (fore - back) * v, h);
  };
  put(id, "foil", root, at(0.5, 0.5, 0), "body", (s) => {
    const a = at(0.021, 0, 0.018),
      b = at(1, 0, 0.018),
      c = at(1, 1, 0.018),
      d = at(0.021, 1, 0.018),
      f = (v: Vec3) => sub(v, mul(n, 0.036));
    s.sheet(n, a, b, c, d);
    s.sheet(mul(n, -1), f(a), f(b), f(c), f(d));
    s.sheet(mul(front, -1), a, b, f(b), f(a));
    s.sheet(front, c, d, f(d), f(c));
    s.sheet(sub(b, a), b, c, f(c), f(b));
    s.sheet(outer, a, d, f(d), f(a));
  });
  // Outside enamel and inner graphite are separate painted panels, not
  // front/back light values. Both respond to the same environment.
  for (const face of [-1, 1]) {
    const h = 0.02 * face;
    put(
      id + (face > 0 ? ".fill" : ".radiator"),
      "panel",
      id,
      at(0.52, 0.5, h),
      face > 0 ? "accent" : "shadow",
      (s) => {
        s.sheet(
          mul(n, face),
          at(0.089, 0.047, h),
          at(0.925, 0.047, h),
          at(0.925, 0.953, h),
          at(0.089, 0.953, h),
        );
      },
    );
  }
  for (let i = 1; i <= fit.struts; i++) {
    const v = i / (fit.struts + 1),
      tip = v + (v - 0.5) * 0.18;
    put(
      id + ".rib" + String(i),
      "rib",
      id,
      at(0.5, v, -0.022),
      "metal",
      (s) => {
        s.sheet(
          mul(n, -1),
          at(0.062, v - 0.018, -0.023),
          at(0.964, tip - 0.025, -0.023),
          at(0.964, tip + 0.025, -0.023),
          at(0.062, v + 0.018, -0.023),
        );
      },
      1,
    );
  }
  if (p.seams)
    put(
      id + ".channels",
      "seam",
      id,
      at(0.5, 0.5, -0.021),
      "joint",
      (s) => {
        for (let i = 0; i < 8; i++) {
          const u = 0.13 + 0.095 * i;
          s.sheet(
            mul(n, -1),
            at(u, 0.052, -0.021),
            at(u + 0.008, 0.052, -0.021),
            at(u + 0.008, 0.948, -0.021),
            at(u, 0.948, -0.021),
          );
        }
        for (const v of [0.125, 0.875])
          s.sheet(
            n,
            at(0.115, v, 0.022),
            at(0.885, v, 0.022),
            at(0.885, v + 0.016, 0.022),
            at(0.115, v + 0.016, 0.022),
          );
      },
      0,
    );
  put(id + ".hinge", "hinge", id, origin, "shadow", (s) => {
    s.tube(point(0, -0.61, 0), point(0, 0.567, 0), 0.043, 0.043, s.n(12, 8, 5));
  });
  for (const k of [-1, 1])
    put(
      id + (k < 0 ? ".aft" : ".fore"),
      "mounting",
      id,
      point(0, k * 0.394, 0),
      "metal",
      (s) => {
        s.tube(
          point(0, k * 0.394 - 0.073, 0),
          point(0, k * 0.394 + 0.073, 0),
          0.057,
          0.057,
          s.n(12, 8, 5),
        );
      },
      1,
    );
}
