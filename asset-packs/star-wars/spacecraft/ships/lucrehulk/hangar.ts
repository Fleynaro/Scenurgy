import type { Vec3 } from "@scenurgy/contracts";
import { add, mul, sub, up } from "../../shared/sheet-metal";
import type { LucrehulkControls as P } from "./parameters";
import {
  at,
  block,
  mix,
  radial,
  tangent,
  sides,
  type Frame,
  type Put,
  type Stock,
} from "./drawing";

/** The threshold and the rotating caps of the ring share this section.
 * @param p - Ring controls. @param f - Nominal carrier. @param r - Radial
 * station. @returns Crown above the equatorial plane. The height of the
 * passage is bounded by the lowest roof at its outermost permitted extent. */
export function crown(p: P, f: Frame, r: number) {
  const u = (r - p.inner) / f.span;
  if (u < 0.15) return f.h * mix(0.77, 1, u / 0.15);
  if (u < 0.51) return f.h * mix(1, 0.962, (u - 0.15) / 0.36);
  if (u < 0.91) return f.h * mix(0.962, 0.52, (u - 0.51) / 0.4);
  return mix(0.52 * f.h, 17, (u - 0.91) / 0.09);
}
/** @param p - Ring controls. @param f - Fitted section.
 * @returns Rulers including the mandatory chine breaks and both jambs.
 * Extra width stations inside a straight line do not affect the outline. */
export function section(p: P, f: Frame) {
  return [
    p.inner,
    p.inner + 0.15 * f.span,
    f.middle - f.w,
    p.inner + 0.51 * f.span,
    f.middle + f.w,
    p.inner + 0.91 * f.span,
    500,
  ] as const;
}

/** @param p - Controls. @param f - Nominal frame. @param put - Semantic construction.
 * @param side - Mirror about the longitudinal plane. The hangar runs into the
 * arm along a circular arc. Its deck, jambs and ceiling meet the unfilled
 * opening that was intentionally left out of the cut end of the ring. */
export function hangar(p: P, f: Frame, put: Put, side: number) {
  const a = f.a * side,
    out = mul(tangent(a), -side),
    id = side < 0 ? "port" : "starboard";
  const { middle: r, w, y, ang } = f;
  // u = radial offset from the centreline, d = fraction along the tunnel.
  const bay = (u: number, h: number, d = 0) => at(a + side * ang * d, r + u, h);
  const pos = bay(0, 0);
  const pid = id + ".hangar";
  put(pid, "bay", "carrier", pos, "rim", (s) => {
    const rs = section(p, f);
    for (const i of [1, 2, 3, 4, 5, 6] as const) {
      const x = rs[i - 1] ?? p.inner,
        b = rs[i],
        start = x >= r - w && b <= r + w ? y : 0;
      // Upper/lower sweeps terminate at y = ± half the opening height.
      // Beyond each jamb fill to the equator except for the recessed belt.
      for (const sign of sides) {
        const h = sign * start;
        if (i === rs.length - 1) {
          s.sheet(
            out,
            at(a, x, sign * 13),
            at(a, b, sign * 13),
            at(a, b, sign * 17),
            at(a, x, sign * crown(p, f, x)),
          );
          s.sheet(out, at(a, x, 0), at(a, 491, 0), at(a, 491, sign * 13), at(a, x, sign * 13));
        } else
          s.sheet(
            out,
            at(a, x, h),
            at(a, b, h),
            at(a, b, sign * crown(p, f, b)),
            at(a, x, sign * crown(p, f, x)),
          );
      }
    }
  });
  const strip = (s: Stock, h: number, lo: number, hi: number, n: Vec3) => {
    const count = s.n(11, 6, 3);
    for (let j = 0; j < count; j++) {
      const d = j / count,
        e = (j + 1) / count;
      s.sheet(n, bay(lo, h, d), bay(hi, h, d), bay(hi, h, e), bay(lo, h, e));
    }
  };
  put(pid + ".deck", "floor", pid, bay(0, -y), "deck", (s) => {
    strip(s, -y, -w, w, up);
  });
  put(pid + ".ceiling", "roof", pid, bay(0, y), "graphite", (s) => {
    strip(s, y, -w, w, mul(up, -1));
  });
  put(pid + ".stop", "door", pid, bay(0, 0, 1), "joint", (s) => {
    s.sheet(
      mul(tangent(a + side * ang), -side),
      bay(-w, -y, 1),
      bay(w, -y, 1),
      bay(w, y, 1),
      bay(-w, y, 1),
    );
  });
  for (const sign of sides) {
    const u = sign * w,
      k = pid + (sign < 0 ? ".inner" : ".outer");
    put(k, "wall", pid, bay(u, 0), "graphite", (s) => {
      const n = s.n(11, 6, 3);
      for (let j = 0; j < n; j++) {
        const d = j / n,
          e = (j + 1) / n;
        s.sheet(
          mul(radial(a + side * ang * d), -sign),
          bay(u, -y, d),
          bay(u, y, d),
          bay(u, y, e),
          bay(u, -y, e),
        );
      }
    });
    put(
      k + ".track",
      "rail",
      pid,
      bay(u * 0.67, -y),
      "light",
      (s) => {
        strip(s, -y + 0.12, u * 0.655, u * 0.677, up);
      },
      1,
    );
    put(
      k + ".markers",
      "light",
      pid,
      bay(u * 0.5, -y),
      "cyan",
      (s) => {
        for (let i = 0; i < p.stripes; i++) {
          const d = (i + 0.24) / p.stripes,
            e = (i + 0.46) / p.stripes;
          s.sheet(
            up,
            bay(u * 0.49, 0.23 - y, d),
            bay(u * 0.55, 0.23 - y, d),
            bay(u * 0.55, 0.23 - y, e),
            bay(u * 0.49, 0.23 - y, e),
          );
        }
      },
      1,
    );
    for (let j = 0; j < 5; j++) {
      const d = 0.067 + j * 0.219,
        t = a + side * d * ang,
        centre = bay(u * 0.5, y - 0.95, d),
        rib = k + ".frame" + String(j);
      put(
        rib,
        "track",
        pid,
        centre,
        "rim",
        (s) => {
          block(s, centre, [3.7, 1.9, w + 0.6], t);
          block(s, bay(u - sign * 1.3, 0, d), [3.7, 2 * y, 3.2], t);
        },
        1,
      );
      put(
        rib + ".lamp",
        "light",
        rib,
        centre,
        "cyan",
        (s) => {
          // A paired vertical guide at each frame makes the depth readable
          // even when looking up the unilluminated side of the approach.
          block(s, bay(u * 0.56, y - 2, d), [2.25, 0.55, w * 0.57], t);
          if (s.level === 0) block(s, bay(u - sign * 2.95, 0, d), [4.1, y * 1.21, 0.57], t);
        },
        1,
      );
    }
    // Narrow return panels, grilles and the inboard docking hardware
    // are separate parts. They stop short of the mouth by construction.
    put(
      k + ".louvres",
      "cabinet",
      pid,
      bay(sign * (w + 11), 0),
      "plate",
      (s) => {
        for (const h of [-1, 1]) {
          block(s, add(bay(0.64 * u, h * (y + 10)), mul(out, 0.7)), [1.5, 8, w * 0.56], a);
          block(s, add(bay(sign * (w + 9), h * (y * 0.57)), mul(out, 1.25)), [3, y * 0.59, 7], a);
        }
      },
      0,
    );
    put(
      k + ".vent",
      "groove",
      pid,
      bay(sign * (w + 11), 0),
      "joint",
      (s) => {
        for (let i = 0; i < 7; i++)
          for (const h of [-1, 1]) {
            const e = add(bay(u * (0.43 + i * 0.067), h * (y + 10)), mul(out, 1.52));
            block(s, e, [0.5, 5, w * 0.024], a);
          }
      },
      0,
    );
    // A free-standing rectangular surround makes the mouth legible without
    // covering the traversable middle with an opaque blue rectangle.
    put(k + ".sill", "lip", pid, bay(0, y * sign), "joint", (s) => {
      block(s, bay(0, (y + 1.88) * sign, -0.009), [6.5, 3.76, w * 2 + 7.5], a);
      block(s, bay(u + sign * 1.88, 0, -0.009), [6.5, 2 * y, 3.76], a);
    });
    put(k + ".lamps", "light", pid, bay(0, y * sign), "cyan", (s) => {
      for (const end of sides)
        block(
          s,
          add(bay(end * w * 0.65, (y + 0.84) * sign), mul(out, 5)),
          [0.84, 0.86, w * 0.54],
          a,
        );
    });
    // The rounded supply trunks sweep back around the annulus. Sections
    // progress from the straight mouth post through a 90 degree elbow to
    // concentric rings on the crown. Outward normals follow this moving frame.
    const post = k + ".post",
      q = f.span * 0.092,
      top = f.h * 1.02,
      radius = top - y - 7;
    const start = add(pos, mul(out, q * 0.47)),
      cy = (h: number) => add(start, mul(up, h * sign));
    put(post, "lock", pid, cy(y + 6), "plate", (s) => {
      s.tube(cy(y + 4.3), cy(y + 8), q * 1.05, q * 1.05, s.n(24, 14, 9));
    });
    put(post + ".hood", "duct", post, cy(top), "light", (s) => {
      const n = s.n(5, 3, 2),
        count = s.n(12, 9, 6);
      type Rib = (angle: number) => Vec3;
      let last: Rib | undefined;
      let origin: Vec3 = start;
      const loop = (c: Vec3, u: Vec3, v: Vec3, radiusHere: number) => {
        const current = (theta: number) =>
          add(c, add(mul(u, radiusHere * Math.sin(theta)), mul(v, radiusHere * Math.cos(theta))));
        if (last)
          for (let j = 0; j < count; j++) {
            const x = (j * Math.PI * 2) / count,
              b = ((j + 1) * Math.PI * 2) / count;
            const e = last(x),
              g = last(b),
              h = current(b),
              m = current(x);
            const prev = origin;
            s.sheet(sub(e, prev), e, g, h, m, (vtx) => sub(vtx, vtx === e || vtx === g ? prev : c));
          }
        last = current;
        origin = c;
      };
      for (let i = 0; i <= n; i++) {
        const theta = (i * Math.PI) / (2 * n);
        loop(
          sub(cy(y + 7 + radius * Math.sin(theta)), mul(out, radius * (1 - Math.cos(theta)))),
          radial(a),
          add(mul(out, Math.cos(theta)), mul(up, sign * Math.sin(theta))),
          q,
        );
      }
      const travel = s.n(9, 5, 3);
      for (let j = 1; j <= travel; j++) {
        const b = a + side * ((radius - q * 0.47) / r + (0.38 * j) / travel);
        loop(at(b, r, sign * top), radial(b), mul(up, sign), q * (j === travel ? 0.89 : 1));
      }
      const b = a + side * ((radius - q * 0.47) / r + 0.38);
      loop(at(b + side * 0.018, r, (top - q * 0.45) * sign), radial(b), mul(up, sign), q * 0.59);
      loop(at(b + side * 0.03, r, (top - q) * sign), radial(b), mul(up, sign), q * 0.31);
    });
    put(
      post + ".band",
      "lip",
      post,
      cy(top),
      "rim",
      (s) => {
        const b = a + side * 0.135;
        s.tube(
          at(b, r, top * sign),
          at(b + side * 0.013, r, top * sign),
          q * 1.039,
          q * 1.039,
          s.n(16, 10, 7),
        );
      },
      1,
    );
  }
  // Independent berthing fingers on inner pier and split prow jaws. The
  // clamp tips stop short of centre even at minimum gap and maximum reach.
  for (let i = 0; i <= p.claws; i++) {
    const outer = i === p.claws,
      h = outer ? 0 : mix(-f.h * 0.58, f.h * 0.58, (i + 1) / (p.claws + 1)),
      u = outer ? 486 : p.inner + 12;
    const centre = at(a, u, h),
      name = id + ".claw" + String(i),
      len = p.reach * (outer ? 0.534 : 0.329);
    const claw = (x: number, t: number, z = 0) =>
      add(centre, add(mul(out, len * x), add(mul(up, t), mul(radial(a), z))));
    put(name, "claw", pid, centre, "rim", (s) => {
      if (outer) {
        for (const sign of sides) {
          block(s, claw(0.44, sign * 6.3), [len * 1.09, 5.6, 8.3], a);
          block(s, claw(0.94, sign * 5.7, -3), [14, 6, 12], a);
        }
      } else {
        s.tube(claw(-0.15, 0), claw(0.93, 0, -3), 3.6, 2.3, s.n(8, 6, 4));
        block(s, claw(0.965, 0, -3), [4.6, 9, 6], a);
      }
    });
    put(
      name + ".joint",
      "joint",
      name,
      centre,
      "nickel",
      (s) => {
        s.tube(claw(0.18, -5), claw(0.18, 5), 5.5, 5.5, s.n(9, 7, 4));
      },
      1,
    );
  }
}
