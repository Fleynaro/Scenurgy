import type { Vec3 } from "@scenurgy/contracts";
import { add, mul, up, tau, radians, sub } from "../../shared/sheet-metal";
import {
  at,
  sides,
  block,
  radial,
  receiver,
  lerp,
  mix,
  grain,
  type Frame,
  type Put,
  type Stock,
} from "./drawing";
import type { LucrehulkControls as P } from "./parameters";

/** One ambulatory station, expressed in fractions of the Core Ship radius.
 * @param p - Geometry and pose controls. @param f - Assembly alignment.
 * @param i - Foot index clockwise from forward.
 * @returns Pins for the twin struts, level toe, pad and chamber. Locating
 * legs half a pitch off the transom leaves room for the service sleeve. */
export function carriage(p: P, f: Frame, i: number) {
  const a = Math.PI + (tau * (i + 0.5)) / p.legs;
  const site = (r: number, y: number, x = 0) =>
    add(at(a, p.radius * r, p.radius * y, p.radius * x), mul(up, f.drop));
  // Before the shoe comes through, the curved fairing must move clear. Extend
  // the lower strut last; it runs outside the rounded belly, not through it.
  const t = Math.max(0, (p.gear - 0.28) / 0.72),
    u = Math.min(1, t * 1.8),
    v = Math.max(0, (t - 0.28) / 0.72);
  const footR = mix(0.605, p.padReach / 100, v),
    sole = mix(-0.665, -1 - p.clearance / 100, v);
  const hip = site(0.625, -0.354),
    knee = site(mix(0.652, 0.907, u), mix(-0.514, -0.792, u)),
    toe = site(footR, sole + 0.055),
    pad = site(footR, sole),
    pivot = site(Math.cos(top) * Math.cos(half), -Math.sin(top));
  return {
    a,
    hip,
    knee,
    toe,
    pad,
    pivot,
    site,
    width: (p.shoe * p.radius) / 1000,
    id: "core.leg" + String(i),
  };
}
// The meridian start and end are in radians. The tangent arc between them
// becomes a real movable panel; no complete second sphere hides the joints.
const top = 0.106,
  end = 0.969,
  half = 0.115;
const latitude = (a: number, v: number, r: number) => at(a, r * Math.cos(v), r * Math.sin(v));
/** @param p - Module assignment. @param f - Carrier frame. @param put - Part sink.
 * @param i - Repeated pocket. All three levels use identical pivot centres;
 * the cheaper levels merely simplify bushings, curved blades and fairings. */
function gearStation(p: P, f: Frame, put: Put, i: number) {
  const { a, hip, knee, toe, pad, pivot, site, width, id } = carriage(p, f, i),
    r = p.radius;
  const swing = radians(p.fairingSwing) * Math.min(1, p.gear / 0.62),
    c = Math.cos(swing),
    d = Math.sin(swing);
  // A revolute joint in the local vertical/radial plane. Translating the
  // original spherical strip back about its upper chord retains curvature.
  const cover = (theta: number, v: number, depth: number) => {
    const radius = Math.cos(v) * depth,
      x = radius * Math.cos(theta) - Math.cos(top) * Math.cos(half),
      y = Math.sin(top) - Math.sin(v) * depth;
    return site(
      Math.cos(top) * Math.cos(half) + x * c - y * d,
      -Math.sin(top) + x * d + y * c,
      radius * Math.sin(theta),
    );
  };
  put(id + ".flap", "flap", "core", pivot, "light", (s) => {
    const n = s.n(8, 5, 3);
    for (let j = 0; j < n; j++) {
      const v = mix(top, end, j / n),
        w = mix(top, end, (j + 1) / n);
      const o = cover(0, v, 1),
        out = sub(o, cover(0, v, 0.93));
      for (const sign of sides) {
        const b = half * sign,
          e = cover(b, v, 1),
          h = cover(b, w, 1);
        s.sheet(out, o, e, h, cover(0, w, 1));
        if (p.gear === 0) continue;
        const k = cover(b, v, 0.982),
          m = cover(b, w, 0.982);
        s.sheet(mul(out, -1), cover(0, v, 0.982), k, m, cover(0, w, 0.982));
        s.sheet(sub(e, o), e, k, m, h);
        if (j === n - 1) s.sheet(sub(h, e), cover(0, w, 1), h, m, cover(0, w, 0.982));
        if (!j) s.sheet(sub(e, h), o, e, k, cover(0, v, 0.982));
      }
    }
  });
  // No invisible gear underneath a shut cover. A real pocket when open:
  // cap inside the recessed wall, bottom sill and two reveals up to the skin.
  if (!p.gear) return;
  const centre = site(0.6, -0.46);
  put(id + ".well", "well", "core", centre, "recess", (s) => {
    const n = s.n(8, 5, 3);
    const wall = (theta: number, v: number, k: number) =>
      add(mul(up, f.drop), latitude(a + theta, -v, r * k));
    for (let j = 0; j < n; j++) {
      const v = mix(top, end, j / n),
        w = mix(top, end, (j + 1) / n);
      s.sheet(
        radial(a),
        wall(-half, v, 0.73),
        wall(half, v, 0.73),
        wall(half, w, 0.73),
        wall(-half, w, 0.73),
      );
      for (const b of [-half, half]) {
        s.sheet(
          sub(wall(0, v, 1), wall(b, v, 1)),
          wall(b, v, 1),
          wall(b, w, 1),
          wall(b, w, 0.73),
          wall(b, v, 0.73),
        );
      }
    }
    for (const v of [top, end])
      s.sheet(
        mul(up, v === end ? 1 : -1),
        wall(-half, v, 1),
        wall(half, v, 1),
        wall(half, v, 0.73),
        wall(-half, v, 0.73),
      );
  });
  const pin = (s: Stock, v: Vec3, span: number, diam: number) => {
    const axis = at(a, 0, 0, span * r * 0.5);
    s.tube(sub(v, axis), add(v, axis), (diam * r) / 2, (diam * r) / 2, s.n(10, 7, 5));
  };
  put(
    id + ".hinge",
    "hinge",
    id + ".flap",
    pivot,
    "rim",
    (s) => {
      pin(s, pivot, 0.19, 0.039);
    },
    1,
  );
  put(id, "leg", id + ".well", hip, "graphite", (s) => {
    s.tube(hip, knee, r * 0.044, r * 0.039, s.n(8, 6, 4));
    if (!s.level) pin(s, hip, 0.12, 0.076);
  });
  put(id + ".knee", "knee", id, knee, "nickel", (s) => {
    pin(s, knee, 0.123, 0.099);
  });
  put(id + ".shin", "shin", id + ".knee", knee, "joint", (s) => {
    for (const sign of sides) {
      const offset = at(a, 0, 0, sign * 0.028 * r);
      s.tube(add(knee, offset), add(toe, offset), r * 0.023, r * 0.014, s.n(7, 5, 4));
    }
  });
  put(id + ".toe", "toe", id + ".shin", toe, "rim", (s) => {
    pin(s, toe, 0.085, 0.049);
  });
  put(id + ".shoe", "shoe", id + ".toe", pad, "graphite", (s) => {
    // Broad two-tiered shoe with a flat sole. The central upright reaches
    // the ankle and shares its centre, even with a non-default stroke.
    const thick = add(pad, mul(up, r * 0.016));
    block(s, add(pad, mul(up, r * 0.008)), [width, r * 0.016, r * 0.102], a);
    s.tube(thick, toe, r * 0.033, r * 0.018, s.n(9, 7, 4));
    if (!s.level)
      for (const sign of sides) {
        const heel = add(thick, at(a, sign * 0.036 * r, 0));
        s.tube(heel, toe, r * 0.009, r * 0.012, 5);
      }
  });
  for (const sign of sides) {
    const lift = site(0.678, -0.18, sign * 0.046),
      k = add(knee, at(a, 0, 0, sign * 0.046 * r)),
      slot = id + (sign < 0 ? ".left" : ".right");
    put(
      slot,
      "servo",
      id,
      lift,
      "nickel",
      (s) => {
        s.tube(lift, k, r * 0.008, r * 0.008, s.n(6, 5, 4));
      },
      1,
    );
    put(
      slot + ".barrel",
      "joint",
      slot,
      lift,
      "rim",
      (s) => {
        s.tube(lift, lerp(lift, k, 0.48), r * 0.014, r * 0.014, 6);
      },
      0,
    );
  }
  put(
    id + ".link",
    "servo",
    id + ".flap",
    hip,
    "joint",
    (s) => {
      s.tube(hip, cover(0, 0.41, 0.99), r * 0.017, r * 0.014, 6);
    },
    1,
  );
}

/** @param p - Independent command module. @param f - Offset along the release axis.
 * @param put - Parent drawing sink. Same code whether carried or displayed alone.
 * Latitude rows at the equator and at the pocket lips are shared even at far LOD. */
export function coreShip(p: P, f: Frame, put: Put) {
  const r = p.radius,
    c: Vec3 = [0, f.drop, 0];
  const point = (u: number, v: number, h = 1) => add(c, latitude(u, v, r * h));
  const owner = p.ring ? "carrier" : undefined;
  put("core", "core", owner, c, "shell", (s) => {
    const normal = (v: Vec3) => sub(v, c);
    const panel = (a: number, b: number, x: number, y: number) => {
      const lo = point(a, x),
        hi = point(b, y);
      // At poles collapse exactly one side and emit a triangle; a vanishing
      // quadrilateral would poison the normal and geometry validator.
      if (x === -Math.PI / 2) s.sheet(normal(lo), lo, hi, point(a, y), undefined, normal);
      else if (y === Math.PI / 2) s.sheet(normal(hi), lo, point(b, x), hi, undefined, normal);
      else s.sheet(normal(lo), lo, point(b, x), hi, point(a, y), normal);
    };
    const step = tau / p.legs;
    const count = Math.max(1, Math.round(s.n(53, 30, 15) / p.legs));
    for (let i = 0; i < p.legs; i++) {
      const a = Math.PI + step * (i + 0.5);
      // The same angular knots border the two pole regions and the flaps.
      // Never span a removable fairing with triangles from the shell.
      for (let j = -2; j < count; j++) {
        const angle = (k: number) =>
          a + (k < 0 ? half * (k + 1) : half + ((step - 2 * half) * k) / count);
        const strip = (x: number, y: number, n: number) => {
          for (let k = 0; k < n; k++)
            panel(
              angle(j),
              angle(j + 1),
              mix(x, y, k / n),
              k === n - 1 ? y : mix(x, y, (k + 1) / n),
            );
        };
        strip(-Math.PI / 2, -end, s.n(5, 3, 2));
        if (j >= 0) strip(-end, -top, s.n(8, 5, 3));
        strip(-top, Math.PI / 2, s.n(15, 9, 5));
      }
    }
  });
  for (let i = 0; i < p.legs; i++) gearStation(p, f, put, i);
  // Narrow plated shoulders with inset brass portholes. Below the equator,
  // leave a break at each leg site; a complete belt would bar the pocket.
  for (const [row, v] of [0, 0.34, 0.71, -0.34, -0.71].entries()) {
    const key = "core.belt" + String(row),
      centre = add(c, mul(up, r * Math.sin(v)));
    put(key, "groove", "core", centre, "joint", (s) => {
      const n = s.n(8, 5, 3),
        w = row ? 0.006 : 0.014;
      for (let i = 0; i < p.legs; i++) {
        const pitch = tau / p.legs,
          a = Math.PI + pitch * (i + 0.5),
          gap = v < 0 ? half : 0;
        for (let j = 0; j < n; j++) {
          const x = a + gap + ((pitch - 2 * gap) * j) / n,
            y = a + gap + ((pitch - 2 * gap) * (j + 1)) / n;
          const k = s.n(1.005, 1.012, 1.028);
          s.sheet(
            radial(x),
            point(x, v - w, k),
            point(y, v - w, k),
            point(y, v + w, k),
            point(x, v + w, k),
          );
        }
      }
    });
    put(
      key + ".windows",
      "window",
      key,
      centre,
      row ? "warm" : "cyan",
      (s) => {
        for (let i = 0; i < p.legs; i++) {
          const pitch = tau / p.legs,
            a = Math.PI + pitch * (i + 0.5);
          const n = s.n(14, 6, 2);
          for (let j = 0; j < n; j++) {
            const x = a + 0.125 + ((pitch - 0.25) * (j + 0.2)) / n,
              h = row ? 0.004 : 0.008,
              w = row ? 0.012 : 0.105,
              layer = s.n(1.006, 1.013, 1.029);
            if (row === 0 ? j !== 1 : j > 0 && grain(p.detailSeed, 1000 * row + 100 * i + j) > 0.68)
              continue;
            s.sheet(
              radial(x),
              point(x, v - h, layer),
              point(x + w, v - h, layer),
              point(x + w, v + h, layer),
              point(x, v + h, layer),
            );
          }
        }
      },
      1,
    );
  }
  // Staggered service panels and the four removable fleet chevrons follow
  // spherical charts. Pigment only, never a baked terminator or light map.
  for (let i = 0; i < 24; i++) {
    const a = (i * tau) / 24;
    const site = "core.tile" + String(i);
    put(
      site,
      "groove",
      "core",
      point(a, 0.5),
      "rim",
      (s) => {
        for (let j = 0; j < 8; j++) {
          const v = 0.04 + j * 0.126;
          s.sheet(
            radial(a),
            point(a, v, 1.004),
            point(a + 0.005, v, 1.004),
            point(a + 0.005, v + 0.126, 1.004),
            point(a, v + 0.126, 1.004),
          );
        }
      },
      0,
    );
    if (grain(p.detailSeed, i + 210) < p.repairs / 100)
      put(
        site + ".service",
        "patch",
        site,
        point(a, 0.31),
        "plate",
        (s) => {
          for (let j = 0; j < 7; j++) {
            const x = a + grain(i, j) * 0.18,
              v = 0.093 + j * 0.135;
            s.sheet(
              radial(x),
              point(x, v, 1.006),
              point(x + 0.051, v, 1.006),
              point(x + 0.051, v + 0.069, 1.006),
              point(x, v + 0.069, 1.006),
            );
          }
        },
        0,
      );
  }
  if (p.corePaint > 0)
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8;
      put("core.flash" + String(i), "bar", "core", point(a, 0.53), "mark", (s) => {
        const k = s.n(1.009, 1.019, 1.043),
          n = s.n(9, 7, 5);
        for (let j = 0; j < n; j++) {
          const x = a + 0.063 + (j * 0.66) / n,
            y = x + 0.66 / n;
          for (const v of [0.39, 0.79])
            s.sheet(
              radial(x),
              point(x, v, k),
              point(y, v, k),
              point(y, v + 0.076, k),
              point(x, v + 0.076, k),
            );
        }
        s.sheet(
          radial(a),
          point(a, 0.322, k),
          point(a + 0.185, 0.322, k),
          point(a + 0.08, 0.153, k),
        );
      });
    }
  // Cylindrical transom interface stays with the sphere. Do not leave a
  // neck floating between the translating body and the withdrawn service arm.
  put("core.socket", "lip", "core", [0, f.drop, -f.neck], "rim", (s) => {
    s.tube([0, f.drop, -r * 0.93], [0, f.drop, -f.neck], r * 0.147, r * 0.144, s.n(24, 16, 9));
  });
  const topY = (r * p.mast) / 100,
    x = (r * p.crossbar) / 100;
  const mast = (y: number, z = 0, u = 0): Vec3 => [u * x, f.drop + r * 0.81 + topY * y, r * z];
  put("core.neck", "neck", "core", mast(0.27), "plate", (s) => {
    s.tube(mast(-0.04), mast(0.54), r * 0.101, r * 0.063, s.n(14, 8, 6));
    s.tube(mast(0.02, 0.444), mast(0.54, 0.444), r * 0.068, r * 0.072, s.n(10, 8, 6));
    s.tube(mast(0.45), mast(0.45, 0.444), r * 0.051, r * 0.041, 7);
  });
  for (const [i, z] of [0, 0.444].entries()) {
    const id = "core.bridge" + String(i),
      y = i ? 0.507 : 0.357,
      base = mast(y, z),
      q = r * (i ? 0.143 : 0.229);
    put(id, "bridge", "core.neck", base, "light", (s) => {
      s.tube(mast(y, z), mast(y + 0.053, z), q, q * 0.7, s.n(22, 14, 8));
      s.tube(mast(y - 0.022, z), mast(y, z), q * 0.84, q, s.n(22, 14, 8));
    });
    put(id + ".viewport", "window", id, base, "cyan", (s) => {
      s.tube(mast(y - 0.028, z), mast(y - 0.015, z), q * 0.835, q * 0.893, s.n(22, 14, 8), false);
    });
  }
  put("core.mast", "mast", "core.neck", mast(0.58), "rim", (s) => {
    s.box(mast(0.533, 0.444), [x * 0.077, topY * 0.135, r * 0.108]);
  });
  put("core.crossbar", "wing", "core.mast", mast(0.58), "plate", (s) => {
    s.box(mast(0.58, 0.444), [x * 0.636, topY * 0.033, r * 0.071]);
    for (const sign of sides)
      s.box(mast(0.58, 0.444, sign * 0.31), [x * 0.068, topY * 0.069, r * 0.106]);
  });
  if (p.reflectors)
    for (const sign of sides) {
      const a = sign * 1.04;
      receiver(
        put,
        "core",
        sign < 0 ? "core.dishP" : "core.dishS",
        add(c, at(a, r * 0.56, r * 1.004)),
        a,
        r * 0.16,
      );
    }
}
