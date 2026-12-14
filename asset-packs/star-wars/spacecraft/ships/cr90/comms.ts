import type { Vec3 } from "@scenurgy/contracts";
import { up, front, mul, add } from "../../shared/sheet-metal";
import { signs, axle, side, plate, type Frame, type Put } from "./drawing";
import type { Cr90Controls as P } from "./parameters";

/** @param p - Antenna and collar controls. @param f - Installed stations.
 * @param put - Addressed component writer. Photo 3657 shows two high
 * angular fins meeting the transverse drum, not another set of wings. */
export function docking(p: P, f: Frame, put: Put) {
  for (const k of signs) {
    const name = side(k) + ".dock",
      d = f.dock;
    const rim = (x: number, y = 0, z = 0): Vec3 => [k * x, y, axle + z];
    put(name, "dock", "waist", rim(7), "hull", (s) => {
      s.tube(rim(0.02), rim(d - 0.88), 5.71, 5.14, s.n(28, 16, 10));
    });
    put(name + ".rim", "lip", name, rim(d - 0.72), "cover", (s) => {
      s.tube(rim(d - 1.24), rim(d - 0.3), 5.38, 5.42, s.n(28, 16, 10));
    });
    put(name + ".collar", "band", name, rim(d), "accent", (s) => {
      s.tube(rim(d - 0.34), rim(d), 5.14, 4.79, s.n(28, 16, 10));
    });
    const radius = (3.38 * p.hatch) / 100;
    put(name + ".seal", "hatch", name, rim(d + 0.02), "iron", (s) => {
      s.tube(rim(d - 0.09), rim(d + 0.09), radius, radius, s.n(24, 14, 10));
    });
    put(name + ".plug", "cap", name, rim(d + 0.16), "trim", (s) => {
      s.tube(rim(d + 0.08), rim(d + 0.21), radius * 0.83, radius * 0.81, s.n(24, 14, 10));
    });
    put(
      name + ".handle",
      "grate",
      name,
      rim(d + 0.3),
      "cover",
      (s) => {
        s.box(rim(d + 0.29), [0.28, 0.37, 3.48]);
        for (const sign of signs) s.box(rim(d + 0.27, sign * 1.1), [0.27, 0.9, 1.51]);
      },
      1,
    );
    // Radial registration tabs and a stepped centre on the external
    // plug follow the hatch dial. Only the white tabs are outside the red ring.
    put(
      name + ".dogs",
      "lip",
      name,
      rim(d + 0.08),
      "cover",
      (s) => {
        for (let i = 0; i < 16; i++) {
          const a = (i * Math.PI) / 8;
          s.box(rim(d + 0.095, 4.46 * Math.cos(a), 4.46 * Math.sin(a)), [0.27, 0.39, 0.45], -a);
        }
        for (const q of signs) {
          s.tube(
            rim(d + 0.17, 0, q * radius * 0.629),
            rim(d + 0.39, 0, q * radius * 0.629),
            radius * 0.14,
            radius * 0.112,
            8,
          );
          for (const y of [-0.69, 0.65, 1.85])
            s.box(rim(d + 0.29, y, q * 0.65), [0.25, 0.17, 0.82]);
        }
      },
      0,
    );
    for (const g of signs) {
      const root = side(k) + (g > 0 ? ".sail" : ".skeg");
      // Quadrilateral on the upper/lower skirt. Its outer edge attaches to
      // the collar just before the red lip; narrow tip is buried in the spine.
      put(root, "fin", "waist", [k * 5, g * 5.79, -11], "hull", (s) => {
        plate(
          s,
          [
            [0, g * 5.94, 4],
            [k * 0.53, g * 5.94, 4],
            [k * (d - 2.23), g * 5.21, axle],
            [0, g * 5.21, axle],
          ],
          [0, -g * 0.56, 0],
        );
      });
      put(root + ".brace", "arm", root, [k * 7, g * 3.6, -11], "hull", (s) => {
        plate(
          s,
          [
            [k * 3, g * 4.36, 4],
            [k * 0.53, g * 5.91, 4],
            [k * (d - 2.33), g * 5.19, axle],
            [k * 8.44, g * 0.55, axle],
          ],
          [0, -g * 0.48, 0],
        );
      });
    }
  }
  for (const g of signs) {
    const tower = g > 0 ? "tower" : "keel",
      c = (y: number): Vec3 => [0, g * y, axle];
    put(tower, "tower", "waist", c(5.1), "hull", (s) => {
      s.tube(c(0.01), c(9.01), 4.88, 4.88, s.n(28, 16, 10));
    });
    put(tower + ".rim", "lip", tower, c(9), "cover", (s) => {
      s.tube(c(8.79), c(9.42), 5.15, 5.09, s.n(28, 16, 10));
    });
    put(tower + ".crown", "cap", tower, c(9.96), "hull", (s) => {
      s.tube(c(9.38), c(10.65), 4.91, 3.53, s.n(28, 16, 10));
    });
    put(tower + ".race", "lip", tower, c(10.78), "iron", (s) => {
      s.tube(c(10.58), c(11), 3.31, 3.2, s.n(24, 14, 8));
    });
    for (const k of signs) {
      const x = k * 4.5;
      put(
        tower + "." + side(k),
        "grate",
        tower,
        [x, g * 7.13, axle + 0.85],
        "trim",
        (s) => {
          s.box([x, g * 7.1, axle + 0.85], [1.45, 3.41, 1.88]);
          if (!s.level)
            for (let i = 0; i < 6; i++)
              s.box([x + (i - 2.5) * 0.21, g * 7.1, axle + 1.9], [0.11, 3.31, 0.31]);
        },
        1,
      );
    }
  }
  if (!p.receiver) return;
  const y = f.dishY,
    w = (3.64 * p.dish) / 100;
  // A turntable owns the supports and curved receiver as real children;
  // the tower shell and vent grilles do not move with the reflector.
  put("turntable", "drum", "tower", [0, 11, axle], "cover", (s) => {
    s.tube([0, 10.89, axle], [0, 11.36, axle], 2.98, 2.96, s.n(24, 14, 8));
  });
  for (const k of signs)
    put("turntable." + side(k), "stay", "turntable", [k, 12.34, axle], "trim", (s) => {
      for (const sign of signs)
        s.tube([k, 11.22, axle + sign * 1.87], [k, y, axle + 0.38], 0.28, 0.21, s.n(8, 6, 4));
    });
  // Rectangular trough seen in 3652/3655. The early Johnston drawing
  // has a circular dish instead. Follow the filmed miniature here.
  const at = (x: number, v: number): Vec3 => [x, y + v, axle + 0.48 + 0.186 * v * v - 0.27 * v];
  put("receiver", "dish", "turntable", at(0, 0), "hull", (s) => {
    const n = s.n(10, 6, 3);
    for (let i = 0; i < n; i++) {
      const a = 4.58 * (i / n - 0.5),
        b = a + 4.58 / n;
      plate(s, [at(-w, a), at(w, a), at(w, b), at(-w, b)], mul(front, -0.22));
    }
  });
  put(
    "receiver.grid",
    "grate",
    "receiver",
    at(0, 0),
    "trim",
    (s) => {
      for (const k of signs)
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.61 - 0.305,
            b = a + 0.61;
          s.tube(at(k * w * 0.51, a), at(k * w * 0.51, b), 0.093, 0.093, 5, false);
        }
      for (const v of [-1.58, 0, 1.58]) s.tube(at(-w, v), at(w, v), 0.104, 0.104, 5, false);
      s.box(add(at(0, 0), mul(up, 0.12)), [w * 0.54, 1.91, 0.67]);
    },
    0,
  );
}
