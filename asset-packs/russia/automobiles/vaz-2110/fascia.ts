import {
  curveSamples,
  side,
  numberPlate,
  type Car,
  type Pen,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";
import { bumperDepth } from "./survey";

/** @param car - Surveyed body. @param p - Moulding options.
 * @param end - Nose +1, tail -1. @returns Nothing.
 * Moulded bumpers carry a real recessed plate and wrap to the wheel houses.
 * Ten control stations define the angle of the return, not a generic cuboid.
 * The middle of each cheek, not the plate or tuning strip, sets overall length. */
function bumper(car: Car, p: TenParameters, end: number) {
  const { d } = car,
    f = end === 1,
    root = f ? "front" : "rear",
    tip = d.nose + bumperDepth;
  const skin: Paint =
    p.bumperTrim === "painted" ? "body" : p.bumperTrim === "black" ? "plastic" : "accent";
  const stop = Math.abs(f ? d.front : d.rear) + d.r + d.gap + 0.024;
  const height = f ? 0.359 : 0.357;
  const recess = f ? 0.018 : 0.04 + (d.survey?.rearRake ?? 0) * 0.17;
  // A centre notch leaves the registration readable even on the curved tail.
  const arc = [
    [0, tip - recess],
    [0.237, tip - recess],
    [0.272, tip - recess * 0.76],
    [0.308, tip],
    [0.55, tip - 0.005],
    [0.675, tip - 0.016],
    [0.77, tip - 0.05],
    [0.816, tip - 0.095],
    [0.839, tip - 0.163],
    [0.84, stop],
  ] as const;
  const levels = [
    [-0.008, 0.067],
    [0.026, 0.041],
    [0.116, 0.012],
    [0.136, 0.007],
    [0.205, 0],
    [0.265, 0.001],
    [height - 0.043, 0.011],
    [height - 0.009, 0.029],
    [height, 0.054],
    [height - 0.014, 0.157],
  ] as const;
  car.add(
    root,
    "Bumper",
    [0, d.floor + 0.19, end * tip],
    [...new Set<Paint>([skin, "rubber"])],
    (m) => {
      for (const s of [-1, 1])
        for (let i = 1; i < arc.length; i++) {
          const a = arc[i - 1],
            b = arc[i];
          if (!a || !b) continue;
          const point = ([x, z]: typeof a, [y, t]: (typeof levels)[number]): V => {
            const r = Math.min(1, Math.max(0, (x - 0.657) / 0.18));
            const roll = Math.max(0, Math.min(1, (z - stop) / 0.205));
            return [s * (x - r * t * 0.54), d.floor + y, end * (z - t * roll)];
          };
          for (let j = 1; j < levels.length; j++) {
            const lo = levels[j - 1],
              hi = levels[j];
            if (!lo || !hi) continue;
            const n: V =
              j === levels.length - 1 ? [0, 1, 0] : [s * (a[1] - b[1]), 0, end * (b[0] - a[0])];
            const a0 = point(a, lo),
              b0 = point(b, lo),
              a1 = point(a, hi),
              b1 = point(b, hi);
            // Average tangents of the measured stations, not the faces. A
            // glossy moulding should roll around the wing, but still break
            // cleanly at the inward return and the plate recess.
            const normal = (v: V): V => {
              const k = v === a0 || v === a1 ? i - 1 : i;
              const l = v === a0 || v === b0 ? j - 1 : j;
              const left = arc[Math.max(0, k - 1)],
                right = arc[Math.min(k + 1, arc.length - 1)];
              const below = levels[Math.max(0, l - 1)],
                above = levels[Math.min(l + 1, levels.length - 1)];
              const r = arc[k],
                t = levels[l];
              if (!left || !right || !below || !above || !r || !t) return n;
              const [x0, , z0] = point(left, t),
                [x1, , z1] = point(right, t);
              const [u0, h0, w0] = point(r, below),
                [u1, h1, w1] = point(r, above);
              const dx = x1 - x0,
                dz = z1 - z0,
                dy = h1 - h0,
                dir = s * end;
              return [-dir * dz * dy, dir * (dz * (u1 - u0) - dx * (w1 - w0)), dir * dx * dy];
            };
            m.face(skin, n, a0, b0, b1, a1, j === levels.length - 1 ? undefined : normal);
          }
          const low = levels[0];
          const lower = (v: typeof a): V => [
            s * v[0] * 0.886,
            d.floor + 0.005,
            end * (v[1] - 0.15),
          ];
          m.face("rubber", [0, -1, 0], point(a, low), point(b, low), lower(b), lower(a));
        }
    },
  );
  if (p.plate) numberPlate(car, end, root);
  if (!f) return;
  const pt = (x: number, y: number, depth: number): V => [x, d.floor + y, tip - depth];
  car.add("front.inlet", "RadiatorGrille", pt(0, 0.088, 0.026), ["void", "gunmetal", skin], (m) => {
    m.face(
      "void",
      [0, 0, 1],
      pt(-0.284, 0.038, 0.044),
      pt(0.284, 0.038, 0.044),
      pt(0.307, 0.142, 0.004),
      pt(-0.307, 0.142, 0.004),
    );
    if (!m.level)
      for (let i = 1; i < 4; i++)
        m.box("gunmetal", pt(0, 0.039 + 0.023 * i, 0.042 - i * 0.009), [0.565, 0.005, 0.009]);
    for (let i = 0; i < p.intakeDividers; i++)
      m.box(
        skin,
        pt(((i + 1) / (p.intakeDividers + 1) - 0.5) * 0.59, 0.091, 0.034),
        [0.024, 0.112, 0.026],
        0.33,
      );
  });
  if (p.splitter)
    car.add("front.splitter", "Splitter", pt(0, -0.022, 0.035), ["carbon"], (m) => {
      m.box("carbon", pt(0, -0.014, 0.071), [1.47, 0.032, 0.174]);
    });
  for (const s of [-1, 1]) {
    const which = car.isLeft(s) ? "left" : "right";
    const x = s * 0.509;
    car.add(
      "front." + which + "Duct",
      "RadiatorGrille",
      pt(x, 0.096, 0.021),
      ["void", "plastic"],
      (m) => {
        m.box("plastic", pt(x, 0.096, 0.035), [0.168, 0.111, 0.033], 0.269);
        m.box("void", pt(x, 0.096, 0.019), [0.139, 0.089, 0.009], 0.269);
      },
    );
    if (p.fogLights)
      car.add(
        "front." + which + "Fog",
        "FogLamp",
        pt(x, 0.094, 0.009),
        ["fog", "reflector"],
        (m) => {
          m.box("reflector", pt(x, 0.094, 0.016), [0.121, 0.068, 0.012], 0.24);
          m.box("fog", pt(x, 0.094, 0.011), [0.109, 0.056, 0.009], 0.24);
        },
      );
  }
}

type Panel = (u: number, v: number, mm: number) => V;
/** @param m - Drawing cursor. @param finish - Intrinsic stock.
 * @param at - Surveyed face. @param end - Outward normal sign.
 * @param a - First station. @param b - Last station. @param lo - Lower height.
 * @param hi - Upper height. @param depth - Relief in mm.
 * @returns Nothing. Follow the curve past the corner instead of attaching
 * empty floating rectangular lamp boxes to the tangent of a round wing. */
function band(
  m: Pen,
  finish: Paint,
  at: Panel,
  end: number,
  a: number,
  b: number,
  lo: number,
  hi: number,
  depth: number,
) {
  const n = Math.max(1, Math.ceil(Math.abs(b - a) * (m.level === 2 ? 4 : m.level === 1 ? 9 : 18)));
  for (let i = 0; i < n; i++) {
    const k = a + ((b - a) * i) / n,
      r = a + ((b - a) * (i + 1)) / n;
    m.face(
      finish,
      [0, 0, end],
      at(k, lo, depth),
      at(r, lo, depth),
      at(r, hi, depth),
      at(k, hi, depth),
    );
  }
}

/** @param car - Surveyed body. @param m - Shared material writer.
 * @param s - Flank sign. @param end - Nose or tail. @param paint - Lens or gasket.
 * @param start - Normalized lower edge. @param finish - Upper edge.
 * @param relief - Layer displacement in metres. @param at - Matching frontal optic.
 * @returns Nothing. Continue the block lamp around the return to the front wing.
 * Simply widening its frontal patch leaves no indicator in a side elevation. */
function returnLens(
  car: Car,
  m: Pen,
  s: number,
  end: number,
  paint: Paint,
  start: number,
  finish: number,
  relief: number,
  at: Panel,
) {
  const d = car.d,
    front = end === 1;
  const rows = m.level === 2 ? 1 : 3;
  const point = (i: number, t: number): V => {
    const frac = i / rows;
    const v = front ? 0.713 + 0.268 * t : 0.532 + 0.239 * t;
    const reach = (front ? 0.23 : 0.203) - Math.abs(t - 0.5) * 0.012;
    // Sculpt the wing edge against the same rolling section as the
    // optical face. Keep y constant while the bonnet rises toward the cowl.
    if (i < 0) return at(s * (front ? 0.981 : 0.993), t, relief * 1000);
    // Coarse sections are a straight chord across the shoulder. Turn
    // the lens on a separate knot outside this chord, not through it.
    if (!i) {
      const [x, y, z] = d.end(end, s, v, relief);
      return [x + s * (relief + 0.003), y, z + (front ? 0.018 * (1 - t) : 0)];
    }
    const y = d.floor + (d.shoulder(end * d.nose) - d.floor) * v;
    const z = end * (d.nose - reach * frac);
    const w = (y - d.floor) / (d.shoulder(z) - d.floor);
    const [x, , a] = side(car, s, z, w, relief);
    return [x, y, a];
  };
  for (let i = 0; i <= rows; i++) {
    const n: V = [s, 0, end * (i === 0 ? 1.2 : i === 1 ? 0.13 : 0.017)];
    m.face(paint, n, point(i - 1, start), point(i, start), point(i, finish), point(i - 1, finish));
  }
}

/** @param car - Surveyed front apron. @param p - Equipment choices.
 * @returns Nothing. The aperture is a slit BELOW the body-colour bridge.
 * Inclined corners, twin reflectors and turn signals share a single rake. */
function mask(car: Car, p: TenParameters) {
  const at: Panel = (u, v, mm) => {
    const [x, y, z] = car.d.end(1, u * (1 - 0.052 * v), 0.713 + 0.268 * v, mm / 1000);
    return [x, y, z + 0.018 * (1 - v)];
  };
  car.add(
    "front.grille",
    "RadiatorGrille",
    at(0, 0.43, 9),
    ["void", "rubber", "body", "gunmetal"],
    (m) => {
      const top = p.bonnetGrille === "letterbox" ? 0.371 : 0.913;
      band(m, "rubber", at, 1, -0.369, 0.369, 0.028, 0.975, 5);
      band(m, "body", at, 1, -0.359, 0.359, 0.051, 0.947, 7);
      band(m, "void", at, 1, -0.322, 0.322, 0.159, top, 10);
      if (m.level === 2) return;
      for (let i = 1; i <= p.grilleBars; i++) {
        const u = (i / (p.grilleBars + 1) - 0.5) * 0.635;
        band(m, "gunmetal", at, 1, u - 0.004, u + 0.004, 0.162, top, 12);
      }
      if (p.bonnetGrille !== "letterbox")
        for (let j = 1; j <= 4; j++) {
          const y = 0.145 + j * 0.15;
          band(
            m,
            p.bonnetGrille === "fins" ? "body" : "gunmetal",
            at,
            1,
            -0.325,
            0.325,
            y,
            y + 0.033,
            14,
          );
        }
    },
  );
  if (p.bonnetBadge)
    car.add(
      "front.grille.badge",
      "Emblem",
      at(0, 0.652, 16),
      ["chrome", "black"],
      (m) => {
        const n = curveSamples(m, [8, 12, 16, 24], [8, 8, 12, 12], 6);
        const a = (i: number, r: number) =>
          at(
            0.058 * r * Math.cos((i * 2 * Math.PI) / n),
            0.652 + 0.185 * r * Math.sin((i * 2 * Math.PI) / n),
            18,
          );
        for (let i = 0; i < n; i++) {
          m.face("chrome", [0, 0, 1], a(i, 1), a(i + 1, 1), a(i + 1, 0.78), a(i, 0.78));
          m.face("black", [0, 0, 1], a(i, 0.78), a(i + 1, 0.78), at(0, 0.652, 18));
        }
        m.rod("chrome", at(-0.024, 0.581, 19), at(0.009, 0.759, 19), 0.0027, 5);
        m.rod("chrome", at(0.009, 0.759, 19), at(0.025, 0.6, 19), 0.0027, 5);
      },
      1,
    );
  for (const s of [-1, 1]) {
    const id = "front." + (car.isLeft(s) ? "left" : "right");
    car.add(
      id,
      "Headlamp",
      at(s * 0.553, 0.5, 9),
      ["rubber", "reflector", "head", "chrome", "lens"],
      (m) => {
        const rect = (paint: Paint, a: number, b: number, y: number, t: number, mm: number) => {
          band(m, paint, at, 1, s * a, s * b, y, t, mm);
        };
        rect("rubber", 0.37, 0.759, 0.022, 0.988, 6);
        rect(p.headlamps === "twinRound" ? "lens" : "reflector", 0.38, 0.749, 0.071, 0.932, 8);
        if (p.headlamps === "block" || m.level === 2) {
          rect("head", 0.399, 0.73, 0.15, 0.864, 10.6);
          if (m.level === 0) {
            // Individual pressed reflector wells behind fluted glass.
            for (const [a, b] of [
              [0.393, 0.511],
              [0.52, 0.737],
            ] as const) {
              rect("chrome", a, b, 0.754, 0.883, 11);
              rect("chrome", a, b, 0.126, 0.242, 11);
              rect("reflector", a + 0.007, b - 0.007, 0.259, 0.308, 11);
              rect("reflector", a + 0.007, b - 0.007, 0.666, 0.714, 11);
            }
          }
          if (!m.level) {
            const count = curveSamples(m, [4, 9, 16, 25], [4, 4, 4, 4], 3);
            for (let i = 1; i < count; i++) {
              const u = 0.389 + (0.349 * i) / count;
              rect("reflector", u, u + 0.0054, 0.128, 0.886, 12);
            }
            rect("chrome", 0.506, 0.515, 0.113, 0.896, 12.8);
          }
        } else
          for (const x of [0.468, 0.656]) {
            const n = curveSamples(m, [8, 12, 20, 32], [6, 8, 10, 12], 6);
            const circle = (i: number, r: number) =>
              at(
                s * (x + 0.084 * r * Math.cos((2 * Math.PI * i) / n)),
                0.5 + 0.419 * r * Math.sin((2 * Math.PI * i) / n),
                13,
              );
            for (let i = 0; i < n; i++) {
              m.face(
                "chrome",
                [0, 0, 1],
                circle(i, 1),
                circle(i + 1, 1),
                circle(i + 1, 0.836),
                circle(i, 0.836),
              );
              m.face(
                "reflector",
                [0, 0, 1],
                circle(i, 0.836),
                circle(i + 1, 0.836),
                circle(i + 1, 0.649),
                circle(i, 0.649),
              );
              m.face("head", [0, 0, 1], circle(i, 0.649), circle(i + 1, 0.649), at(s * x, 0.5, 19));
            }
          }
      },
    );
    const signal = p.indicators === "clear" ? "reflector" : "amber";
    car.add(
      id + ".indicator",
      "Indicator",
      at(s * 0.848, 0.5, 10),
      [...new Set<Paint>(["rubber", signal, "amber"])],
      (m) => {
        returnLens(car, m, s, 1, "rubber", 0.032, 0.986, 0.007, at);
        returnLens(car, m, s, 1, signal, 0.095, 0.925, 0.011, at);
        if (!m.level && signal !== "amber")
          returnLens(car, m, s, 1, "amber", 0.45, 0.515, 0.014, at);
        band(m, "rubber", at, 1, s * 0.76, s * 0.981, 0.032, 0.986, 7);
        band(m, signal, at, 1, s * 0.771, s * 0.966, 0.095, 0.925, 11);
        if (signal !== "amber") band(m, "amber", at, 1, s * 0.806, s * 0.846, 0.34, 0.57, 12);
        if (!m.level)
          for (let j = 0; j < 7; j++) {
            const u = 0.12 + j * 0.105;
            band(m, signal, at, 1, s * 0.776, s * 0.959, u, u + 0.036, 12.6);
          }
      },
    );
  }
}

/** @param car - Rear closure. @param p - Light and exhaust pins.
 * @returns Nothing. Separate moving reflex strip and inboard white
 * reversing lenses from the fixed, independently breakable outer lamps. */
function tail(car: Car, p: TenParameters) {
  const { d } = car,
    root = d.survey?.liftgate ? "boot" : "rear";
  const at: Panel = (u, v, mm) => d.end(-1, u * (1 - v * 0.026), 0.532 + 0.239 * v, mm / 1000);
  const finish: Paint = p.tailStrip === "ruby" ? "red" : p.tailStrip === "smoked" ? "lens" : "body";
  car.add(root + ".reflex", "ReflexPanel", at(0, 0.5, 0), ["rubber", finish], (m) => {
    band(m, "rubber", at, -1, -0.548, 0.548, 0, 1, 10);
    band(m, finish, at, -1, -0.541, 0.541, 0.038, 0.964, 14);
    if (!m.level)
      for (let i = 1; i < 9; i++) {
        const l = i * 0.105;
        band(m, "rubber", at, -1, -0.532, 0.532, l, l + 0.007, 15);
      }
  });
  for (const s of [-1, 1]) {
    const label = car.isLeft(s) ? "left" : "right",
      id = "rear." + label;
    car.add(id, "TailLamp", at(s * 0.877, 0.5, 12), ["rubber", "red"], (m) => {
      returnLens(car, m, s, -1, "rubber", 0, 1, 0.009, at);
      returnLens(car, m, s, -1, "red", 0.046, 0.956, 0.014, at);
      band(m, "rubber", at, -1, s * 0.744, s * 0.993, 0, 1, 9);
      band(m, "red", at, -1, s * 0.751, s * 0.984, 0.046, 0.956, 14);
      if (!m.level) band(m, "rubber", at, -1, s * 0.751, s * 0.984, 0.41, 0.441, 17);
    });
    car.add(
      id + ".indicator",
      "Indicator",
      at(s * 0.87, 0.628, 18),
      ["reflector", "amber"],
      (m) => {
        returnLens(car, m, s, -1, "reflector", 0.456, 0.781, 0.018, at);
        if (!m.level) returnLens(car, m, s, -1, "amber", 0.47, 0.531, 0.019, at);
        band(m, "reflector", at, -1, s * 0.756, s * 0.979, 0.456, 0.781, 18);
        if (!m.level) band(m, "amber", at, -1, s * 0.772, s * 0.97, 0.47, 0.531, 19);
      },
    );
    car.add(
      root + "." + label + "Reverse",
      "ReverseLamp",
      at(s * 0.646, 0.5, 15),
      ["red", "rubber", "reflector"],
      (m) => {
        band(m, "rubber", at, -1, s * 0.548, s * 0.742, 0, 1, 11);
        band(m, "red", at, -1, s * 0.555, s * 0.734, 0.047, 0.948, 14);
        band(m, "reflector", at, -1, s * 0.591, s * 0.708, 0.177, 0.893, 16);
      },
    );
    if (p.exhaust !== "none" && (s > 0 || p.exhaust === "dual" || p.exhaust === "quad")) {
      const x = p.exhaust === "centre" ? 0 : s * 0.472;
      const pt = (a: number, z: number): V => [x + a, d.floor - 0.03, d.tail + z];
      car.add(
        id + "Pipe",
        "Tailpipe",
        pt(0, 0),
        ["chrome", "void"],
        (m) => {
          const n = curveSamples(m, [6, 10, 16, 24], [6, 8, 10, 12], 5);
          for (const a of p.exhaust === "quad" ? [-0.035, 0.035] : [0]) {
            m.rod("chrome", pt(a, 0.35), pt(a, -0.038), 0.029, n);
            m.rod("void", pt(a, -0.036), pt(a, -0.039), 0.024, n);
          }
        },
        1,
      );
    }
  }
}

/** @param car - Installed frame. @param p - Body trim. @returns Nothing. */
export function tenFascia(car: Car, p: TenParameters) {
  bumper(car, p, 1);
  bumper(car, p, -1);
  mask(car, p);
  tail(car, p);
}
