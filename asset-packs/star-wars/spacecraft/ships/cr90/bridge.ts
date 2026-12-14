import type { Vec3 } from "@scenurgy/contracts";
import { across, up, front, mul, tau } from "../../shared/sheet-metal";
import { head, side, signs, grain, plate, type Frame, type Put, type Stock } from "./drawing";
import type { Cr90Controls as P } from "./parameters";

/** @param p - Admitted controls. @param f - Reference stations. @param put - Survey sink.
 * Groves 3650: two conical cheeks, an uninterrupted trapezoid of smoked glass,
 * a central ridge below it, and a pair of stepped, nearly circular fittings.
 * Each cheek is cut back in Z before applying the raised command face. */
export function bridge(p: P, f: Frame, put: Put) {
  const span = f.bridge,
    radius = 7,
    inset = 61.7,
    visor = (4.42 * p.fascia) / 100;
  const r = (u: number) => radius * (1 - ((1 - p.taper / 100) * u) / span);
  for (const sign of signs) {
    const root = side(sign) + ".bridge",
      centre: Vec3 = [(sign * span) / 2, 0, head];
    // u is absolute distance from centre, v the angle from the keel axis.
    // Clipping the forward arc makes a chord on which the window can sit.
    const at = (u: number, v: number, lift = 0): Vec3 => [
      sign * u,
      (r(u) + lift) * Math.sin(v),
      Math.min(inset, head + r(u) * Math.cos(v)) + lift * Math.cos(v),
    ];
    const strip = (
      s: Stock,
      a: number,
      b: number,
      start: number,
      sweep: number,
      lift: number,
      n: number,
      close = false,
    ) => {
      const normal = (v: number): Vec3 => [
        (sign * radius * (1 - p.taper / 100)) / span,
        Math.sin(v),
        Math.cos(v),
      ];
      for (let i = 0; i < n; i++) {
        const u = start + (sweep * i) / n,
          v = start + (sweep * (i + 1)) / n;
        const A = at(a, u, lift),
          B = at(b, u, lift),
          C = at(b, v, lift),
          D = at(a, v, lift);
        const flat = A[2] === inset && C[2] === inset;
        s.sheet(
          normal(u),
          A,
          B,
          C,
          D,
          flat ? () => front : (t) => normal(t === A || t === B ? u : v),
        );
        if (close) {
          s.sheet(mul(across, sign), [b * sign, 0, head], B, C);
          s.sheet(mul(across, -sign), [a * sign, 0, head], A, D);
        }
      }
    };
    put(root, "bridge", "neck", centre, "hull", (s) => {
      strip(s, 0, span, 0, tau, 0, s.n(40, 24, 16), true);
    });
    // Coloured end band covers only the upper hemisphere on the miniature.
    const band = span * (1 - (0.185 * p.cheek) / 100);
    put(root + ".tip", "band", root, [sign * span, 2.5, head], "accent", (s) => {
      strip(s, band, span, 0, Math.PI, 0.065, s.n(20, 12, 8));
    });
    put(
      root + ".rail",
      "lip",
      root,
      centre,
      "cover",
      (s) => {
        strip(s, 0.75, 1.05, 0.5, 5.28, 0.1, s.n(34, 19, 10));
        strip(s, band - 0.23, band - 0.06, 0, tau, 0.061, s.n(40, 24, 16));
      },
      1,
    );
    for (let k = 0; k < 7; k++) {
      const v = 0.72 + k * 0.7,
        start = 1.34 + grain(p, 60 + k) * 1.1,
        end = band - 0.49;
      if (grain(p, 50 + k) > p.complexity / 100) continue;
      put(
        root + ".sheet" + String(k),
        "plate",
        root,
        at((start + end) / 2, v),
        k % 4 === 2 ? "hull" : "cover",
        (s) => {
          strip(s, start, end, v, 0.53, 0.055, 5);
        },
        0,
      );
    }
    // Curved seams, folds and seam jogs are actual projections on
    // the cone. Do not use a single flat grid for both tapered cheeks.
    put(
      root + ".folds",
      "plate",
      root,
      at(band * 0.52, 1.2),
      "trim",
      (s) => {
        for (let j = 1; j <= 5; j++) {
          const u = band * (0.1 + j * 0.154);
          strip(s, u, u + 0.068, 0.19, 5.69, 0.108, 38);
          const a = 0.38 + grain(p, 231 + j) * 0.53;
          strip(s, u, u + 0.54, a, 0.016, 0.119, 1);
          strip(s, u + 0.54, u + 0.607, a, 0.26, 0.119, 3);
          strip(s, u + 0.54, u + band * 0.154, a + 0.246, 0.016, 0.119, 1);
          strip(s, u, u + band * 0.154, 2.06, 0.014, 0.124, 1);
        }
        for (const v of [0.19, 0.4, 0.81, 1.7, 2.68]) strip(s, band, span, v, 0.013, 0.131, 1);
        strip(s, 0, 0.84, 0.68, 0.73, 0.13, 10);
      },
      0,
    );
    put(
      root + ".channel",
      "feed",
      root,
      at(0.52, 1.05),
      "cover",
      (s) => {
        for (let i = 0; i < 8; i++) {
          const a = 0.68 + 0.148 * i;
          s.tube(at(0.19, a, 0.2), at(0.19, a + 0.15, 0.2), 0.102, 0.104, 5, false);
          if (i % 2 === 0) s.tube(at(0.07, a, 0.21), at(0.79, a, 0.21), 0.13, 0.13, 5, false);
        }
        // Irregular raised lugs over the outboard shoulder.
        const u = band * 0.69;
        for (const step of [-0.55, 0, 0.55])
          s.tube(at(u + step, 0.47, 0.02), at(u + step, 0.49, 0.35), 0.29, 0.22, 7);
      },
      0,
    );
    const end = (d: number, y = 0, z = 0): Vec3 => [sign * (span + d), y, head + z];
    const rad = r(span);
    put(root + ".cap", "cap", root, end(0.06), "seam", (s) => {
      s.tube(end(0.015), end(0.09), rad * 0.94, rad * 0.94, s.n(32, 16, 10));
    });
    put(root + ".edge", "lip", root, end(0.14), "trim", (s) => {
      s.ring(end(0.14), up, mul(front, sign), rad * 0.994, rad * 0.84, s.n(32, 16, 10));
    });
    put(
      root + ".shelf",
      "grate",
      root,
      end(0.28),
      "cover",
      (s) => {
        s.box(end(0.21), [0.42, 1.3, 1.58 * rad]);
        for (const y of signs) s.box(end(0.27, y * 0.55), [0.39, 0.22, 1.61 * rad]);
      },
      1,
    );
    put(
      root + ".rack",
      "feed",
      root,
      end(0.29),
      "iron",
      (s) => {
        for (let i = 0; i < 6; i++) {
          const z = (i - 2.5) * 0.21 * rad;
          s.box(end(0.23, i % 2 ? 1.55 : -1.55, z), [0.46, 1.35, 0.38]);
        }
        s.box(end(0.49), [0.18, 0.33, 1.31 * rad]);
      },
      0,
    );
    put(
      root + ".inlay",
      "grate",
      root,
      end(0.44),
      "trim",
      (s) => {
        for (let i = -2; i <= 2; i++) {
          const z = i * rad * 0.26;
          s.box(end(0.31, 1.78, z), [0.27, 0.88 + grain(p, 116 + i) * 0.73, 0.56]);
          s.box(end(0.3, -1.17, z), [0.24, 0.31, 0.83]);
          for (const k of signs) s.box(end(0.47, k * 0.41, z), [0.16, 0.14, 0.21]);
        }
        s.tube(end(0.19, -2.74, -1.61), end(0.19, -2.74, 1.69), 0.17, 0.17, 7);
        s.tube(end(0.24, 2.29, -2.22), end(0.24, 1.78, 2.42), 0.125, 0.125, 7);
      },
      0,
    );
    // Shallow split service trough immediately outboard of the window.
    const left = visor + 0.25,
      right = span - 0.78,
      c = (left + right) / 2;
    put(root + ".slot", "belt", root, at(c, -0.04), "seam", (s) => {
      strip(s, left, right, -0.235, 0.282, 0.094, s.n(4, 2, 1));
    });
    put(
      root + ".pipe",
      "feed",
      root,
      at(c, -0.13),
      "trim",
      (s) => {
        s.tube(at(left + 0.3, -0.13, 0.1), at(right - 0.27, -0.13, 0.1), 0.158, 0.158, 7);
      },
      1,
    );
    // The ventral cheek armour meets the centreline at the ship's true bow.
    // These three distinct planes cannot be replaced by a flat visor rectangle.
    const face = (x: number, y: number, z: number): Vec3 => [
      sign * x,
      y,
      63.34 - (x * 1.58) / (visor + 0.18) + z,
    ];
    // Keep the circular boss at a fixed fraction of the sloped face.
    // Otherwise at full visor width the port-side clasp protrudes in
    // front of the centre ridge, changing the declared ship length.
    const boss = (2.64 * (visor + 0.18)) / 4.6;
    const body = side(sign) + ".face";
    put(body, "nose", root, face(2, -1, 0), "hull", (s) => {
      plate(
        s,
        [
          face(0, -3.34, -3.7),
          face(visor + 0.18, -2.72, -3.7),
          face(visor + 0.18, 0.53, -3.7),
          face(0, -0.4, -3.7),
        ],
        [0, 0, 3.7],
      );
    });
    put(body + ".seal", "boss", body, face(boss, -1.38, 0), "trim", (s) => {
      s.tube(face(boss, -1.4, -0.66), face(boss, -1.4, 0.48), 1.02, 0.8, s.n(20, 12, 8));
    });
    put(
      body + ".boss",
      "cover",
      body,
      face(boss, -1.4, 0.53),
      "cover",
      (s) => {
        s.tube(face(boss, -1.4, 0.44), face(boss, -1.4, 0.57), 0.62, 0.62, 14);
      },
      1,
    );
    put(
      body + ".bar",
      "feed",
      body,
      face(boss, -1.4, 0.61),
      "trim",
      (s) => {
        s.box(face(boss, -1.4, 0.62), [1.11, 0.22, 0.23]);
        for (const k of signs) {
          s.box(face(boss + k * 0.42, -1.43, 0.61), [0.21, 0.62, 0.22]);
          const u = 2.1 + k * 0.88;
          s.tube(face(u, -2.58, 0.1), face(u + 0.11, -2.24, 0.09), 0.162, 0.162, 6);
        }
        s.tube(face(3.16, -0.82, 0.11), face(visor + 0.03, 0.35, 0.08), 0.1, 0.1, 6);
        s.tube(face(0.76, -2.72, 0.045), face(0.76, -0.32, 0.045), 0.072, 0.072, 6);
      },
      0,
    );
    put(body + ".fin", "brow", body, face(2, 0.27, -0.1), "accent", (s) => {
      s.sheet(
        front,
        face(0, -0.4, 0),
        face(visor + 0.18, 0.53, 0),
        [sign * (visor + 0.18), 0.96, 62.13],
        [0, 0.96, 62.13],
      );
    });
  }
  // Face inset is continuous across both halves. Rear wall is real
  // structure; the dark pane is not a simulated view into a cabin.
  const plane = (s: Stock, z: number, w: number, h: number) => {
    plate(
      s,
      [
        [-w + 0.47, 1 - h, z],
        [w - 0.47, 1 - h, z],
        [w, 2.31 + h, z],
        [-w, 2.31 + h, z],
      ],
      [0, 0, 0.16],
    );
  };
  put("surround", "brow", "neck", [0, 1.65, 61.92], "cover", (s) => {
    plane(s, 61.64, visor + 0.19, 0.17);
  });
  put("viewport", "glass", "surround", [0, 1.65, 61.92], "glass", (s) => {
    plane(s, 61.81, visor, 0);
  });
  put("brow", "brow", "surround", [0, 2.5, 62.04], "trim", (s) => {
    s.box([0, 2.53, 61.79], [visor * 2 + 0.54, 0.22, 1.12]);
  });
  put("centre", "lip", "surround", [0, -1.86, 63.27], "cover", (s) => {
    s.box([0, -1.86, 63.21], [0.44, 3.04, 0.26]);
  });
}
