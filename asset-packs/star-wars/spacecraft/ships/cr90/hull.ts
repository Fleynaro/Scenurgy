import type { Vec3 } from "@scenurgy/contracts";
import { mul, add } from "../../shared/sheet-metal";
import { signs, side, wedge, plate, foil, grain, type Frame, type Put } from "./drawing";
import type { Cr90Controls as P } from "./parameters";

/** @param sign - Dorsal/ventral or port/starboard sign.
 * @param paired - Long central trim vs small angled shoulder trim.
 * @returns The same stroke line used by geometry and the live visual pose. */
export const finialVector = (sign: number, paired: boolean): Vec3 =>
  paired ? [0, sign * 1.3, 5.67] : [sign * 3.65, 1.08, 1.33];

/** @param p - Low-level design. @param f - Shared stations. @param put - Survey sink.
 * Three successive waist radii; the fore cylinder tapers BACK toward the
 * paired drum, while the aft one necks down into the docking cross-tube. */
export function hull(p: P, f: Frame, put: Put) {
  const { r, neck } = f;
  put("hull", "hull", undefined, [0, 0, 15], "hull", (s) => {
    s.tube([0, 0, 3], [0, 0, 30.55], r, r, s.n(36, 20, 12));
  });
  put("waist", "hull", "hull", [0, 0, -7], "hull", (s) => {
    s.tube([0, 0, -18.92], [0, 0, 3.22], 5.2, r, s.n(36, 20, 12));
  });
  put("aft", "hull", "waist", [0, 0, -24], "hull", (s) => {
    s.tube([0, 0, -29.5], [0, 0, -17.85], 5.32, 5.15, s.n(32, 16, 10));
  });
  put("neck", "neck", "hull", [0, 0, 42], "hull", (s) => {
    s.tube([0, 0, 29.9], [0, 0, 54], neck, neck + 1.67, s.n(32, 16, 12));
  });
  for (const sign of signs) {
    const label = sign > 0 ? "dorsal" : "ventral";
    const mount = label + ".drum",
      z = 31.18;
    // Coaxial forward drums sit either side of the pressure vessel.
    // A high spine rises out of the bow then drops into their bases.
    put(label + ".spine", "trunk", "neck", [0, sign * 5.23, 43], "hull", (s) => {
      const row = (t: number, w: number, h: number) => [t, -w, w, sign * 2, sign * h] as const;
      wedge(s, [row(31, 2.75, 9.27), row(37, 2.55, 8.66), row(54.67, 1.44, 6.82)]);
    });
    put(mount, "drum", "hull", [0, 0, z], "hull", (s) => {
      s.tube([0, 0, z], [0, sign * 9.67, z], 4.24, 4.24, s.n(24, 16, 10));
    });
    put(mount + ".rim", "lip", mount, [0, sign * 9.42, z], "cover", (s) => {
      s.tube([0, sign * 9.17, z], [0, sign * 9.57, z], 4.49, 4.54, s.n(24, 16, 10));
    });
    put(mount + ".cup", "drum", mount, [0, sign * 10, z], "trim", (s) => {
      s.tube([0, sign * 9.63, z], [0, sign * 11.32, z], 3.91, 3.42, s.n(24, 16, 10));
    });
    put(mount + ".plate", "cover", mount, [0, sign * 11.63, z - 0.28], "hull", (s) => {
      s.tube([0, sign * 11.1, z - 0.28], [0, sign * 11.91, z - 0.28], 2.66, 2.21, s.n(18, 10, 6));
    });
    // Separate the sculpted sleeves from the two cosmetic sliding tips.
    // Their centres are also the as-built pivots for Gallery inspection.
    for (const k of signs) {
      const centre: Vec3 = [k * 1.14, sign * 11.75, z + 0.145],
        sleeve = mount + ".trim" + side(k),
        tip: Vec3 = [k * 1.14, sign * 12.12, z + 0.87];
      put(sleeve, "drum", mount, centre, "trim", (s) => {
        s.tube(
          [k * 1.14, sign * 11.42, z - 0.95],
          [k * 1.14, sign * 12.07, z + 1.24],
          1.16,
          1.13,
          s.n(12, 8, 5),
        );
      });
      put(sleeve + ".tip", "rod", sleeve, tip, "trim", (s) => {
        s.tube(tip, add(tip, finialVector(sign, true)), 0.37, 0.235, s.n(8, 6, 4));
      });
    }
    // Broken ridges and offset paired panel strips run down the top of
    // the pressure drum. Their Z slots survive a change of repair seed.
    put(label + ".trunk", "trunk", "hull", [0, sign * r, 17], "cover", (s) => {
      s.box([0, sign * (r - 0.5), 16.6], [5.5, 1.31, 26.84]);
    });
    for (let i = 0; i < 9; i++) {
      const t = 5.12 + i * 2.62,
        centre: Vec3 = [0, sign * (r + 0.24), t];
      put(
        label + ".vent" + String(i),
        i % 3 ? "cover" : "grate",
        label + ".trunk",
        centre,
        i % 3 ? "hull" : "iron",
        (s) => {
          s.box(centre, [3.1, 0.2, 2.26]);
          if (!s.level && i % 3 === 0)
            for (let j = 0; j < 5; j++)
              s.box([0, sign * (r + 0.36), t - 0.85 + 0.4 * j], [3.2, 0.18, 0.17]);
        },
        1,
      );
    }
    for (let i = 0; i < 14; i++) {
      if (grain(p, i) > p.complexity / 100) continue;
      const a = sign * (i % 2 ? 1.91 : 0.67),
        t = 3.8 + Math.floor(i / 2) * 3.68;
      put(
        label + ".repair" + String(i),
        "plate",
        "hull",
        [r * Math.cos(a), r * Math.sin(a), t],
        i % 4 ? "cover" : "trim",
        (s) => {
          foil(s, 0, 0, [t, t + 3.37], r + 0.075, [a, a + sign * 0.48], 5);
        },
        0,
      );
    }
    // In side views (3650 and 3651) the raised spine has a fine
    // stepped seam and exposed sideloom. It must not look like one slab.
    const xDeck = (z: number) => 2.55 - (1.11 * (z - 37)) / 17.67;
    const at = (z: number, y: number, offset = 0): Vec3 => [sign * (xDeck(z) + offset), y, z];
    put(
      label + ".step",
      "cover",
      label + ".spine",
      at(42, 5),
      "trim",
      (s) => {
        for (const q of signs) {
          const a = at(35.72, q * 6, 0.1),
            b = at(41.8, q * 5.69, 0.1),
            c = at(42.23, q * 5.08, 0.1),
            e = at(51.43, q * 5.18, 0.1);
          for (const [l, r] of [
            [a, b],
            [b, c],
            [c, e],
          ] as const)
            s.tube(l, r, 0.175, 0.175, 6);
          for (let i = 0; i < 6; i++)
            s.box(at(36.55 + 2.45 * i, q * (5.73 - 0.1 * i), 0.13), [0.41, 0.97, 0.4]);
        }
      },
      0,
    );
    put(
      label + ".jacket",
      "plate",
      label + ".spine",
      [0, sign * 7.68, 44],
      "cover",
      (s) => {
        for (let i = 0; i < 6; i++) {
          const z = 36.35 + 2.96 * i,
            h = 8.66 - (1.84 * (z - 37)) / 17.67,
            w = xDeck(z);
          s.box([0, sign * (h + 0.01), z], [w * 1.69, 0.25, 2.31], sign * 0.104);
          for (const u of signs)
            s.box([u * (w - 0.45), sign * (h + 0.12), z], [0.21, 0.23, 2.58], sign * 0.104);
        }
      },
      0,
    );
    const id = side(sign);
    // Two separate paint paths: the forward knife-edge and the fork
    // leading to the docking collar. Neither stripe is a darkened trough.
    put(id + ".neck", "fin", "neck", [sign * 4, 0, 42], "accent", (s) => {
      plate(
        s,
        [
          [sign * 2, -0.13, 31],
          [sign * 5.94, -0.13, 34],
          [sign * 5.44, -0.13, 51],
          [sign * 2, -0.13, 54],
        ],
        [0, 0.26, 0],
      );
    });
    put(id + ".line", "band", "neck", [sign * 5, 0, 42], "accent", (s) => {
      const x = (t: number) => sign * (neck + (1.67 * (t - 29.9)) / 24.1 + 0.04);
      s.sheet(
        [sign, 0, 0],
        [x(32), -0.85, 32],
        [x(32), 0.85, 32],
        [x(52), 0.85, 52],
        [x(52), -0.85, 52],
      );
    });
    put(
      id + ".neck.course",
      "plate",
      id + ".neck",
      [sign * 3, 2.84, 41],
      "trim",
      (s) => {
        for (let i = 0; i < 6; i++) {
          const z = 35.16 + i * 2.71,
            r = neck + ((z - 29.9) * 1.67) / 24.1;
          foil(
            s,
            0,
            0,
            [z, z + 0.093],
            r + 0.067,
            [sign > 0 ? -0.921 : Math.PI - 0.921, sign > 0 ? 0.921 : Math.PI + 0.921],
            14,
          );
          if (i === 2 || i === 3) {
            s.box([sign * (r - 0.66), r * 0.57, z], [0.78, 1.09, 2.53]);
            for (const q of signs)
              s.tube(
                [sign * (r - 0.16), r * 0.57 + q * 0.23, z - 1.32],
                [sign * (r - 0.16), r * 0.57 + q * 0.23, z + 1.31],
                0.13,
                0.13,
                6,
              );
          }
        }
      },
      0,
    );
    put(id + ".belt", "fin", "waist", [sign * 8.4, 0, -4], "accent", (s) => {
      plate(
        s,
        [
          [sign * 3, -0.17, -18],
          [sign * 11, -0.17, -15],
          [sign * f.shoulder, -0.17, 8],
          [sign * 4, -0.17, 9],
        ],
        [0, 0.34, 0],
      );
    });
    put(
      id + ".duct",
      "feed",
      id + ".belt",
      [sign * 8.5, 0.33, -6],
      "trim",
      (s) => {
        s.tube([sign * 7, 0.36, 5], [sign * 5.38, 0.36, -16], 0.19, 0.19, 7);
      },
      1,
    );
  }
}

/** @param p - Controls. @param f - Scaled landmarks. @param put - Part writer.
 * A sponson is not a simple box: paired sloped skins overhang a recessed
 * equipment chase. Each dome and each lower pod follows its skin normal. */
export function shoulders(p: P, f: Frame, put: Put) {
  for (const sign of signs) {
    const root = side(sign),
      id = root + ".shoulder",
      w = f.shoulder;
    // Visible slice runs from x=5.6 to the lip. Skin falls from ~6 to
    // 1.6 metres, exposing the drive line underneath its outside edge.
    const skin = (x: number) => 1.55 + (4.9 * (w - x)) / (w - 5.38);
    const at = (x: number, z: number, k: number, h = 0): Vec3 => [sign * x, k * (skin(x) + h), z];
    put(id, "belt", "hull", [sign * 9.5, 0, 17], "iron", (s) => {
      const row = (t: number, b: number) => [t, sign * 4, sign * (b - 0.58), -1.81, 1.81] as const;
      wedge(s, [
        row(2.71, w - 4),
        row(6.5, w),
        row(22.8, w),
        row(27.4, w - 3.42),
        row(31, w - 7.17),
      ]);
    });
    for (const k of signs) {
      const panel = id + (k > 0 ? ".deck" : ".base");
      put(panel, "deck", id, at(9, 16, k), "hull", (s) => {
        const body = (a: number, l: number, b: number, h: number) => {
          plate(s, [at(5.38, a, k), at(l, a, k), at(h, b, k), at(5.38, b, k)], [0, -k * 0.39, 0]);
        };
        body(2.7, w - 4, 6.5, w);
        body(6.5, w, 22.8, w);
        body(22.8, w, 27.4, w - 3.42);
        body(27.4, w - 3.42, 31, w - 7.17);
      });
      put(panel + ".band", "band", panel, at(w - 0.55, 14, k), "accent", (s) => {
        plate(
          s,
          [
            at(w - 1.05, 6.5, k, 0.06),
            at(w, 6.5, k, 0.06),
            at(w, 22.8, k, 0.06),
            at(w - 1.05, 22.8, k, 0.06),
          ],
          [0, -k * 0.22, 0],
        );
      });
      const count = k > 0 ? 2 : p.pods,
        slope = 4.9 / (w - 5.38),
        d = Math.hypot(1, slope);
      const normal: Vec3 = [(sign * slope) / d, k / d, 0];
      for (let j = 0; j < count; j++) {
        const t = 6.2 + ((j + 0.5) * 17) / count,
          x = w - 4.64,
          c = at(x, t, k),
          o = (offset: number) => add(c, mul(normal, offset));
        const name = panel + (k > 0 ? ".dome" : ".pod") + String(j),
          r = k > 0 ? 3.25 : 1.44;
        put(name + ".rim", "socket", panel, c, "trim", (s) => {
          s.tube(o(-0.31), o(0.38), r * 1.08, r, s.n(20, 12, 8));
        });
        if (k > 0) {
          const high = (2.58 * p.domes) / 100;
          put(name, "dome", name + ".rim", o(high * 0.55), "hull", (s) => {
            s.tube(o(0.26), o(high), r, r * 0.59, s.n(22, 14, 8));
          });
          put(name + ".cap", "cover", name, o(high + 0.11), "cover", (s) => {
            s.tube(o(high - 0.18), o(high + 0.24), 1.93, 1.78, s.n(20, 12, 6));
          });
          const pivot = o(high + 0.48);
          put(
            name + ".pin",
            "drum",
            name,
            pivot,
            "iron",
            (s) => {
              s.tube(o(high + 0.06), pivot, 0.74, 0.56, 10);
            },
            1,
          );
          put(
            name + ".pin.tip",
            "rod",
            name + ".pin",
            pivot,
            "iron",
            (s) => {
              s.tube(pivot, add(pivot, finialVector(sign, false)), 0.137, 0.096, 6);
            },
            1,
          );
        } else {
          put(name, "pod", name + ".rim", o(1.6), "hull", (s) => {
            s.tube(o(0.33), o(2.79), r * 0.95, r * 0.78, s.n(16, 10, 6));
          });
          put(
            name + ".cap",
            "cap",
            name,
            o(2.79),
            "trim",
            (s) => {
              s.tube(o(2.74), o(3.1), r * 0.77, r * 0.64, 12);
            },
            1,
          );
        }
      }
    }
    const edge = (t: number, y = 0): Vec3 => [sign * (w - 0.56), y, t];
    put(
      id + ".pipes",
      "feed",
      id,
      edge(15),
      "trim",
      (s) => {
        for (const k of signs) s.tube(edge(6.5, k * 0.53), edge(22.8, k * 0.53), 0.18, 0.18, 8);
      },
      1,
    );
    for (let i = 0; i < 10; i++) {
      const t = 7.16 + 1.61 * i;
      put(
        id + ".box" + String(i),
        "valve",
        id,
        edge(t),
        i % 4 ? "trim" : "cover",
        (s) => {
          s.box(edge(t, i % 2 ? 0.25 : -0.26), [
            0.53,
            0.81 + grain(p, 90 + i) * 0.58,
            0.57 + grain(p, 120 + i) * 0.56,
          ]);
        },
        0,
      );
    }
    put(
      id + ".beacon",
      "light",
      id,
      edge(11.16),
      "lamp",
      (s) => {
        s.box([sign * (w - 0.23), 0, 11.16], [0.32, 0.27, 1.21]);
      },
      1,
    );
  }
}
