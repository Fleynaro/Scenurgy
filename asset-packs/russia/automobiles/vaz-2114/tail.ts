import {
  curveSamples,
  deck,
  glasshouse,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import { luggage } from "../vaz-2108/hatch";
import type { SamaraIIParameters } from "./parameters";

// The centre reflector lies on a dropped lid. Its top is slightly wider
// than its bottom. The shoulder above the red strip widens more rapidly.
const seam = (v: number) =>
  v <= 0.73 ? 0.514 + 0.202 * (v - 0.449) : 0.570762 + 1.09 * (v - 0.73);
const lip = seam(1);

/** @param car - Survey shared by the shell and the live closure system.
 * @param p - Storage and glass options.
 * @returns Nothing. Unlike a high-sill hatch, lift only the stamped rear
 * centre and horizontal lid. The quarter pods and rear window stay fixed.
 * The trough has no second invisible sheet blocking its loading opening. */
export function saloonBoot(car: Car, p: SamaraIIParameters) {
  const { d } = car,
    glass = glasshouse(car),
    sill = d.survey?.liftgate?.sill;
  if (!sill) throw Error("A drop lid needs a surveyed latch");
  const cap = (u: number, v: number, inset = 0) => d.end(-1, u, v, -inset);
  const top = (u: number, t: number, dy = 0) => deck(car, -1, u, t, dy);
  const rows = [sill, 0.48, 0.73, 0.85, 1],
    cols = [0.046, 0.35, 0.65, 0.84, 1];
  const each = (m: Pen, fn: (a: number, b: number) => void) => {
    const n = m.level === 2 ? 4 : m.level ? 8 : 14;
    for (let k = 0; k < n; k++) fn((2 * k) / n - 1, (2 * (k + 1)) / n - 1);
  };
  const wall = (m: Pen, a: number, b: number, lo: number, hi: number, clad: Paint, inner = 0) => {
    const point = (u: number, v: number) => cap(u * seam(v), v, inner);
    m.face(clad, [0, 0, inner ? 1 : -1], point(a, lo), point(b, lo), point(b, hi), point(a, hi));
  };
  car.add("tailPanel", "RearApron", cap(0, 0.301), ["body", "plastic"], (m) => {
    each(m, (a, b) => {
      for (const [v, h] of [
        [0, 0.22],
        [0.22, sill],
      ] as const)
        m.face("body", [0, 0, -1], cap(a, v), cap(b, v), cap(b, h), cap(a, h));
      m.face("body", [0, 1, 0], cap(a, sill), cap(b, sill), cap(b, sill, 0.12), cap(a, sill, 0.12));
      m.face(
        "plastic",
        [0, 0, 1],
        cap(a, sill, 0.12),
        cap(b, sill, 0.12),
        cap(b, 0.296, 0.134),
        cap(a, 0.296, 0.134),
      );
    });
    for (const s of [-1, 1]) {
      let v = sill;
      for (const h of rows.slice(1)) {
        for (const [a, b] of [
          [0, 0.35],
          [0.35, 0.7],
          [0.7, 1],
        ] as const) {
          const point = (u: number, y: number) => cap(s * (seam(y) + (1 - seam(y)) * u), y);
          m.face("body", [0, 0, -1], point(a, v), point(b, v), point(b, h), point(a, h));
        }
        m.face(
          "plastic",
          [-s, 0, 0],
          cap(s * seam(v), v),
          cap(s * seam(h), h),
          cap(s * seam(h), h, 0.123),
          cap(s * seam(v), v, 0.123),
        );
        v = h;
      }
    }
  });
  car.add("bootSurround", "BootSurround", top(0, 0.02), ["body", "rubber", "plastic"], (m) => {
    each(m, (a, b) => {
      m.face("body", [0, 1, 0], top(a, 0), top(b, 0), top(b, 0.046), top(a, 0.046));
    });
    for (const s of [-1, 1]) {
      let v = sill;
      for (const h of rows.slice(1)) {
        if (m.level < 2) m.rod("rubber", cap(s * seam(v), v), cap(s * seam(h), h), 0.0045, 6);
        v = h;
      }
      let a = 0.046;
      for (const b of cols.slice(1)) {
        const x = s * lip;
        m.face("body", [0, 1, 0], top(x, a), top(s, a), top(s, b), top(x, b));
        m.face("plastic", [-s, 0, 0], top(x, a), top(x, b), top(x, b, -0.126), top(x, a, -0.126));
        if (m.level < 2) m.rod("rubber", top(x, a), top(x, b), 0.005, 6);
        a = b;
      }
    }
  });
  car.add("boot", "BootLid", top(0, 0.52), ["body", "plastic", "rubber"], (m) => {
    each(m, (a, b) => {
      let v = sill;
      for (const h of rows.slice(1)) {
        wall(m, a, b, v, h, "body");
        wall(m, a, b, v, h, "plastic", 0.02);
        v = h;
      }
      const u = a * seam(sill),
        w = b * seam(sill);
      m.face(
        "body",
        [0, -1, 0],
        cap(u, sill),
        cap(w, sill),
        cap(w, sill, 0.02),
        cap(u, sill, 0.02),
      );
      const x = a * lip,
        y = b * lip;
      let t = 0.046;
      for (const k of cols.slice(1)) {
        m.face("body", [0, 1, 0], top(x, t), top(y, t), top(y, k), top(x, k));
        m.face(
          "plastic",
          [0, -1, 0],
          top(x, t, -0.018),
          top(y, t, -0.018),
          top(y, k, -0.018),
          top(x, k, -0.018),
        );
        t = k;
      }
      m.face(
        "plastic",
        [0, -1, 0],
        top(x, 1, -0.018),
        top(y, 1, -0.018),
        cap(y, 1, 0.02),
        cap(x, 1, 0.02),
      );
      m.face(
        "rubber",
        [0, 0, 1],
        top(x, 0.046),
        top(y, 0.046),
        top(y, 0.046, -0.018),
        top(x, 0.046, -0.018),
      );
    });
    for (const s of [-1, 1]) {
      let v = sill;
      for (const h of rows.slice(1)) {
        const u = s * seam(v),
          w = s * seam(h);
        m.face("body", [s, 0, 0], cap(u, v), cap(w, h), cap(w, h, 0.02), cap(u, v, 0.02));
        v = h;
      }
      let a = 0.046;
      for (const b of cols.slice(1)) {
        const x = s * lip;
        m.face("body", [s, 0, 0], top(x, a), top(x, b), top(x, b, -0.018), top(x, a, -0.018));
        a = b;
      }
    }
  });
  const lock = cap(0, 0.829);
  car.add(
    "boot.pull",
    "DoorHandle",
    lock,
    ["black", "chrome"],
    (m) => {
      m.rod("black", lock, cap(0, 0.829, -0.019), 0.023, 14);
      m.rod("chrome", cap(0, 0.829, -0.018), cap(0, 0.829, -0.021), 0.012, 12);
      m.box("black", cap(0, 0.829, -0.022), [0.013, 0.003, 0.002]);
    },
    1,
  );
  if (p.defroster)
    car.add(
      "cabin.backlight.heater",
      "RearDefroster",
      glass(0, 0, 0.4),
      ["gunmetal"],
      (m) => {
        for (let row = 0; row < 9; row++) {
          const pt = (i: number): V => {
            const [x, y, z] = glass(0.2 * i, 0, 0.113 + row * 0.089);
            return [x, y + 0.0013, z - 0.0009];
          };
          for (let i = -4; i < 4; i++) m.rod("gunmetal", pt(i), pt(i + 1), 0.0007, 4);
        }
      },
      0,
    );
  luggage(car, { ...p, parcelShelf: "none" }, p.bootLining === "carpet" ? "seat" : "body");
  // Keep the parcel tray beneath the fixed glass, not over the loading bay.
  if (p.parcelShelf !== "none") {
    const y = d.belt - 0.032,
      z = (d.rearBase + d.roofRear) / 2;
    car.add("cargoWell.shelf", "ParcelShelf", [0, y, z], ["dash", "black"], (m) => {
      m.box("dash", [0, y, z], [1.278, 0.024, d.roofRear - d.rearBase]);
      m.box("black", [0, y, d.rearBase + 0.008], [1.286, 0.029, 0.017]);
    });
    if (p.parcelShelf === "speakers")
      for (const s of [-1, 1]) {
        const pt = (h: number): V => [s * 0.398, y + h, z];
        car.add(
          "cargoWell.shelf." + (car.isLeft(s) ? "left" : "right"),
          "ParcelSpeaker",
          pt(0.017),
          ["black", "plastic"],
          (m) => {
            const n = curveSamples(m, [10, 14, 24, 32], [8, 10, 12, 14], 7);
            m.rod("black", pt(0.012), pt(0.025), 0.106, n);
            m.rod("plastic", pt(0.025), pt(0.029), 0.094, n);
            if (!m.level)
              for (let i = -4; i <= 4; i++)
                m.box(
                  "black",
                  [s * 0.398, y + 0.03, z + 0.018 * i],
                  [2 * Math.sqrt(0.092 ** 2 - (0.018 * i) ** 2), 0.003, 0.005],
                );
          },
          1,
        );
      }
  }
}

/** @param car - Lighting circuit and survey. @param p - Optical and spoiler options.
 * @returns Nothing. Amber wraparound pods stay on the wing. The sedan
 * reversing prisms are in two tapered windows in the moving reflector,
 * never on the bumper like the plate, or on the fixed corners. */
export function tailFurniture(car: Car, p: SamaraIIParameters) {
  const { d } = car,
    sedan = p.bodyStyle === "sedan";
  const row = (v: number) => (sedan ? 0.482 + 0.244 * v : 0.456 + 0.238 * v);
  const border = (v: number) => (sedan ? seam(row(v)) : 0.407);
  const corner = (v: number) => 0.995 - 0.016 * v * v;
  const body = (s: number, u: number, v: number, t: number) => d.end(-1, s * u, row(v), t);
  const band = (
    m: Pen,
    s: number,
    f: Paint,
    lo: number,
    hi: number,
    left: (v: number) => number,
    right: (v: number) => number,
    t: number,
    thick = false,
  ) => {
    const n = m.level === 2 ? 2 : m.level ? 4 : 7;
    const at = (i: number, v: number, k = t): V =>
      body(s, left(v) + ((right(v) - left(v)) * i) / n, v, k);
    for (let i = 0; i < n; i++) {
      const a = at(i, lo),
        b = at(i + 1, lo),
        c = at(i + 1, hi),
        e = at(i, hi);
      m.face(f, [s * 0.24, 0, -1], a, b, c, e);
      if (!thick) continue;
      m.face("black", [0, 1, 0], e, c, at(i + 1, hi, -0.002), at(i, hi, -0.002));
      m.face("black", [0, -1, 0], a, b, at(i + 1, lo, -0.002), at(i, lo, -0.002));
    }
    if (thick)
      for (const i of [0, n])
        m.face(
          "black",
          [i ? s : -s, 0, 0],
          at(i, lo),
          at(i, hi),
          at(i, hi, -0.002),
          at(i, lo, -0.002),
        );
  };
  const garnish: Paint =
    p.centreGarnish === "body"
      ? "body"
      : p.centreGarnish === "dark"
        ? "plastic"
        : sedan
          ? "red"
          : "black";
  const owner = sedan ? "boot.lightBar" : "rear.lightBar";
  car.add(
    owner,
    "LightBar",
    body(1, 0, 0.5, 0.009),
    [...new Set<Paint>([garnish, "black", "rubber"])],
    (m) => {
      for (const s of [-1, 1]) {
        band(
          m,
          s,
          "black",
          0,
          1,
          () => 0,
          (v) => border(v) - 0.004,
          0.009,
          true,
        );
        band(
          m,
          s,
          garnish,
          0.04,
          0.95,
          () => 0,
          (v) => border(v) - 0.012,
          0.012,
        );
        if (sedan && !m.level)
          for (const v of [0.132, 0.861])
            band(
              m,
              s,
              "rubber",
              v,
              v + 0.012,
              () => 0,
              (h) => border(h) - 0.019,
              0.014,
            );
      }
    },
  );
  for (const s of [-1, 1]) {
    const key = car.isLeft(s) ? "left" : "right",
      lamp = "rear." + key,
      amber = (v: number) => (sedan ? 0.851 + 0.015 * v : 0.822);
    // Return the lenses around the stamped corner. An observer at
    // right angles must still see the outboard red and amber flats.
    const wrap = (m: Pen, stock: Paint, lo: number, hi: number, depth: number) => {
      const point = (i: number, v: number): V => {
        const a = body(s, corner(v) - 0.013, v, depth);
        const end = body(s, 1, v, 0.006);
        if (i === 0) return a;
        if (i === 1) return [end[0] + s * depth, a[1], end[2] - 0.004];
        const distance = sedan ? 0.113 : 0.141;
        return [s * (d.flank(d.tail + distance, row(v)) + 0.007), a[1], d.tail + distance];
      };
      for (let i = 0; i < 2; i++)
        m.face(
          stock,
          [s, 0, i ? 0 : -1],
          point(i, lo),
          point(i + 1, lo),
          point(i + 1, hi),
          point(i, hi),
        );
    };
    car.add(lamp, "TailLamp", body(s, 0.759, 0.5, 0.02), ["black", "red", "reflector"], (m) => {
      band(m, s, "black", 0, 1, (v) => border(v) + 0.002, corner, 0.014, true);
      band(
        m,
        s,
        "red",
        0.044,
        0.947,
        (v) => border(v) + 0.011,
        (v) => corner(v) - 0.005,
        0.02,
      );
      wrap(m, "black", 0, 1, 0.006);
      wrap(m, "red", 0.04, 0.946, 0.014);
      if (!m.level && p.lensFluting) {
        for (let k = 1; k <= 11; k++) {
          const v = 0.076 * k;
          band(
            m,
            s,
            k === 6 ? "black" : "reflector",
            v,
            v + (k === 6 ? 0.021 : 0.004),
            (h) => border(h) + 0.017,
            (h) => amber(h) - 0.004,
            0.021,
          );
        }
      }
    });
    car.add(
      lamp + ".indicator",
      "Indicator",
      body(s, 0.905, 0.655, 0.021),
      ["amber", "reflector"],
      (m) => {
        band(m, s, "amber", sedan ? 0.433 : 0.496, 0.929, amber, (v) => corner(v) - 0.014, 0.023);
        wrap(m, "amber", sedan ? 0.433 : 0.238, 0.927, 0.023);
      },
    );
    const root = sedan ? "boot." + key : lamp + ".reverse";
    car.add(
      root,
      "ReverseLamp",
      body(s, sedan ? 0.36 : 0.508, 0.45, 0.021),
      ["black", "reflector", "white"],
      (m) => {
        const l = (v: number) => (sedan ? 0.215 + 0.142 * v : 0.425);
        const r = (v: number) => (sedan ? 0.409 + 0.148 * v : 0.586);
        band(m, s, "black", 0.166, 0.73, l, r, 0.023);
        band(
          m,
          s,
          "reflector",
          0.202,
          0.699,
          (v) => l(v) + 0.009,
          (v) => r(v) - 0.009,
          0.024,
        );
        if (!m.level && p.lensFluting)
          for (const h of [0.278, 0.353, 0.428, 0.503, 0.578])
            band(
              m,
              s,
              "white",
              h,
              h + 0.012,
              (v) => l(v) + 0.019,
              (v) => r(v) - 0.019,
              0.025,
            );
      },
    );
  }
  if (p.badge)
    for (const s of [-1, 1]) {
      const u = s * (sedan ? 0.517 : 0.644),
        v = sedan ? 0.847 : 0.819;
      car.add(
        "boot." + (car.isLeft(s) ? "make" : "model"),
        "Emblem",
        d.end(-1, u, v, 0.001),
        ["chrome", "black"],
        (m) => {
          // Raised, segmented chrome lettering. The inboard and outboard badges
          // differ in length and always travel with the tail sheet.
          const n = car.isLeft(s) ? 4 : 6;
          for (let i = 0; i < n; i++) {
            const x = u + 0.023 * (i - (n - 1) / 2);
            const a = d.end(-1, x, v, 0.005),
              b = d.end(-1, x, v + 0.023, 0.005);
            m.rod("chrome", a, b, 0.0026, 4);
            m.rod("chrome", a, d.end(-1, x - 0.014, v, 0.005), 0.0026, 4);
            if (i % 2) m.rod("chrome", b, d.end(-1, x - 0.014, v + 0.023, 0.005), 0.0026, 4);
          }
        },
        0,
      );
    }
  if (p.rearWing === "none") return;
  const rise =
    (p.rearWing === "club" ? 0.083 : p.rearWing === "blade" ? 0.005 : sedan ? 0.038 : 0.013) +
    p.spoilerHeight * 0.00067;
  const at = (u: number, v: number, h: number): V => {
    const [x, y, z] = deck(car, -1, u * (sedan ? 0.823 : 0.864), sedan ? 0.812 : 0.666);
    return [
      x,
      y + rise + 0.012 * v + 0.015 * (1 - u * u) + h,
      z - (0.147 - 0.057 * u * u) * (v - 0.45),
    ];
  };
  car.add("boot.spoiler", "RearSpoiler", at(0, 0.5, 0), ["body", "plastic", "black"], (m) => {
    const n = curveSamples(m, [8, 12, 18, 24], [4, 8, 10, 12], 4);
    for (let i = 0; i < n; i++) {
      const a = (2 * i) / n - 1,
        b = a + 2 / n;
      for (const [v, t] of [
        [0, 0.265],
        [0.265, 1],
      ] as const) {
        const thick = (u: number, k: number) => at(u, k, -0.019 - 0.012 * Math.sin(Math.PI * k));
        m.face("body", [0, 1, 0], at(a, v, 0), at(b, v, 0), at(b, t, 0), at(a, t, 0));
        m.face("body", [0, -1, 0], thick(a, v), thick(b, v), thick(b, t), thick(a, t));
      }
      for (const v of [0, 1])
        m.face(
          "body",
          [0, 0, v ? -1 : 1],
          at(a, v, 0),
          at(b, v, 0),
          at(b, v, -0.019),
          at(a, v, -0.019),
        );
    }
    for (const s of [-1, 1]) {
      m.face("body", [s, 0, 0], at(s, 0, 0), at(s, 1, 0), at(s, 1, -0.019), at(s, 0, -0.019));
      for (const [a, b] of [
        [0.638, 0.702],
        [0.828, 0.984],
      ] as const) {
        const floor = (u: number, k: number) => at(s * u, k, -rise - 0.026);
        m.face(
          "body",
          [s, 0, 0],
          at(s * b, 0, 0),
          at(s * b, 1, 0),
          floor(b, 0.824),
          floor(b, 0.103),
        );
        m.face(
          "body",
          [-s, 0, 0],
          at(s * a, 0, 0),
          at(s * a, 1, 0),
          floor(a, 0.824),
          floor(a, 0.103),
        );
        for (const k of [0, 1])
          m.face(
            "body",
            [0, 0, k ? -1 : 1],
            at(s * a, k, -0.004),
            at(s * b, k, -0.004),
            floor(b, k ? 0.824 : 0.103),
            floor(a, k ? 0.824 : 0.103),
          );
      }
    }
  });
  car.add("boot.spoiler.stop", "StopLamp", at(0, 1, -0.016), ["red", "black"], (m) => {
    for (let i = -4; i < 4; i++) {
      const a = i * 0.061,
        b = (i + 1) * 0.061;
      m.face(
        "black",
        [0, 0, -1],
        at(a, 1.006, -0.004),
        at(b, 1.006, -0.004),
        at(b, 1.006, -0.031),
        at(a, 1.006, -0.031),
      );
      m.face(
        "red",
        [0, 0, -1],
        at(a, 1.017, -0.007),
        at(b, 1.017, -0.007),
        at(b, 1.017, -0.026),
        at(a, 1.017, -0.026),
      );
    }
  });
}
