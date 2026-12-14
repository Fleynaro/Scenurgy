import type { Vec3 } from "@scenurgy/contracts";
import { across, front, up, mul, add } from "../../shared/sheet-metal";
import type { LucrehulkControls as P } from "./parameters";
import { sides, type Frame, type Put } from "./drawing";

/** @param p - Controls. @param f - Arm station and shared drawing.
 * @param put - Construction sink. A fixed truss remains in the inner wall
 * and a second sleeve telescopes into it before the sphere descends. */
export function stern(p: P, f: Frame, put: Put) {
  const aft = mul(front, -1),
    z = (s: number) => mul(aft, s),
    r = p.sockets * 0.235;
  put("arm", "arm", "carrier", z(f.arm), "plate", (s) => {
    s.tube(z(f.arm), z(p.inner + 14), r, r + 9, s.n(20, 12, 8), false);
  });
  put("arm.seat", "lip", "arm", z(f.arm), "nickel", (s) => {
    s.tube(z(f.arm), z(f.arm + 5), r + 3, r + 3, s.n(22, 12, 8));
  });
  put("arm.sleeve", "lock", "arm", z(p.inner), "rim", (s) => {
    s.tube(z(p.inner - 22), z(p.inner + 54), r + 11, r + 21, s.n(18, 10, 7));
  });
  for (let i = 0; i < 3; i++) {
    const u = f.arm + ((p.inner - f.arm) * (i + 0.39)) / 3,
      radius = r + 3 * (i + 1);
    put(
      "arm.rib" + String(i),
      "lip",
      "arm",
      z(u),
      "joint",
      (s) => {
        s.tube(z(u), z(u + 3), radius, radius, s.n(18, 12, 7));
      },
      1,
    );
  }
  // A bevel on the top and bottom of the transom carries the centre
  // nacelle without flattening the rest of the ring into a square box.
  put("stern", "aft", "carrier", z(423), "plate", (s) => {
    const contour = [
      [p.inner - 6, 47, 36],
      [p.inner + 57, 67, f.h + 13],
      [416, 124, f.h + 11],
      [507, 123, 54],
    ] as const;
    for (const [lower, higher] of [
      [0, 1],
      [1, 2],
      [2, 3],
    ] as const) {
      const [a, x, h] = contour[lower],
        [b, w, v] = contour[higher];
      for (const k of sides) {
        s.sheet(mul(up, k), [-x, h * k, -a], [x, h * k, -a], [w, v * k, -b], [-w, v * k, -b]);
        s.sheet(mul(across, k), [x * k, h, -a], [x * k, -h, -a], [w * k, -v, -b], [w * k, v, -b]);
      }
    }
    s.sheet(aft, [-123, -54, -507], [-123, 54, -507], [123, 54, -507], [123, -54, -507]);
    s.sheet(
      front,
      [-47, -36, 6 - p.inner],
      [-47, 36, 6 - p.inner],
      [47, 36, 6 - p.inner],
      [47, -36, 6 - p.inner],
    );
  });
  put("stern.trunk", "duct", "stern", z(406), "rim", (s) => {
    s.box([0, f.h + 7, -396], [33, 15, 142]);
  });
  for (const sign of sides) {
    const id = sign > 0 ? "stern.right" : "stern.left";
    put(id, "rib", "stern", [sign * 47, 0, -429], "shell", (s) => {
      s.box([sign * 47, f.h + 9, -400], [28, 15, 122]);
      for (const k of sides) s.box([sign * 88, k * (f.h + 7), -434], [25, 17, 76]);
    });
    // The two transverse runs sit in the dorsal plinth, not floating
    // above the tapered transom. Recessed louvres thin out at mid LOD.
    put(
      id + ".vents",
      "vanes",
      id,
      [sign * 47, f.h + 17, -420],
      "graphite",
      (s) => {
        for (let j = 0; j < s.n(11, 5, 3); j++)
          s.box([sign * 47, f.h + 16.5, -434 + 3 * j], [18, 0.34, 1.75]);
        for (let j = 0; j < 4; j++) s.box([sign * 88, f.h + 15.4, -457 + 9 * j], [22, 1, 5]);
      },
      1,
    );
    put(
      id + ".pipe",
      "duct",
      id,
      [sign * 22, f.h + 14, -400],
      "nickel",
      (s) => {
        s.tube([sign * 24, f.h + 13, -351], [sign * 24, f.h + 13, -434], 3.8, 3.8, s.n(10, 6, 5));
      },
      1,
    );
    if (p.towers)
      for (let i = 0; i < 4; i++) {
        const x = sign * (32 + (i % 2) * 23),
          b = 340 + i * 31,
          y = f.h + 4,
          h = 54 + (i % 3) * 26;
        const name = id + ".spire" + String(i),
          root: Vec3 = [x, y, b * -1];
        put(name, "spire", id, root, "rim", (s) => {
          s.tube(root, add(root, mul(up, h * 0.67)), 7, 3.4, s.n(9, 6, 5));
        });
        put(name + ".needle", "aerial", name, root, "light", (s) => {
          s.tube(add(root, mul(up, h * 0.54)), add(root, mul(up, h)), 3.4, 1.8, s.n(8, 5, 4));
        });
      }
  }
  for (let j = -1; j <= 1; j++) {
    const x = 79 * j,
      id = j === 0 ? "drive" : j < 0 ? "port.drive" : "starboard.drive",
      q = 0.314 * p.driveSize;
    const point = (u: number): Vec3 => [x, 0, -u];
    put(id, "engine", "stern", point(526), "graphite", (s) => {
      s.tube(point(498), point(527), q * 1.08, q, s.n(24, 12, 8));
      s.tube(point(527), point(563), q, q * 1.047, s.n(24, 12, 8), false);
      // The open tube only carries the outside. An inward-facing conical
      // liner meets the recessed luminous disk behind its physical lip.
      const n = s.n(24, 12, 8);
      for (let i = 0; i < n; i++) {
        const a = (i * Math.PI * 2) / n,
          b = ((i + 1) * Math.PI * 2) / n;
        const v = (a: number, u: number, r: number): Vec3 => [
          x + Math.cos(a) * r,
          Math.sin(a) * r,
          -u,
        ];
        s.sheet(
          aft,
          v(a, 543, q * 0.65),
          v(b, 543, q * 0.65),
          v(b, 563, q * 0.86),
          v(a, 563, q * 0.86),
        );
      }
    });
    put(id + ".rim", "lip", id, point(563), "nickel", (s) => {
      s.ring(point(563), up, across, q * 1.047, q * 0.86, s.n(24, 12, 8));
    });
    put(id + ".disk", "lens", id, point(543), "glow", (s) => {
      s.ring(point(543), up, across, q * 0.65, 0, s.n(24, 12, 8));
    });
    put(id + ".hub", "joint", id, point(543), "rim", (s) => {
      s.tube(point(542), point(551), q * 0.21, q * 0.16, s.n(14, 7, 5));
    });
    put(
      id + ".bands",
      "vanes",
      id,
      point(540),
      "rim",
      (s) => {
        for (const u of [512, 523, 535, 552])
          s.tube(point(u), point(u + 4), q * 1.093, q * 1.093, s.n(18, 10, 6), false);
      },
      1,
    );
  }
}
