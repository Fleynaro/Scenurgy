import type { Vec3 } from "@scenurgy/contracts";
import { across, up, mul, tau } from "../../shared/sheet-metal";
import { wedge, foil, signs, sleeve, stern, type Put } from "./drawing";
import type { Cr90Controls as P } from "./parameters";

/** Groves 3671: four at each extreme, THREE on the equator, half a pitch
 * inboard. The equatorial outlets finish a little ahead of the outer lips.
 * @returns Stable occurrence IDs and lateral offsets before scaling. */
export function cells() {
  return (["upper", "centre", "lower"] as const).flatMap((row, i) => {
    const count = i === 1 ? 3 : 4;
    return Array.from({ length: count }, (_, j) => ({
      id: row + String(j),
      x: (j - (count - 1) / 2) * 11.5,
      y: (1 - i) * 9.68,
      direction: 1 - i,
      z: stern + (i === 1 ? 0.65 : 0),
      outer: j === 0 || j === count - 1,
    }));
  });
}

/** @param put - Semantic sink. @param p - Survey controls. The engine bank
 * carries three rows of independent closed cylinders. Keep true air between
 * them; a hidden solid plate spanning the aft view would spoil the silhouette. */
export function bank(put: Put, p: P) {
  const R = (4.33 * p.diameter) / 100;
  put("transom", "spar", "hull", [0, 0, -30], "trim", (s) => {
    s.box([0, 0, -30], [26, 13, 4.6]);
    for (const sign of signs) {
      s.box([0, sign * 6.63, -30.4], [37, 4.41, 4]);
      s.box([sign * 14.46, 0, -32], [4.55, 12, 3.1]);
    }
  });
  for (const { id, x, y, direction: g, z, outer } of cells()) {
    const side = Math.sign(x),
      d = g || 1;
    // Mapping into the outward face of either bank avoids a separate
    // upside-down recipe. Forward yokes pitch into the crossmember.
    const point = (u: number, v: number, t: number): Vec3 => [x + u, y + v * d, t];
    const c = (t: number): Vec3 => [x, y, t];
    const h = (t: number) => R + (g ? -0.31 : 0) * (t + 43);
    const rail = (t: number, u: number, v: number): Vec3 => point(u, h(t) + v, t);
    const front = g ? -29.6 : -31,
      joint = -42.75,
      inner = (R * 0.52 * p.aperture) / 100;
    put(id, "engine", "transom", c(-51.7), "hull", (s) => {
      s.tube(c(z + 2.14), c(-41.2), R, R, s.n(28, 16, 8));
    });
    put(id + ".yoke", "arm", id, c(-36.5), "hull", (s) => {
      const row = (t: number, w: number, low: number, high: number) =>
        [
          t,
          x - w,
          x + w,
          y + Math.min(d * low, d * high),
          y + Math.max(d * low, d * high),
        ] as const;
      wedge(s, [
        row(-44.2, 3.45, -3.25, R - 0.48),
        row(-41.1, 3.6, -3.12, h(-41.1)),
        row(front, g ? 2.58 : 2.87, g ? -4.22 : -2.74, h(front)),
      ]);
    });
    // One fluted band and one inset hot backing; intervening gap is
    // closed by the opaque case. Ribs stay outside the illuminated centre.
    put(id + ".cowl", "shroud", id, c(z + 1.9), "trim", (s) => {
      sleeve(s, x, y, z + 1.91, R * 1.008, R * 0.104, 3.24, s.n(32, 16, 8));
    });
    put(id + ".nozzle", "throat", id, c(z + 0.65), "cover", (s) => {
      sleeve(s, x, y, z + 1.18, inner + 0.25, 0.26, 2.36, s.n(32, 16, 8));
    });
    put(id + ".aperture", "light", id, c(z + 0.84), "glow", (s) => {
      s.ring(c(z + 0.84), across, mul(up, -1), inner * 0.775, 0, s.n(32, 16, 8));
    });
    put(id + ".annulus", "light", id, c(z + 0.84), "corona", (s) => {
      s.ring(c(z + 0.84), across, mul(up, -1), inner, inner * 0.775, s.n(32, 16, 8));
    });
    put(id + ".baffle", "grate", id, c(z + 1.68), "seam", (s) => {
      s.ring(c(z + 1.68), across, mul(up, -1), R * 0.96, inner + 0.08, s.n(32, 16, 8));
    });
    put(
      id + ".flutes",
      "lip",
      id,
      c(z + 1.81),
      "iron",
      (s) => {
        for (let i = 0; i < p.ribs; i++)
          foil(
            s,
            x,
            y,
            [z + 0.32, z + 3.58],
            R * 1.026,
            [(i * tau) / p.ribs, ((i + 0.1) * tau) / p.ribs],
            1,
          );
      },
      1,
    );
    put(
      id + ".vanes",
      "vent",
      id,
      c(z + 0.53),
      "trim",
      (s) => {
        for (let i = 0; i < p.fan; i++) {
          const a = (i * tau) / p.fan,
            at = (r: number, delta: number): Vec3 => [
              x + r * Math.cos(a + delta),
              y + r * Math.sin(a + delta),
              z + 0.49,
            ];
          s.sheet(
            [0, 0, -1],
            at(inner + 0.18, 0),
            at(R * 0.94, 0),
            at(R * 0.94, 0.038),
            at(inner + 0.18, 0.045),
          );
        }
      },
      0,
    );
    // The worn red band is particularly clear on the lower outboard tube
    // (3668); the other nine are intentionally not a symmetric candy stripe.
    if (p.stripe && outer && g === -1)
      put(id + ".stripe", "band", id, c(z + 4.2), "accent", (s) => {
        foil(s, x, y, [z + 3.62, z + 4.7], R + 0.062, [0, tau], s.n(28, 16, 8));
      });
    put(id + ".coupling", "valve", id, c(joint), "trim", (s) => {
      s.tube(point(-R - 0.1, 0, joint), point(R + 0.1, 0, joint), 3.61, 3.61, s.n(20, 12, 6));
    });
    for (const k of signs) {
      const at = (t: number) => point(k * (R + t), 0, joint);
      put(
        id + (k < 0 ? ".left" : ".right"),
        "boss",
        id + ".coupling",
        at(0.18),
        "hull",
        (s) => {
          s.tube(at(0.09), at(0.45), 2.77, 2.49, s.n(16, 8, 6));
        },
        1,
      );
    }
    // Service access plate and its raised, different sized side fittings.
    if (outer && side) {
      const at = (u: number, v: number, t: number): Vec3 => point(side * (R + u), v, t);
      put(
        id + ".access",
        "cover",
        id,
        at(0.01, 0, -51.9),
        "hull",
        (s) => {
          s.box(at(-0.25, 0, -51.9), [0.97, 4.6, 10.46]);
        },
        1,
      );
      put(
        id + ".taps",
        "valve",
        id + ".access",
        at(0.36, 0, -51.85),
        "iron",
        (s) => {
          for (const sign of signs) {
            const t = -52 + sign * 1.91;
            s.tube(at(0.21, 0, t), at(0.42, 0, t), 0.75, 0.67, 10);
            for (const v of signs)
              for (let j = 0; j < 3; j++)
                s.box(at(0.26, v * (1.14 + 0.28 * j), t), [0.22, 0.135, 1.76]);
          }
        },
        0,
      );
      // 3668: the outboard circular inspection plate has a distinct
      // smaller hub over a rectangular conduit. A second thin bridge
      // carries two ducts aft. Projected size drops below a few pixels
      // at Mid, so these cores don't spend a segment there.
      put(
        id + ".drain",
        "feed",
        id + ".access",
        at(0.44, 0, -47),
        "trim",
        (s) => {
          const r = (t: number) => at(t, 0, joint);
          s.tube(r(0.32), r(0.63), 1.94, 1.55, 16);
          s.tube(r(0.56), r(0.81), 0.67, 0.54, 10);
          for (const row of signs) {
            s.box(at(0.28, row * 1.16, -46.41), [0.57, 0.54, 3.25]);
            for (let j = 0; j < 4; j++)
              s.box(at(0.55, row * 1.16, -45.7 - 0.39 * j), [0.17, 0.59, 0.14]);
            const start = at(0.27, row * 1.88, -47.16),
              elbow = at(0.21, row * 1.88, -45.38);
            s.tube(start, elbow, 0.127, 0.127, 5, false);
            s.tube(elbow, r(0.47), 0.127, 0.127, 5, false);
          }
        },
        0,
      );
      put(
        id + ".index",
        "cover",
        id + ".access",
        at(0.51, 0, -51.97),
        "cover",
        (s) => {
          for (const v of signs) {
            s.box(at(0.25, 2.23 * v, -51.86), [0.22, 0.22, 10.14]);
            const t = -52 + v * 1.91;
            s.tube(at(0.35, 0, t), at(0.5, 0, t), 0.39, 0.32, 8);
            for (let n = -1; n <= 1; n++)
              s.tube(
                at(0.2, v * 1.3, -52 + n * 0.61),
                at(0.4, v * 1.3, -52 + n * 0.61),
                0.23,
                0.17,
                6,
              );
          }
          s.box(at(0.35, 0, -49.19), [0.34, 3.96, 0.33]);
        },
        0,
      );
      if (g) {
        // The aft bulkhead seen through the open yoke has two stacked
        // reservoirs and lapped ribs rather than a flat black slab.
        const face = (u: number, v: number, t: number): Vec3 => point(side * u, v, t);
        put(
          id + ".cassette",
          "cover",
          id + ".yoke",
          face(3, -1, -36),
          "cover",
          (s) => {
            s.box(face(2.92, -1.47, -36.74), [1.05, 2.09, 9.47]);
            s.box(face(2.99, -2.84, -32.8), [0.44, 1.36, 4.31]);
            for (const k of signs) {
              s.tube(
                face(3.69, k * 0.64 - 1.3, -41.35),
                face(3.23, k * 0.64 - 1.3, -30.92),
                0.135,
                0.125,
                6,
              );
              s.tube(
                face(-0.24, k * 0.79 - 9.68, -35.25),
                face(-0.24, k * 0.79 - 9.68, -31),
                0.86,
                0.86,
                10,
              );
            }
          },
          0,
        );
        put(
          id + ".cassette.valves",
          "valve",
          id + ".cassette",
          face(3.37, -1.39, -36.3),
          "trim",
          (s) => {
            for (let i = 0; i < 6; i++)
              s.box(face(3.53, i % 2 ? -1.8 : -1.35, -40.73 + i * 1.71), [
                0.27,
                0.58,
                0.89 + i * 0.08,
              ]);
            s.box(face(3.56, -1.46, -35.97), [0.38, 1.22, 1.11]);
          },
          0,
        );
      }
    }
    if (g === 0) continue;
    // Dorsal and ventral yokes have a hatch in a setback race, not a
    // round marking on a flat box (3653). Its slope is the yoke slope.
    put(
      id + ".rib",
      "cover",
      id + ".yoke",
      rail(-36, 0, 0),
      "cover",
      (s) => {
        for (const k of signs)
          s.tube(rail(-41.58, k * 2.96, 0.03), rail(-30.32, k * 2.02, 0.06), 0.125, 0.125, 5);
        s.tube(rail(-38.8, 0, 0), rail(-30, 0, 0), 0.195, 0.18, 6);
      },
      1,
    );
    put(
      id + ".fan",
      "vent",
      id + ".yoke",
      rail(-39.36, 0, 0.15),
      "iron",
      (s) => {
        s.tube(rail(-39.36, 0, -0.32), rail(-39.22, 0, 0.26), 1.64, 1.57, s.n(16, 8, 6));
      },
      1,
    );
    put(
      id + ".bezel",
      "lip",
      id + ".fan",
      rail(-39.22, 0, 0.32),
      "cover",
      (s) => {
        s.ring(rail(-39.22, 0, 0.32), across, [0, 0.296, -d * 0.955], 1.72, 1.32, 18);
      },
      0,
    );
    put(
      id + ".pump",
      "grate",
      id,
      point(0, R, -46),
      "iron",
      (s) => {
        s.box(point(0, R - 0.31, -46.25), [5.06, 0.81, 4.2]);
        for (let i = 0; i < 7; i++) s.box(point(0, R + 0.16, -44.6 - i * 0.49), [4.6, 0.15, 0.18]);
      },
      1,
    );
    // Each sloping nacelle has a cross-laced hatch and a longitudinal
    // recessed rail; on the miniature the dark rectangles aren't holes.
    put(
      id + ".intake",
      "valve",
      id + ".fan",
      rail(-39.22, 0, 0.33),
      "trim",
      (s) => {
        for (let j = -2; j <= 2; j++) {
          const t = -39.22 + j * 0.409,
            u = 1.19 - 0.12 * Math.abs(j);
          s.tube(rail(t, -u, 0.39), rail(t, u, 0.39), 0.092, 0.092, 5, false);
        }
        for (const k of signs) {
          s.tube(rail(-41.29, k * 1.9, 0.12), rail(-32.96, k * 1.74, 0.14), 0.17, 0.13, 5, false);
          s.tube(rail(-32.96, k * 1.74, 0.14), rail(-31.26, k * 0.86, 0.12), 0.13, 0.12, 5, false);
          for (const z of [-39.46, -35.97, -33.14])
            s.box(rail(z, k * 1.87, 0.12), [0.67, 0.34, 0.22]);
        }
      },
      0,
    );
    put(
      id + ".service",
      "plate",
      id + ".yoke",
      rail(-35.34, 0, 0.11),
      "trim",
      (s) => {
        for (const k of signs) {
          for (let i = 0; i < 4; i++) {
            const z = -37.1 + 1.62 * i;
            s.box(rail(z, 0.78 * k, 0.055), [0.96, 0.27, 0.91], d * 0.3);
          }
        }
      },
      0,
    );
    if (p.lines)
      for (let j = 0; j < 3; j++) {
        const a = j - 1;
        put(
          id + ".harness" + String(j),
          "feed",
          id + ".pump",
          point(a * 0.89, R + 0.39, -48),
          "cover",
          (s) => {
            const t = -53.26 - Math.abs(a) * 1.43;
            const A = point(a * 0.78, R, -47.37),
              B = point(a * 0.78, R + 0.64, -47.96),
              C = point(a * 0.96, R + 0.52, -49.58),
              D = point(a * 2.73, R - 0.7, t),
              E = point(a * 2.73, R - 1.58, t - 0.36);
            for (const [l, r] of [
              [A, B],
              [B, C],
              [C, D],
              [D, E],
            ] as const)
              s.tube(l, r, 0.145, 0.145, 5, false);
          },
          0,
        );
      }
  }
}
