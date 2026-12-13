import { across, front, up, mul, radians, tau } from "../../shared/sheet-metal";
import type { Detail } from "../../shared/sheet-metal";
import { pipe, type Frame, type Put } from "./frame";
import type { Arc170Controls } from "./parameters";
import type { Finish, Role } from "./identity";

/** Turned nacelle shells. The entrance has real depth: a flared inward-facing
 * return runs to a recessed disc, leaving a wide negative ring around the hub.
 * @param p - Shape, livery and exposed detail. @param f - Reference frame.
 * @param put - Occurrence writer. @param d - Mirrored side. */
export function nacelle(p: Arc170Controls, f: Frame, put: Put, d: number) {
  const key = (d < 0 ? "port" : "starboard") + ".pod",
    r = p.radius,
    c = (z: number) => f.at(d * f.engine, 0, z),
    polar = (z: number, radius: number, t: number) =>
      f.at(d * f.engine + radius * r * Math.cos(t), radius * r * Math.sin(t), z);
  const sleeve = (
    name: string,
    role: Role,
    paint: Finish,
    a: number,
    b: number,
    x: number,
    y = x,
    through: Detail = 2,
    caps = true,
  ) => {
    put(
      name,
      role,
      name === key ? "keel" : key,
      c((a + b) / 2),
      paint,
      (m) => {
        m.tube(c(a), c(b), r * x, r * y, m.n(36, 20, 12), caps);
      },
      through,
    );
  };
  sleeve(key, "pod", "ivory", -0.209, 0.941, 0.95, 1, 2, false);
  sleeve(key + ".face", "band", p.markings ? "accent" : "ivory", 0.941, 1.64, 1, 0.986, 2, false);
  sleeve(key + ".lip", "ring", "shell", 1.64, 1.71, 0.986, 0.95, 2, false);
  put(key + ".mouth", "intake", key, c(1.71), "steel", (m) => {
    const n = m.n(36, 20, 12);
    m.ring(c(1.71), across, up, 0.95, 0.864, n);
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n;
      m.sheet(
        [-Math.cos(a), -Math.sin(a), 0],
        polar(1.71, 0.864, a),
        polar(1.71, 0.864, b),
        polar(0.82, 0.776, b),
        polar(0.82, 0.776, a),
      );
    }
  });
  put(key + ".recess", "intake", key, c(0.82), "dark", (m) => {
    m.ring(c(0.82), across, up, 0.78, 0, m.n(36, 20, 12));
  });
  put(
    key + ".flutes",
    "vane",
    key,
    c(0.842),
    "graphite",
    (m) => {
      const n = m.n(p.ribCount, Math.ceil(p.ribCount / 2), 8);
      for (let j = 0; j < n; j++) {
        const t = (j * tau) / n,
          step = (0.38 * tau) / n;
        m.sheet(
          front,
          polar(0.835, 0.38, t),
          polar(1.149, 0.794, t + step),
          polar(0.859, 0.787, t + 2 * step),
          polar(0.836, 0.38, t + step),
        );
      }
    },
    1,
  );
  sleeve(key + ".core", "cap", "graphite", 0.789, 1.253, 0.466, 0.278);
  sleeve(key + ".disc", "cap", "dark", 1.249, 1.361, 0.278, 0.189, 1);
  const theta = radians(p.inletBar),
    bar = (i: number, j: number, z: number) =>
      f.at(
        d * f.engine + d * (i * Math.cos(theta) - j * Math.sin(theta)) * r,
        (i * Math.sin(theta) + j * Math.cos(theta)) * r,
        z,
      );
  put(key + ".bar", "brace", key, c(1.43), "cast", (m) => {
    // The diagonal brace is visibly separate from the intake face.
    const a = bar(-0.867, -0.083, 1.393),
      b = bar(0.867, -0.083, 1.393),
      g = bar(-0.867, 0.083, 1.393),
      h = bar(0.867, 0.083, 1.393);
    const u = bar(-0.867, 0, 1.54),
      v = bar(0.867, 0, 1.54);
    m.sheet(front, a, b, v, u);
    m.sheet(front, g, h, v, u);
    m.sheet(mul(front, -1), a, b, h, g);
  });
  sleeve(key + ".collar", "ring", "graphite", -0.632, -0.209, 0.892, 0.95);
  sleeve(key + ".band", "ring", "steel", -0.452, -0.278, 1, 1, 1);
  sleeve(key + ".trunk", "spine", "dark", -2.07, -0.621, 0.507, 0.743);
  for (let i = 0; i < p.conduits; i++) {
    const t = (i * tau) / p.conduits,
      a = polar(-0.539, 0.81, t),
      b = polar(-1.397, 0.647, t + 0.229),
      end = polar(-2.11, 0.591, t + 0.23);
    put(
      key + ".pipe" + String(i),
      "conduit",
      key,
      b,
      i % 3 === 0 ? "copper" : "graphite",
      (m) => {
        m.tube(a, b, 0.066, 0.064, 7, false);
        m.tube(b, end, 0.064, 0.064, 7, false);
      },
      0,
    );
  }
  sleeve(key + ".drum", "tank", "shell", -2.517, -1.926, 0.686, 0.698);
  for (let i = 0; i < 4; i++) {
    const a = -2.948 - i * 0.174;
    sleeve(
      key + ".flange" + String(i),
      "ring",
      i % 2 ? "shell" : "steel",
      a,
      a + 0.098,
      0.596,
      0.632,
      1,
    );
  }
  sleeve(key + ".cowling", "shell", "ivory", -4.746, -3.586, 0.425, 0.485);
  sleeve(key + ".tube", "spine", "graphite", -5.046, -2.501, 0.38, 0.536);
  sleeve(key + ".outlet", "outlet", "shell", -5.347, -5.021, 0.481, 0.45);
  sleeve(key + ".rim", "ring", "graphite", -5.506, -5.325, 0.456, 0.484);
  sleeve(key + ".bore", "outlet", "dark", -5.55, -5.496, 0.326);
  put(key + ".glow", "glow", key, c(-5.557), "exhaust", (m) => {
    m.ring(c(-5.557), up, across, 0.24 * r);
  });
  put(
    key + ".iris",
    "ring",
    key,
    c(-5.562),
    "graphite",
    (m) => {
      m.ring(c(-5.562), up, across, 0.173 * r, 0.154 * r, m.n(28, 16, 8));
    },
    1,
  );
  for (let i = 0; i < 8; i++) {
    const a = (i * tau) / 8;
    pipe(
      put,
      key + ".ridge" + String(i),
      "seam",
      key,
      "shell",
      polar(-0.259, 0.955, a),
      polar(0.932, 1, a),
      0.014,
      0,
    );
    pipe(
      put,
      key + ".spoke" + String(i),
      "rib",
      key,
      "steel",
      polar(-5.079, 0.444, a),
      polar(-5.395, 0.469, a),
      0.035,
      0,
    );
  }
}
