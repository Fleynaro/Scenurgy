import type { Vec3 } from "@scenurgy/contracts";
import { add, mul, front, up, across, tau } from "../../shared/sheet-metal";
import type { XWingControls } from "./parameters";
import type { Foil, Frame } from "./frames";
import type { Finish } from "./identity";
import { slab, type Put } from "./surfaces";

/** @param p - Planform and markings. @param f - Assembly dimensions.
 * @param wing - One of the four reflected hinge frames. @param put - Occurrence sink.
 * The inner edge tucks into the hinge box. Both end chords are independently
 * bevelled: neither a collapsed foil nor a side change reverses its normals. */
export function airfoil(p: XWingControls, f: Frame, wing: Foil, put: Put) {
  const { id, at, u, v, end } = wing;
  // Span fraction t and chord fraction j give a skin chart even when the
  // director changes the rake. The raised decals use this chart as well.
  const skin = (t: number, j: number, q: number) => {
    // The entire forward edge stays behind the inlet wall at z=-1.46,
    // including the least-swept, longest-chord option. A visible intake
    // must not contain a sliver of the wing or its hinge.
    const z = -2.94 - 0.03 * t - p.sweep * t + (j - 0.5) * (2.84 * (1 - t) + p.tipChord * t);
    return at(t * f.reach, q, z);
  };
  const normal = (q: number) => mul(v, q);
  put(id, "foil", "body", skin(0.5, 0.5, 0.075), "hull", (s) => {
    // Trapezoid section; the narrow leading and trailing faces prevent
    // razor-edge silhouettes while giving a highlight to an almost flat fin.
    const outline = [
      [0, 0.048],
      [0.028, 0.018],
      [0.968, 0.018],
      [1, 0.05],
      [1, 0.1],
      [0.968, 0.144],
      [0.028, 0.144],
      [0, 0.1],
    ] as const;
    const ring = outline.map(([j, q]) => [skin(0, j, q), skin(1, j, q)] as const);
    for (let k = 0; k < ring.length; k++) {
      const pair = ring[k],
        next = ring[(k + 1) % ring.length];
      if (!pair || !next) continue;
      const n = add(
        normal(k <= 2 ? -1 : k >= 4 && k <= 6 ? 1 : 0),
        mul(front, k === 0 || k >= 6 ? -1 : k >= 2 && k <= 4 ? 1 : 0),
      );
      s.sheet(n, pair[0], pair[1], next[1], next[0]);
      for (const station of [0, 1] as const)
        s.sheet(
          mul(u, station === 0 ? -1 : 1),
          skin(station, 0.5, 0.078),
          pair[station],
          next[station],
        );
    }
  });
  put(id + ".hinge", "hinge", id, at(0.76, 0.164, -2.79), "plate", (s) => {
    slab(s, at(0.76, 0.164, -2.79), mul(u, 0.78), mul(v, 0.14), mul(front, 1.28));
  });
  // The root blister decreases in height toward the outer edge. A trapezoid
  // instead of a uniform plate keeps the intake ring readable from the side.
  put(id + ".shoulder", "fairing", id, at(1.85, 0.215, -2.57), "hull", (s) => {
    const a = at(1.32, 0.42, -3.91),
      b = at(2.34, 0.176, -3.76),
      c = at(2.34, 0.176, -1.56),
      d = at(1.32, 0.42, -1.53);
    const aa = at(1.32, 0.106, -3.91),
      bb = at(2.34, 0.106, -3.76),
      cc = at(2.34, 0.106, -1.56),
      dd = at(1.32, 0.106, -1.53);
    s.sheet(v, a, b, c, d);
    s.sheet(u, b, c, cc, bb);
    s.sheet(front, c, d, dd, cc);
    s.sheet(mul(front, -1), a, b, bb, aa);
    s.sheet(mul(u, -1), a, d, dd, aa);
  });
  const applique = (
    suffix: string,
    paint: Finish,
    lo: number,
    hi: number,
    a: number,
    b: number,
    h: number,
    through: 0 | 1 | 2,
  ) => {
    put(
      id + "." + suffix,
      paint === "red" ? "band" : "panel",
      id,
      skin((lo + hi) / 2, (a + b) / 2, h),
      paint,
      (s) => {
        s.sheet(
          h < 0.018 ? mul(v, -1) : v,
          skin(lo, a, h),
          skin(lo, b, h),
          skin(hi, b, h),
          skin(hi, a, h),
        );
      },
      through,
    );
  };
  if (p.markings) {
    applique("flash", "red", 0.685, 0.962, 0.492, 0.932, 0.149, 2);
    if (p.bands) {
      const pitch = 0.254 / p.bands;
      for (let i = 0; i < p.bands; i++) {
        const a = 0.705 + i * pitch;
        applique("bar" + String(i), "red", a, a + pitch * 0.56, 0.042, 0.467, 0.149, 1);
      }
    }
    applique("edge", "red", 0.504, 0.674, 0.867, 0.931, 0.149, 1);
  }
  if (p.seams) {
    // The inner face is exposed as the banks separate. Two different
    // inspection wells and nested grilles distinguish it from the painted
    // outer surface. Even the raised inlays stay on their side of the seam.
    for (const [i, lo] of [0.398, 0.746].entries()) {
      const width = i === 0 ? 0.204 : 0.116;
      const tag = "well" + String(i);
      applique(tag + ".frame", "plate", lo - 0.013, lo + width + 0.013, 0.116, 0.866, 0.014, 1);
      applique(tag + ".bay", "rim", lo, lo + width, 0.147, 0.825, 0.011, 1);
      applique(tag + ".pan", "iron", lo + 0.013, lo + width - 0.013, 0.237, 0.766, 0.008, 0);
      for (let k = 0; k < 6; k++) {
        const a = 0.265 + k * 0.083;
        applique(
          tag + ".duct" + String(k),
          "plate",
          lo + 0.018,
          lo + width - 0.018,
          a,
          a + 0.032,
          0.004,
          0,
        );
      }
    }
    applique("innerStripe", "red", 0.685, 0.951, 0.875, 0.936, 0.01, 1);
    // Flush rectangles are local stock colours, never painted-in shadows.
    for (let j = 0; j < 4; j++) {
      const t = 0.48 + j * 0.119;
      applique("joint" + String(j), "iron", t, t + 0.0028, 0.042, 0.95, 0.151, 0);
      applique(
        "patch" + String(j),
        j % 2 === 0 ? "plate" : "hull",
        t + 0.012,
        t + 0.105,
        0.14,
        0.393,
        0.15,
        1,
      );
      applique("latch" + String(j), "rim", t + 0.027, t + 0.038, 0.19, 0.245, 0.154, 0);
    }
    applique("hatch", "plate", 0.513, 0.665, 0.508, 0.82, 0.149, 1);
    for (let i = 0; i < 5; i++) {
      const t = 0.528 + i * 0.024;
      applique("port" + String(i), "rim", t, t + 0.01, 0.551, 0.714, 0.155, 0);
    }
    for (let i = 0; i < 3; i++) {
      const z = -3.45 + 0.245 * i;
      put(
        id + ".stiffener" + String(i),
        "rib",
        id,
        at(2, 0.28, z),
        "plate",
        (s) => {
          const a = at(1.675, 0.351, z),
            b = at(2.318, 0.19, z);
          s.tube(a, b, 0.035, 0.024, 6);
        },
        1,
      );
    }
  }
  // The fixture is outside the sheet: q stays strictly positive even when
  // folded. It moves in the exact same rotated frame as the wing and pod.
  put(id + ".tip", "pylon", id, end(-3), "iron", (s) => {
    s.tube(end(-4.21), end(-3.44), 0.127, 0.17, s.n(16, 10, 6));
    s.tube(end(-3.49), end(-1.92), 0.179, 0.182, s.n(18, 12, 7));
  });
  put(
    id + ".cuff",
    "rib",
    id + ".tip",
    end(-2.79),
    "plate",
    (s) => {
      for (const z of [-3.91, -3.42, -2.12, -1.94])
        s.tube(end(z), end(z + 0.074), 0.192, 0.192, s.n(14, 8, 6), false);
    },
    1,
  );
  if (!p.spires) return;
  put(id + ".extension", "extension", id + ".tip", end(0.224), "plate", (s) => {
    s.tube(end(-1.94), end(-0.16), 0.083, 0.076, s.n(12, 8, 6));
    s.tube(end(-0.167), end(2.24), 0.044, 0.041, s.n(10, 7, 5));
    s.tube(end(2.22), end(3), 0.022, 0.017, s.n(8, 6, 4));
  });
  put(
    id + ".rings",
    "rib",
    id + ".extension",
    end(-1.15),
    "rim",
    (s) => {
      for (let i = 0; i < 5; i++) {
        const z = -1.78 + i * 0.279;
        s.tube(end(z), end(z + 0.116), 0.085, 0.085, s.n(12, 8, 5), false);
      }
      for (const z of [2.06, 2.19]) s.tube(end(z), end(z + 0.106), 0.119, 0.112, s.n(14, 9, 6));
    },
    1,
  );
  put(
    id + ".vane",
    "vane",
    id + ".extension",
    end(2.354),
    "plate",
    (s) => {
      // The shallow crescent is open toward the outboard side. Reflecting
      // both basis vectors may flip handedness; supply explicit face hints.
      const count = s.n(12, 7, 5);
      const edge = (i: number, r: number, z: number) => {
        const a = (i / count - 0.5) * Math.PI * 0.89;
        return add(end(z), add(mul(u, 0.171 - r * Math.cos(a)), mul(v, r * Math.sin(a))));
      };
      for (let j = 0; j < count; j++) {
        const a = edge(j, 0.216, 2.42),
          b = edge(j + 1, 0.216, 2.42),
          c = edge(j + 1, 0.143, 2.278),
          d = edge(j, 0.143, 2.278);
        s.sheet(front, a, b, c, d);
        s.sheet(mul(front, -1), a, b, c, d);
      }
    },
    1,
  );
}

/** @param p - Intake radius, plating and exhaust detail. @param wing - One articulated frame.
 * @param put - Occurrence sink. Radius multipliers follow the same centreline;
 * the inlet is an actual open bell with a deep, recessed back wall. */
export function engine(p: XWingControls, wing: Foil, put: Put) {
  const { pod, u, v, id: wingId } = wing,
    id = wingId + ".pod",
    r = p.engineRadius;

  put(id, "pod", wingId, pod(-2.32), "hull", (s) => {
    const n = s.n(32, 18, 10);
    s.tube(pod(-3.56), pod(-1.139), r * 0.904, r, n, false);
    s.ring(pod(-3.56), across, mul(up, -1), r * 0.904, r * 0.42, n);
  });
  put(id + ".lip", "intake", id, pod(-1.135), "plate", (s) => {
    const n = s.n(32, 18, 10);
    s.tube(pod(-1.25), pod(-1.095), r * 1.012, r * 0.985, n, false);
    s.ring(pod(-1.095), across, up, r * 0.985, r * 0.884, n);
  });
  put(id + ".throat", "duct", id, pod(-1.34), "black", (s) => {
    const n = s.n(32, 18, 10);
    const radial = (i: number) => [Math.cos((tau * i) / n), Math.sin((tau * i) / n), 0] as Vec3;
    const at = (i: number, z: number, d: number) => add(pod(z), mul(radial(i), d * r));
    for (let j = 0; j < n; j++)
      s.sheet(
        mul(radial(j), -1),
        at(j, -1.095, 0.884),
        at(j + 1, -1.095, 0.884),
        at(j + 1, -1.46, 0.794),
        at(j, -1.46, 0.794),
      );
    s.ring(pod(-1.46), across, up, r * 0.794, 0, n);
  });
  put(id + ".hub", "rotor", id, pod(-1.26), "iron", (s) => {
    s.tube(pod(-1.47), pod(-1.115), r * 0.41, r * 0.105, s.n(20, 12, 7));
    if (s.level === 0)
      for (let i = 0; i < 4; i++) {
        const z = -1.426 + i * 0.061,
          rad = r * (0.397 - i * 0.055);
        s.tube(pod(z), pod(z + 0.019), rad, rad, 16);
      }
  });
  put(id + ".grille", "grille", id, pod(-1.157), "rim", (s) => {
    slab(s, pod(-1.157), mul(u, r * 0.89), mul(v, 0.018), mul(front, 0.041));
    slab(s, add(pod(-1.157), mul(v, r * 0.46)), mul(u, 0.017), mul(v, r * 0.44), mul(front, 0.04));
  });
  put(id + ".stripe", "band", id, pod(-1.35), "red", (s) => {
    s.tube(pod(-1.429), pod(-1.314), r * 1.005, r * 1.01, s.n(32, 18, 10), false);
  });
  put(id + ".rear", "tube", id, pod(-4.85), "iron", (s) => {
    const n = s.n(24, 14, 8);
    s.tube(pod(-5.996), pod(-3.51), r * 0.527, r * 0.597, n);
    s.tube(pod(-6.25), pod(-5.581), r * 0.61, r * 0.665, n, false);
    s.ring(pod(-6.25), across, mul(up, -1), r * 0.61, r * 0.476, n);
  });
  put(id + ".recess", "exhaust", id, pod(-6.21), "black", (s) => {
    s.ring(pod(-6.243), across, mul(up, -1), r * 0.49, 0, s.n(24, 14, 8));
  });
  put(id + ".light", "emitter", id, pod(-6.246), "glow", (s) => {
    const n = s.n(24, 14, 8);
    s.ring(pod(-6.246), across, mul(up, -1), r * 0.433, r * 0.358, n);
    s.ring(pod(-6.246), across, mul(up, -1), r * 0.324, r * 0.205, n);
    s.ring(pod(-6.246), across, mul(up, -1), r * 0.145, 0, n);
  });
  put(
    id + ".retainers",
    "rib",
    id,
    pod(-4.6),
    "plate",
    (s) => {
      for (const [z, k, width] of [
        [-3.55, 0.928, 0.12],
        [-2.175, 0.987, 0.053],
        [-5.852, 0.668, 0.109],
        [-4.758, 0.619, 0.119],
        [-4.11, 0.613, 0.08],
      ] as const)
        s.tube(pod(z), pod(z + width), r * k, r * k, s.n(28, 16, 9), false);
    },
    1,
  );
  if (p.seams) {
    put(
      id + ".sleeve",
      "rib",
      id,
      pod(-1.618),
      "plate",
      (s) => {
        for (let k = 0; k < 8; k++) {
          const z = -1.83 + k * 0.047,
            ring = r * (0.986 + k * 0.0023);
          s.tube(pod(z), pod(z + 0.019), ring, ring, 24, false);
        }
      },
      0,
    );
    // Each high-detail barrel uses one rib group rather than a draw per ring.
    put(
      id + ".ribs",
      "rib",
      id,
      pod(-4.879),
      "black",
      (s) => {
        for (let i = 0; i < p.engineRibs; i++) {
          const z = -5.55 + (1.85 * i) / p.engineRibs;
          s.tube(pod(z), pod(z + 0.048), r * 0.602, r * 0.602, 20, false);
        }
      },
      0,
    );
    for (let i = 0; i < 8; i++) {
      const a = (tau * i) / 8,
        n = add(mul(u, Math.cos(a)), mul(v, Math.sin(a)));
      const offset = (z: number, d: number) => add(pod(z), mul(n, r * d));
      put(
        id + ".line" + String(i),
        "duct",
        id,
        offset(-4.64, 0.61),
        "rim",
        (s) => {
          s.tube(offset(-5.53, 0.598), offset(-3.76, 0.62), 0.025, 0.025, 6);
        },
        0,
      );
      put(
        id + ".plate" + String(i),
        "panel",
        id,
        offset(-2.64, 0.95),
        i % 4 === 2 ? "plate" : "hull",
        (s) => {
          const panel = (z: number, d: number, t: number) =>
            add(pod(z), add(mul(u, r * d * Math.cos(a + t)), mul(v, r * d * Math.sin(a + t))));
          s.sheet(
            n,
            panel(-3.305, 0.924, -0.173),
            panel(-3.305, 0.924, 0.173),
            panel(-2.253, 0.973, 0.173),
            panel(-2.253, 0.973, -0.173),
          );
        },
        0,
      );
    }
  }
}
