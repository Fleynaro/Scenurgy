import {
  curveSamples,
  numberPlate,
  type Car,
  type Paint,
  type V,
} from "@scenurgy/vehicles-pack/automobiles/coachbuilder";
import type { SamaraParameters } from "./parameters";

/** @param car - Samara shell. @param p - Choice of textured or painted skin.
 * @param end - +Z nose or -Z tail.
 * @returns Nothing. Instead of a stick-on bar the moulding wraps all the way
 * to each wheel arch. Chamfer the upper and lower returns around the same
 * continuous cross-section. The central front plate has its own recess. */
function bumper(car: Car, p: SamaraParameters, end: number) {
  const root = end > 0 ? "front" : "rear",
    floor = car.d.floor;
  const cover: Paint =
    p.bumper === "painted" ? "body" : p.bumper === "graphite" ? "plastic" : "black";
  const height = end > 0 ? 0.293 : 0.318;
  const tip = Math.abs(end > 0 ? car.d.front : car.d.rear) + car.d.r + car.d.gap + 0.025;
  car.add(
    root,
    "Bumper",
    [0, floor + 0.144, end * 1.949],
    [...new Set<Paint>([cover, "rubber", "void", "plastic"])],
    (m) => {
      const f = end === 1;
      const stations: readonly (readonly [number, number])[] = [
        [0, f ? 1.944 : 2.003],
        [0.263, f ? 1.944 : 2.003],
        [0.289, 2.003],
        [0.644, 1.999],
        [0.742, 1.986],
        [0.79, 1.965],
        [0.816, 1.923],
        [0.827, 1.858],
        [0.827, tip],
      ];
      const slices: readonly (readonly [number, number])[] = [
        [-0.012, 0.046],
        [0.042, 0.012],
        [0.082, 0],
        [height - 0.057, 0],
        [height - 0.022, 0.004],
        [height, 0.026],
        [height - 0.004, 0.132],
      ];
      for (const s of [-1, 1])
        for (let i = 1; i < stations.length; i++) {
          const a = stations[i - 1],
            b = stations[i];
          if (!a || !b) continue;
          const point = (
            [x, z]: readonly [number, number],
            [y, r]: readonly [number, number],
          ): V => [
            s * (x - r * Math.max(0, (x - 0.6) / 0.227)),
            floor + y,
            end * (z - r * Math.min(1, Math.max(0, (z - 1.712) / 0.23))),
          ];
          const normal: V = [s * Math.abs(a[1] - b[1]), 0, end * (b[0] - a[0])];
          for (let j = 1; j < slices.length; j++) {
            const l = slices[j - 1],
              h = slices[j];
            if (!l || !h) continue;
            m.face(
              j === 4 ? "rubber" : cover,
              j === 6 ? [0, 1, 0] : normal,
              point(a, l),
              point(b, l),
              point(b, h),
              point(a, h),
            );
          }
          m.face(
            cover,
            [0, -1, 0],
            point(a, [-0.012, 0.046]),
            point(b, [-0.012, 0.046]),
            point(b, [-0.012, 0.166]),
            point(a, [-0.012, 0.166]),
          );
        }
      if (f) {
        m.box("void", [0, floor + 0.047, 1.994], [0.516, 0.053, 0.012]);
        if (m.level < 2)
          for (let i = -4; i <= 4; i++)
            m.box("plastic", [0.049 * i, floor + 0.05, 2], [0.007, 0.05, 0.006]);
      }
    },
  );
  if (p.plate) numberPlate(car, end, root);
}

/** @param car - Same local axes as the road rig. @param p - Grille and optics.
 * @returns Nothing. Keep each headlight and indicator a separate address for
 * the lamp circuit and impact-state resolver, including at the far tier. */
export function frontAndRear(car: Car, p: SamaraParameters) {
  const floor = car.d.floor,
    y = floor + 0.375;
  bumper(car, p, 1);
  bumper(car, p, -1);
  const rake = -0.207;
  const surround: Paint = p.nose === "colour" ? "body" : p.nose === "short" ? "black" : "plastic";
  car.add(
    "front.grille",
    "RadiatorGrille",
    [0, y, 1.934],
    [...new Set<Paint>(["plastic", "black", "void", "body", surround])],
    (m) => {
      m.box(surround, [0, y - 0.009, 1.906], [0.733, 0.147, 0.054], rake);
      m.box("void", [0, y - 0.011, 1.937], [0.675, 0.115, 0.011], rake);
      const count = m.level === 2 ? 2 : p.ribs;
      for (let i = 0; i < count; i++) {
        const dy = -0.011 + 0.105 * ((i + 0.5) / count - 0.5);
        m.box(
          p.nose === "colour" ? "body" : "plastic",
          [0, y + dy, 1.946 + rake * dy],
          [0.697, 0.05 / count, 0.011],
          rake,
        );
      }
      if (p.nose === "short") m.box("body", [0, y + 0.07, 1.919], [0.687, 0.029, 0.044], rake);
      for (const s of [-1, 1])
        m.box("black", [0.344 * s, y - 0.016, 1.941], [0.014, 0.138, 0.017], rake);
    },
  );
  if (p.grilleBadge)
    car.add(
      "front.grille.badge",
      "Emblem",
      [0, y, 1.954],
      ["trim", "black"],
      (m) => {
        m.box("trim", [0, y - 0.002, 1.954], [0.041, 0.063, 0.012], rake);
        m.box("black", [0, y - 0.001, 1.961], [0.033, 0.055, 0.005], rake);
        if (!m.level) m.rod("trim", [-0.009, y - 0.02, 1.967], [0.009, y + 0.013, 1.961], 0.003, 5);
      },
      1,
    );
  for (const s of [-1, 1]) {
    const side = car.isLeft(s) ? "left" : "right",
      x = 0.519 * s;
    car.add(
      "front." + side,
      "Headlamp",
      [x, y, 1.938],
      ["black", "head", "reflector", "chrome"],
      (m) => {
        m.box("black", [x, y, 1.902], [0.341, 0.174, 0.07], rake);
        m.box("reflector", [x, y, 1.939], [0.324, 0.161, 0.009], rake);
        m.box("head", [x, y, 1.945], [0.312, 0.145, 0.012], rake);
        if (m.level) return;
        const n = curveSamples(m, [5, 10, 18, 27], [3, 3, 3, 3], 3);
        for (let i = 1; i <= n; i++)
          m.box(
            "reflector",
            [x + 0.296 * (i / (n + 1) - 0.5), y, 1.952],
            [0.0044, 0.139, 0.002],
            rake,
          );
        // Four clear reflector bands separate the halogen flutes. They
        // remain passive metal while the actual headlamp responds to Drive.
        for (const k of [-0.041, -0.013, 0.013, 0.041])
          m.box("reflector", [x, y + k, 1.954 + k * rake], [0.307, 0.009, 0.002], rake);
        for (const k of [-1, 1])
          m.box(
            "chrome",
            [x, y + k * 0.069, 1.953 + k * 0.069 * rake],
            [0.303, 0.003, 0.003],
            rake,
          );
      },
    );
    car.add(
      "front." + side + ".indicator",
      "Indicator",
      [0.731 * s, y, 1.922],
      ["amber", "black"],
      (m) => {
        m.box("black", [s * 0.729, y, 1.892], [0.085, 0.17, 0.085], rake);
        m.box("amber", [s * 0.731, y, 1.937], [0.071, 0.148, 0.017], rake);
        if (m.level < 2) m.box("amber", [s * 0.773, y, 1.898], [0.011, 0.136, 0.079], rake);
      },
    );
    if (p.fogLights)
      car.add(
        "front." + side + "Fog",
        "FogLamp",
        [s * 0.473, floor + 0.111, 2.001],
        ["black", "fog"],
        (m) => {
          m.box("black", [s * 0.473, floor + 0.111, 1.997], [0.162, 0.088, 0.024]);
          m.box("fog", [s * 0.473, floor + 0.111, 2.011], [0.143, 0.073, 0.008]);
        },
      );
    const ry = floor + 0.416,
      z = -1.919;
    car.add("rear." + side, "TailLamp", [x, ry, z], ["rubber", "red", "trim"], (m) => {
      m.box("rubber", [s * 0.52, ry, z + 0.044], [0.516, 0.188, 0.096]);
      m.box("red", [s * 0.519, ry, z - 0.009], [0.494, 0.17, 0.016]);
      m.box("red", [s * 0.769, ry, z + 0.043], [0.032, 0.172, 0.104]);
      if (!m.level) {
        for (const u of [0.412, 0.536, 0.674])
          m.box("rubber", [s * u, ry, z - 0.021], [0.005, 0.169, 0.007]);
        m.box("trim", [x, ry + 0.005, z - 0.023], [0.482, 0.005, 0.005]);
        for (let i = -3; i <= 3; i++)
          m.box("red", [s * 0.345, ry + i * 0.02, z - 0.017], [0.128, 0.003, 0.004]);
      }
    });
    car.add(
      "rear." + side + ".indicator",
      "Indicator",
      [s * 0.725, ry, z - 0.022],
      ["amber"],
      (m) => {
        m.box("amber", [s * 0.725, ry, z - 0.022], [0.093, 0.163, 0.009]);
        m.box("amber", [s * 0.787, ry, z + 0.036], [0.011, 0.164, 0.113]);
      },
    );
    car.add(
      "rear." + side + ".reverse",
      "ReverseLamp",
      [s * 0.474, ry - 0.039, z - 0.022],
      ["reflector"],
      (m) => {
        m.box("reflector", [s * 0.474, ry - 0.039, z - 0.022], [0.106, 0.074, 0.01]);
      },
    );
    if (car.isLeft(s) || p.exhaust === "dual")
      car.add(
        "rear." + side + "Outlet",
        "Tailpipe",
        [s * 0.488, floor - 0.05, -1.953],
        ["chrome", "void"],
        (m) => {
          for (const a of p.exhaust === "twin" ? [-0.036, 0.036] : [0]) {
            const x = s * 0.488 + a,
              n = curveSamples(m, [8, 12, 16, 24], [5, 6, 8, 10], 5);
            m.rod("chrome", [x, floor - 0.05, -1.738], [x, floor - 0.05, -1.993], 0.031, n);
            m.rod("void", [x, floor - 0.05, -1.992], [x, floor - 0.05, -1.995], 0.026, n);
          }
        },
        1,
      );
  }
  if (p.splitter)
    car.add("front.splitter", "Splitter", [0, floor - 0.026, 1.922], ["rubber", "accent"], (m) => {
      m.box("rubber", [0, floor - 0.017, 1.92], [1.491, 0.039, 0.111]);
      m.box("accent", [0, floor - 0.04, 1.928], [1.514, 0.015, 0.144]);
    });
}
