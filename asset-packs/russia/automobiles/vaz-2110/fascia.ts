import {
  curveSamples,
  side,
  type Car,
  type Pen,
  type V,
  type Paint,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { TenParameters } from "./parameters";
import { bumper } from "./bumpers";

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
    const reach = (front ? 0.206 + 0.035 * t : 0.204) - Math.abs(t - 0.5) * 0.012;
    // Sculpt the wing edge against the same rolling section as the
    // optical face. Keep y constant while the bonnet rises toward the cowl.
    if (i < 0) return at(s * (front ? 0.981 : 0.993), t, relief * 1000);
    // Coarse sections are a straight chord across the shoulder. Turn
    // the lens on a separate knot outside this chord, not through it.
    if (!i) {
      const [x, y, z] = d.end(end, s, v, relief);
      return [x + s * (relief + 0.003), y, z + (front ? 0.032 * (1 - t) : 0)];
    }
    const y = d.floor + (d.shoulder(end * d.nose) - d.floor) * v;
    const z = end * (d.nose - reach * frac);
    const w = (y - d.floor) / (d.shoulder(z) - d.floor);
    const [x, , a] = side(car, s, z, w, relief);
    return [x, y, a];
  };
  for (let i = 0; i <= rows; i++) {
    const n: V = [s, 0, end * (i === 0 ? 1.2 : i === 1 ? 0.13 : 0.017)];
    const a = point(i - 1, start),
      b = point(i, start),
      c = point(i, finish),
      e = point(i - 1, finish);
    // The glass rolls off the face into the fender. Avoid rendering
    // different flat colour swatches on each side of the same lens.
    m.face(paint, n, a, b, c, e, (v) => {
      const k = v === a || v === e ? i - 1 : i;
      const angle = k < 0 ? 1.15 : 0.48 * (1 - k / rows);
      return [s * Math.cos(angle), 0.14, end * Math.sin(angle)];
    });
  }
}

/** @param car - Surveyed front apron. @param p - Equipment choices.
 * @returns Nothing. The aperture is a slit BELOW the body-colour bridge.
 * Inclined corners, twin reflectors and turn signals share a single rake. */
function mask(car: Car, p: TenParameters) {
  const at: Panel = (u, v, mm) => {
    const [x, y, z] = car.d.end(1, u * (1 - 0.041 * v), 0.713 + 0.268 * v, mm / 1000);
    return [x, y, z + 0.032 * (1 - v)];
  };
  car.add(
    "front.grille",
    "RadiatorGrille",
    at(0, 0.43, 9),
    ["void", "rubber", "body", "gunmetal"],
    (m) => {
      const top = p.bonnetGrille === "letterbox" ? 0.429 : 0.913;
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
      [...new Set<Paint>(["rubber", signal, "amber", "white"])],
      (m) => {
        returnLens(car, m, s, 1, "rubber", 0.032, 0.986, 0.007, at);
        returnLens(car, m, s, 1, signal, 0.095, 0.925, 0.011, at);

        band(m, "rubber", at, 1, s * 0.76, s * 0.981, 0.032, 0.986, 7);
        band(m, signal, at, 1, s * 0.771, s * 0.966, 0.095, 0.925, 11);
        if (signal !== "amber") band(m, "amber", at, 1, s * 0.807, s * 0.833, 0.427, 0.551, 12);
        if (!m.level)
          for (let j = 0; j < 7; j++) {
            const u = 0.12 + j * 0.105;
            const flute = signal === "reflector" ? "white" : signal;
            band(m, flute, at, 1, s * 0.776, s * 0.959, u, u + 0.024, 12.6);
            returnLens(car, m, s, 1, flute, u, u + 0.024, 0.013, at);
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
    root = "boot";
  const at: Panel = (u, v, mm) => d.end(-1, u * (1 - v * 0.026), 0.532 + 0.239 * v, mm / 1000);
  const finish: Paint = p.tailStrip === "ruby" ? "red" : p.tailStrip === "smoked" ? "lens" : "body";
  car.add(root + ".reflex", "ReflexPanel", at(0, 0.5, 0), ["rubber", finish], (m) => {
    band(m, "rubber", at, -1, -0.548, 0.548, 0, 1, 10);
    band(m, finish, at, -1, -0.541, 0.541, 0.038, 0.964, 14);
    if (!m.level)
      for (let i = 1; i < 6; i++) {
        const l = i * 0.159;
        band(m, finish, at, -1, -0.532, 0.532, l, l + 0.025, 15.5);
      }
  });
  const cap: Panel = (u, t, mm) => d.end(-1, u, t, mm / 1000);
  if (p.bodyStyle === "sedan") {
    const lock = (mm: number) => cap(0, 0.84, mm);
    car.add(
      "boot.lock",
      "DoorHandle",
      lock(7),
      ["plastic", "chrome", "rubber"],
      (m) => {
        const k = curveSamples(m, [6, 8, 12, 18], [6, 6, 8, 10], 6);
        m.rod("plastic", lock(0), lock(11), 0.021, k);
        m.rod("chrome", lock(10), lock(13), 0.014, k);
        if (!m.level) m.box("rubber", lock(14), [0.003, 0.012, 0.002]);
      },
      1,
    );
  }
  for (const s of [-1, 1]) {
    const label = car.isLeft(s) ? "left" : "right";
    if (p.bootBadges)
      car.add(
        "boot." + label + "Badge",
        "Emblem",
        cap(s * 0.46, 0.861, 8),
        ["plastic", "chrome"],
        (m) => {
          // Bright raised plaques with individual relief blocks, not a
          // texture containing somebody else's registration or logo.
          band(m, "plastic", cap, -1, s * 0.323, s * 0.627, 0.839, 0.878, 7);
          const count = s > 0 ? 8 : 6;
          for (let i = 0; i < count; i++) {
            const a = 0.332 + (i * 0.282) / count;
            band(m, "chrome", cap, -1, s * a, s * (a + 0.222 / count), 0.845, 0.872, 9);
          }
        },
        1,
      );
    const id = "rear." + label;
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
      ["red", "rubber", "reflector", "white"],
      (m) => {
        band(m, "rubber", at, -1, s * 0.548, s * 0.742, 0, 1, 11);
        band(m, "red", at, -1, s * 0.555, s * 0.734, 0.047, 0.948, 14);
        // The white wedge tapers inwards at the top and follows
        // the moving segment. Its large end sits at the lower edge.
        const lens: Panel = (u, v, mm) =>
          at(s * (0.615 + 0.042 * v + (0.103 - 0.041 * v) * u), v, mm);
        band(m, "rubber", lens, -1, -0.06, 1.06, 0.11, 0.93, 16);
        band(m, "white", lens, -1, 0, 1, 0.15, 0.89, 18.2);
        if (!m.level)
          for (let j = 1; j < 5; j++)
            band(m, "reflector", lens, -1, 0.07, 0.96, 0.15 + j * 0.141, 0.179 + j * 0.141, 19);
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
