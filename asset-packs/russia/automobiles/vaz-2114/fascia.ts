import {
  curveSamples,
  deck,
  loft,
  numberPlate,
  type Car,
  type Paint,
  type Pen,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { SamaraIIParameters } from "./parameters";

/** @param car - Shell survey. @param p - Coating and bumper selection.
 * @param end - +Z front or -Z rear. @param extent - Bumper extremum from centre.
 * @returns Nothing. A common mould tool has a deep, sloped plate recess fore
 * and aft on a notchback. The hatch carries its plate above the bumper, so its
 * mould has a continuous crown. A collision can release the whole return. */
function shell(car: Car, p: SamaraIIParameters, end: number, extent: number) {
  const { d } = car,
    front = end > 0,
    sedan = p.bodyStyle === "sedan",
    recess = front || sedan;
  const name = front ? "front" : "rear",
    width = d.half + 0.006,
    height = front ? 0.306 : 0.32;
  const paint: Paint = p.bumper === "accent" ? "accent" : p.bumper === "black" ? "black" : "body";
  const hip: Paint = p.bumper === "two-tone" ? "plastic" : paint;
  const edge = Math.abs(front ? d.front : d.rear) + d.r + d.gap + 0.031;
  const stations: readonly [number, number][] = [
    [0, extent],
    [0.256, extent],
    [0.302, extent],
    [0.534, extent - 0.002],
    [width - 0.161, extent - 0.012],
    [width - 0.096, extent - 0.029],
    [width - 0.045, extent - 0.061],
    [width - 0.012, extent - 0.111],
    [width, extent - 0.183],
    [width, edge],
  ];
  const profile: readonly [number, number][] = [
    [-0.009, 0.101],
    [-0.011, 0.028],
    [0.005, 0.019],
    [0.032, 0.018],
    [0.041, 0.031],
    [0.142, 0.021],
    [0.166, 0.012],
    [0.189, 0.001],
    [0.259, 0],
    [0.268, 0.003],
    [0.279, 0.01],
    [height - 0.006, 0.012],
    [height, 0.025],
    [height - 0.002, 0.122],
  ];
  car.add(
    name,
    "Bumper",
    [0, d.floor + 0.171, end * (extent - 0.04)],
    [...new Set<Paint>([paint, hip, "rubber", "black"])],
    (m) => {
      const low = m.level === 2;
      const station = (i: number) => {
        const value = stations[i];
        if (!value) throw RangeError("Invalid mould station");
        return value;
      };
      const row = (i: number) => {
        const value = profile[i];
        if (!value) throw RangeError("Invalid mould section");
        return value;
      };
      const at = (s: number, i: number, j: number): V => {
        const [x, z] = station(i),
          [y, t] = row(j);
        const across = Math.min(1, Math.max(0, (x - width + 0.18) / 0.18)),
          wrap = Math.min(1, Math.max(0, (z - extent + 0.185) / 0.134));
        const notch =
          recess && x <= 0.256 && (front ? j >= 6 && j <= 11 : j >= 3 && j <= 8) ? 0.038 : 0;
        return [s * (x - t * across), d.floor + y, end * (z - (t + notch) * wrap)];
      };
      for (const s of [-1, 1]) {
        let a = 0;
        for (let b = 1; b < stations.length; b++) {
          if (low && (b === 3 || b === 5 || b === 7)) continue;
          let i = 0;
          for (let j = 1; j < profile.length; j++) {
            if (low && [2, 4, 5, 7, 10, 11].includes(j)) continue;
            const coat = j <= 9 && j >= 7 ? hip : paint;
            const n: V =
              j === 1
                ? [0, -1, 0]
                : j === 13
                  ? [0, 1, 0]
                  : [s * (station(a)[1] - station(b)[1]), 0, end * (station(b)[0] - station(a)[0])];
            // A plate pocket steps back 38 mm. Its two facets have
            // different normals where it meets the crown and return folds.
            const p0 = at(s, a, i),
              p1 = at(s, b, i),
              p2 = at(s, b, j),
              p3 = at(s, a, j);
            m.face(coat, n, p0, p1, p2);
            m.face(coat, n, p0, p2, p3);
            i = j;
          }
          a = b;
        }
        const k = stations.length - 1;
        for (let i = 1; i < profile.length; i++) {
          const close = (index: number): V => [
            s * (width - 0.135),
            d.floor + row(index)[0],
            end * edge,
          ];
          m.face("black", [0, 0, -end], at(s, k, i - 1), at(s, k, i), close(i), close(i - 1));
        }
      }
    },
  );
  if (p.plate) numberPlate(car, end, name);
}

/** @param car - Shell and panel surface. @param p - Lens material and chrome.
 * @param s - Left/right side. @param key - Existing light circuit address.
 * @returns Nothing. The inner end of the headlight tapers into the radiator
 * opening; the amber tip continues round the wing rather than facing forward. */
function lamp(car: Car, p: SamaraIIParameters, s: number, key: string) {
  const { d } = car,
    base = d.floor + 0.335;
  const X = d.half;
  const point = (u: number, v: number, t: number): V => {
    const arch = Math.sin(Math.PI * u),
      taper = (1 - u) ** 5;
    const x = 0.289 + (X - 0.294) * u + 0.027 * taper * v - 0.007 * v * u;
    const z =
      d.nose + 0.034 - 0.028 * u - 0.098 * u ** 5 - 0.058 * v - 0.043 * v * v + 0.018 * arch;
    return [s * x, base + 0.007 * u + (0.103 + 0.021 * arch - 0.038 * taper) * v, z + t];
  };
  const wrap = (m: Pen, a: number, b: number, coat: Paint) => {
    const n = curveSamples(m, [5, 9, 13, 20], [4, 5, 7, 9], 3),
      rows = m.level ? 2 : 4;
    for (let i = 0; i < n; i++) {
      const u = a + ((b - a) * i) / n,
        w = a + ((b - a) * (i + 1)) / n;
      const normal: V = [s * u ** 3, 0, 1];
      for (let j = 0; j < rows; j++) {
        const v = j / rows,
          t = (j + 1) / rows;
        const at = (x: number, y: number): V => {
          // The wing turns sideways before the brow: bring the skin proud of
          // each measured cross-section but keep its top inside the hood seam.
          const [a, h, b] = point(x, y, 0);
          const z = d.end(
            1,
            Math.abs(a) / X,
            Math.min(0.998, (h - d.floor) / (d.shoulder(d.nose) - d.floor)),
          )[2];
          return [a, h, Math.max(b, z + 0.008) + 0.012 * Math.sin(Math.PI * y)];
        };
        m.face(coat, normal, at(u, v), at(w, v), at(w, t), at(u, t));
        for (const edge of [u, w])
          if ((i === 0 && edge === u) || (i === n - 1 && edge === w)) {
            const inset = (h: number): V => {
              const [x, y, z] = at(edge, h);
              return edge === 1
                ? [s * (X - 0.002 - 0.014 * h), y, z - 0.114 + 0.047 * h]
                : [x, y, z - 0.082];
            };
            m.face(
              edge === 1 ? coat : "black",
              [s * (edge === u ? -1 : 1), 0, 0],
              at(edge, v),
              inset(v),
              inset(t),
              at(edge, t),
            );
          }
        if (!j || j === rows - 1) {
          const h = !j ? v : t,
            sign = !j ? -1 : 1;
          const top = (x: number): V => {
            const [a, b, c] = at(x, h);
            return [a, b, c - 0.052];
          };
          m.face("black", [0, sign, 0], at(u, h), at(w, h), top(w), top(u));
          if (!m.level) m.rod("black", at(u, h), at(w, h), 0.003, 5);
        }
        // Split the optics into silver bowls and a prismatic outer band.
        // The existing head surface still owns the electrical circuit.
        if (!m.level && coat === "head" && p.lensFluting) {
          const centre = (u + w) / 2;
          for (const [c, r] of [
            [0.214, 0.122],
            [0.551, 0.124],
          ] as const) {
            if (Math.abs(centre - c) > r) continue;
            const hi = 0.52 + 0.364 * Math.sqrt(1 - ((centre - c) / r) ** 2);
            const lo = 1.04 - hi;
            const prism = (x: number, y: number): V => {
              const [a, b, d] = at(x, y);
              return [a, b, d + 0.0018];
            };
            const bottom = Math.max(v, lo),
              top = Math.min(t, hi);
            if (top > bottom + 0.003) {
              const k = centre < c ? "chrome" : "reflector";
              m.face(k, normal, prism(u, bottom), prism(w, bottom), prism(w, top), prism(u, top));
            }
          }
        }
        if (!m.level && i && p.lensFluting && m.geometryQuality !== "eco") {
          const ridged = (h: number): V => {
            const [a, b, c] = at(u, h);
            return [a, b, c + 0.001];
          };
          m.rod(coat === "head" ? "reflector" : coat, ridged(v), ridged(t), 0.00094, 4, false);
        }
      }
    }
  };
  car.add(key, "Headlamp", point(0.35, 0.5, 0), ["black", "head", "reflector", "chrome"], (m) => {
    wrap(m, 0, 0.764, "head");
  });
  car.add(
    key + ".indicator",
    "Indicator",
    point(0.885, 0.5, 0),
    ["black", "amber", "reflector"],
    (m) => {
      wrap(m, 0.768, 1, "amber");
    },
  );
}

/** @param car - Serviceable assembly. @param p - Fascia options.
 * @param depth - Moulding proud of the stamped apron in metres. @returns Nothing. */
export function fascia(car: Car, p: SamaraIIParameters, depth: number) {
  const { d } = car,
    end = d.nose + depth,
    floor = d.floor;
  for (const s of [1, -1]) shell(car, p, s, end);
  const row = floor + 0.381;
  car.add(
    "front.grille",
    "RadiatorGrille",
    [0, row, d.nose + 0.016],
    ["void", "chrome", "plastic"],
    (m) => {
      const at = (s: number, h: number, dz: number): V => [
        s * (0.294 + h * 0.026),
        row + (h - 0.5) * 0.065,
        d.nose + 0.024 + dz - 0.031 * h,
      ];
      m.face("void", [0, 0, 1], at(-1, 0, 0), at(1, 0, 0), at(1, 1, 0), at(-1, 1, 0));
      if (m.level === 2) return;
      for (let i = 0; i < p.grilleRows; i++) {
        const h = (i + 0.5) / p.grilleRows;
        m.rod(
          p.grille === "bright" ? "chrome" : "plastic",
          at(-1, h, 0.004),
          at(1, h, 0.004),
          0.0035,
          6,
        );
      }
      if (p.grille === "mesh" && !m.level)
        for (let i = -17; i <= 17; i++)
          m.rod("plastic", at(i / 18, 0, 0.005), at(i / 18, 1, 0.005), 0.002, 4);
    },
  );
  if (p.badge) {
    const [x, y, z] = deck(car, 1, 0, 0.884);
    car.add(
      "bonnet.badge",
      "Emblem",
      [x, y, z],
      ["chrome", "black"],
      (m) => {
        loft(
          m,
          curveSamples(m, [12, 16, 24, 32], [8, 8, 12, 12], 8),
          true,
          0.88,
          (u, v, t) => [x + 0.045 * u, y - 0.012 * v + t, z + 0.025 * v],
          [-0.004, 1, "chrome"],
          [
            [0.006, 1, "chrome"],
            [0.008, 0.87, "chrome"],
            [0.009, 0.85, "black"],
            [0.009, 0, "black"],
          ],
        );
        if (!m.level)
          m.rod("chrome", [0, y + 0.002, z + 0.015], [0.014, y + 0.016, z - 0.012], 0.0025, 5);
      },
      1,
    );
  }
  for (const s of [-1, 1]) {
    const side = car.isLeft(s) ? "left" : "right";
    lamp(car, p, s, "front." + side);
    const y = floor + 0.097;
    car.add(
      "front." + side + "Intake",
      "AirIntake",
      [s * 0.193, y, end - 0.021],
      ["void", "plastic", "body"],
      (m) => {
        m.box("void", [s * 0.186, y, end - 0.019], [0.334, 0.09, 0.021]);
        if (m.level !== 2) {
          for (const k of [-1, 1])
            m.box("plastic", [s * 0.186, y + 0.021 * k, end - 0.005], [0.326, 0.007, 0.011]);
          m.box("body", [s * 0.361, y, end - 0.012], [0.013, 0.097, 0.02]);
        }
      },
    );
    if (p.fogLights)
      car.add(
        "front." + side + "Fog",
        "FogLamp",
        [s * 0.503, y, end - 0.022],
        ["black", "fog"],
        (m) => {
          m.box("black", [s * 0.503, y, end - 0.018], [0.174, 0.095, 0.024]);
          m.box("fog", [s * 0.503, y, end - 0.005], [0.146, 0.072, 0.008]);
        },
      );
    if (car.isLeft(s) || p.exhaust === "dual")
      car.add(
        "rear." + side + "Pipe",
        "Tailpipe",
        [s * 0.508, floor - 0.043, -end + 0.096],
        ["chrome", "void"],
        (m) => {
          for (const dx of p.exhaust === "twin" ? [-0.035, 0.035] : [0]) {
            const n = curveSamples(m, [8, 12, 18, 24], [6, 8, 10, 12], 5),
              at = (t: number): V => [s * 0.508 + dx, floor - 0.043, -end + t];
            m.rod("chrome", at(0.315), at(0.021), 0.03, n);
            m.rod("void", at(0.022), at(0.019), 0.025, n);
          }
        },
        1,
      );
  }
  if (p.splitter)
    car.add(
      "front.splitter",
      "Splitter",
      [0, floor - 0.017, end - 0.078],
      ["black", "accent"],
      (m) => {
        m.box("black", [0, floor - 0.019, end - 0.088], [1.469, 0.035, 0.172]);
        m.box("accent", [0, floor - 0.036, end - 0.023], [1.496, 0.008, 0.044]);
      },
    );
}
