import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import type { Refinement } from "./refit/controls";
import { pilotDeck } from "./refit/pilot";
import type { Vec3 } from "@scenurgy/contracts";
import type { Eta2Controls } from "./parameters";
import type { Finish, Role } from "./identity";
import { across, add, mul, radians, sub, tau, up } from "./surfaces";
import type { Metal, Put } from "./surfaces";

const hingeZ = -1.645,
  end = 0.044,
  tip = 0.108,
  aperture = 1.168;
const radius = 0.754,
  axis = 1.418,
  centreZ = -1.125;
const axisY = (z: number) => 1.026 - 0.09 * (z - centreZ);
/** @param p - Admitted cockpit proportions and pose.
 * @returns Common parametric skin and hinge. The entire cap rotates about
 * one physical line so seals, centre glass and side panes cannot drift. */
export function canopyFrame(p: Eta2Controls) {
  const h = (0.815 * p.cabinHeight) / 100;
  const point = (angle: number, z: number, lift = 0): Vec3 => {
    const r = Math.sqrt(1 - ((z - centreZ) / axis) ** 2);
    return [(radius * r + lift) * Math.sin(angle), axisY(z) + (h * r + lift) * Math.cos(angle), z];
  };
  const pivot: Vec3 = [0, point(aperture, hingeZ)[1], hingeZ];
  const a = radians(p.canopy),
    c = Math.cos(a),
    s = Math.sin(a);
  const rotate = ([x, y, z]: Vec3): Vec3 => [x, y * c + z * s, z * c - y * s];
  const move = (v: Vec3) => add(pivot, rotate(sub(v, pivot)));
  // The surface is a sheared ellipsoid. Its gradient includes dYaxis/dz;
  // omitting that term creates a highlight discontinuity at the rear joint.
  const normal = ([x, y, z]: Vec3): Vec3 => {
    const ny = (y - axisY(z)) / (h * h);
    return [x / (radius * radius), ny, (z - centreZ) / (axis * axis) + 0.09 * ny];
  };
  const skin = (
    sheets: Metal,
    a0: number,
    a1: number,
    z0: number,
    z1: number,
    na: number,
    nz: number,
    opens = false,
    delta = 0,
  ) => {
    const prep = (x: number, y: number) => {
      const pos = point(a0 + ((a1 - a0) * x) / na, z0 + ((z1 - z0) * y) / nz, delta),
        n = normal(pos);
      return { v: opens ? move(pos) : pos, n: opens ? rotate(n) : n };
    };
    for (let j = 0; j < nz; j++) {
      let a = prep(0, j),
        b = prep(0, j + 1);
      for (let i = 1; i <= na; i++) {
        const d = prep(i, j),
          e = prep(i, j + 1);
        sheets.sheet(a.n, a.v, b.v, e.v, d.v, (v) =>
          v === a.v ? a.n : v === b.v ? b.n : v === e.v ? e.n : d.n,
        );
        a = d;
        b = e;
      }
    }
  };
  return { point, pivot, move, rotate, skin };
}
/** @param p - Film-inspired bubble and separate interior controls.
 * @param quality - Optional near survey of the removable flight deck.
 * @param fit - Models-only pilot hardware; omitted by the archived installation.
 * @param put - Materialize named occurrences. No solid sphere lives under
 * the opening: the pilot seat and forward pane are visible through it. */
export function cockpit(
  p: Eta2Controls,
  put: Put,
  fit?: Refinement,
  quality: GalleryGeometryQuality = "standard",
) {
  const { point, pivot, move, skin } = canopyFrame(p);
  const t = p.frame / 100,
    rail = 0.049 * t,
    side = 0.477,
    back = hingeZ + 0.062 * t,
    fore = end - 0.061 * t;
  // The exterior and its underside stop at the hollow rim. These three
  // regions are disjoint; the fourth (the missing crown) is the moving lid.
  // The compact refit carries a complete second asset. Reinvest the smooth
  // ellipsoid's excess near samples in that resident rather than increasing
  // the triangle budget. Matched lid rails and panes still share stations.
  put("capsule", "shell", undefined, [0, 1.03, centreZ], "body", (s) => {
    const k = s.n(fit ? 24 : 40, fit ? 18 : 24, 12);
    skin(s, aperture, tau - aperture, hingeZ, end, k, s.n(fit ? 8 : 12, fit ? 5 : 7, 3));
    skin(s, 0, tau, end, tip, k, 1);
  });
  put("cowl", "cowling", "capsule", [0, 1.1, -2.025], "body", (s) => {
    skin(
      s,
      0,
      tau,
      -2.537,
      hingeZ,
      s.n(fit ? 30 : 48, fit ? 20 : 28, 14),
      s.n(fit ? 8 : 14, fit ? 6 : 7, 4),
    );
    s.ring([0, axisY(-2.537), -2.538], across, mul(up, -1), 0.086, 0, s.n(24, 14, 8));
  });
  put("cowl.crown", "panel", "cowl", point(0, -1.923), "enamel", (s) => {
    skin(
      s,
      -1.319,
      1.319,
      -2.202,
      hingeZ,
      s.n(fit ? 14 : 20, fit ? 10 : 12, 7),
      s.n(fit ? 5 : 6, 4, 2),
      false,
      0.007,
    );
  });
  if (p.seams)
    for (const [i, z] of [-2.358, -2.209, -1.754].entries())
      put(
        "cowl.joint" + String(i),
        "seam",
        "cowl",
        point(0, z),
        "joint",
        (s) => {
          skin(s, 0, tau, z, z + 0.014, s.n(fit ? 30 : 48, fit ? 20 : 28, 14), 1, false, 0.015);
        },
        1,
      );
  // The gasket follows a discontinuous U-profile around each lateral pane.
  // Treating this as a solid dark patch would conceal the open cockpit.
  put("rim", "rim", "capsule", pivot, "metal", (s) => {
    const nz = s.n(fit ? 10 : 16, fit ? 7 : 8, 4);
    for (const sign of [-1, 1]) {
      skin(s, sign * aperture, sign * (aperture + 0.12 * t), hingeZ, end, 2, nz, false, 0.012);
      for (let i = 0; i < nz; i++) {
        const a = hingeZ + ((end - hingeZ) * i) / nz,
          b = hingeZ + ((end - hingeZ) * (i + 1)) / nz;
        s.sheet(
          up,
          point(sign * aperture, a, 0.012),
          point(sign * aperture, b, 0.012),
          point(sign * aperture, b, -0.054),
          point(sign * aperture, a, -0.054),
        );
      }
    }
  });
  put("lid", "rim", "rim", pivot, "metal", (s) => {
    for (const [z0, z1] of [
      [hingeZ, back],
      [fore, end],
    ] as const) {
      skin(s, -aperture, aperture, z0, z1, s.n(24, 13, 7), 1, true, 0.003);
    }
    for (const k of [-1, 1]) {
      skin(
        s,
        k * (aperture - rail),
        k * aperture,
        back,
        fore,
        1,
        s.n(fit ? 10 : 16, fit ? 7 : 8, 4),
        true,
        0.003,
      );
      skin(
        s,
        k * (side - rail),
        k * (side + rail),
        back,
        fore,
        2,
        s.n(fit ? 10 : 16, fit ? 7 : 8, 4),
        true,
        0.003,
      );
    }
  });
  const panel = (name: string, a: number, b: number) => {
    put("lid." + name, "pane", "lid", move(point((a + b) / 2, (fore + back) / 2)), "glaze", (s) => {
      skin(
        s,
        a,
        b,
        back,
        fore,
        s.n(fit ? 7 : 10, fit ? 5 : 6, 3),
        s.n(fit ? 10 : 16, fit ? 7 : 8, 4),
        true,
        0.003,
      );
    });
  };
  panel("crown", -side + rail, side - rail);
  panel("left", -aperture + rail, -side - rail);
  panel("right", side + rail, aperture - rail);
  // Matched narrow cheeks terminate above the sill. They lift with the
  // glazing as one lid, leaving a clear gap in the open configuration.
  for (const sign of [-1, 1]) {
    put(
      sign < 0 ? "lid.port" : "lid.starboard",
      "seal",
      "lid",
      move(point(sign * (aperture - 0.04), -1)),
      "shadow",
      (s) => {
        skin(
          s,
          sign * (aperture - rail - 0.026),
          sign * (aperture - rail),
          back,
          fore,
          1,
          s.n(fit ? 10 : 16, fit ? 7 : 8, 4),
          true,
          0.006,
        );
        skin(
          s,
          sign * (side + rail),
          sign * (side + rail + 0.014),
          back,
          fore,
          1,
          s.n(fit ? 10 : 16, fit ? 7 : 8, 4),
          true,
          0.006,
        );
      },
      1,
    );
    put(
      sign < 0 ? "rim.port" : "rim.starboard",
      "panel",
      "rim",
      point(sign * 1.514, -0.92),
      "enamel",
      (s) => {
        skin(
          s,
          sign * (aperture + 0.113),
          sign * 1.71,
          hingeZ,
          -0.525,
          s.n(5, 3, 2),
          s.n(fit ? 7 : 10, fit ? 5 : 6, 3),
          false,
          0.016,
        );
      },
    );
  }
  // A separate faceted window faces down the fork. Spokes border the
  // glass but are never merged into a dark opaque "cockpit texture".
  const glass: Vec3 = [0, axisY(tip), tip + 0.002],
    hub = add(glass, [0, 0, 0.009]);
  put("porthole", "viewport", "capsule", glass, "glaze", (s) => {
    s.ring(glass, across, up, 0.361, 0, 32);
  });
  put("porthole.rim", "rim", "porthole", hub, "enamel", (s) => {
    s.ring(hub, across, up, 0.406, 0.306, 32);
    s.ring(hub, across, up, 0.172, 0.141, p.ribs);
  });
  for (let i = 0; i < p.ribs; i++) {
    const a = (tau * i) / p.ribs,
      radial: Vec3 = [Math.sin(a), Math.cos(a), 0];
    const base = add(hub, mul(radial, 0.147)),
      top = add(hub, mul(radial, 0.348));
    put("porthole.r" + String(i), "rib", "porthole", base, "enamel", (s) => {
      s.tube(base, top, 0.014 * t, 0.014 * t, s.n(7, 5, 4), false);
    });
  }
  if (fit) {
    pilotDeck(p, fit, put, quality);
    // The original hull has outward-facing normals only. Build a dark
    // second skin with reversed winding for the pilot-facing surround.
    put(
      "well.liner",
      "panel",
      "well",
      [0, 1.05, -0.78],
      "shadow",
      (s) => {
        const rows = s.n(9, 6, 4),
          columns = s.n(5, 4, 2);
        for (const sign of [-1, 1]) {
          const v = (row: number, column: number) =>
            point(
              sign * (aperture + (0.913 * column) / columns),
              hingeZ + ((end - hingeZ) * row) / rows,
              -0.036,
            );
          for (let i = 0; i < rows; i++)
            for (let j = 0; j < columns; j++) {
              s.sheet([-sign, 0, 0], v(i, j), v(i + 1, j), v(i + 1, j + 1), v(i, j + 1));
            }
        }
      },
      1,
    );
  } else retainedCabin(p, put);
  // Roundels follow the actual capsule radius. A tangential flat disk here
  // would float at the edges of the shoulder when the height changes.
  if (p.insignia)
    for (const sign of [-1, 1]) {
      const root = sign < 0 ? "left.mark" : "right.mark";
      const badge = (
        key: string,
        coat: Finish,
        role: Role,
        r: number,
        d: number,
        segments: number,
        inner = 0,
        turn = 0,
        sweep = tau,
      ) => {
        const at = (t: number, radius: number) =>
          point(
            sign * (0.939 + radius * Math.sin(t) * 1.45),
            -1.94 + radius * Math.cos(t) * 0.9,
            d,
          );
        put(
          root + key,
          role,
          "cowl",
          at(0, 0),
          coat,
          (s) => {
            for (let k = 0; k < segments; k++) {
              const a = turn + (sweep * k) / segments,
                b = turn + (sweep * (k + 1)) / segments;
              const n: Vec3 = [sign, 0.72, -0.45];
              if (inner) s.sheet(n, at(a, r), at(b, r), at(b, inner), at(a, inner));
              else s.sheet(n, at(0, 0), at(a, r), at(b, r));
            }
          },
          key === ".disc" ? 2 : 1,
        );
      };
      badge(".disc", "mark", "badge", 0.151, 0.018, 24);
      badge(".edge", "shadow", "badge", 0.15, 0.024, 24, 0.137);
      badge(".boss", "shadow", "badge", 0.061, 0.025, 8);
      for (let k = 0; k < 8; k++)
        badge(".ray" + String(k), "shadow", "badge", 0.102, 0.026, 1, 0.05, (tau * k) / 8, 0.25);
    }
}

/** @param p - Frozen World recipe. @param put - Original occurrence sink.
 * Kept separate so a Models revision never changes signed carrier geometry. */
function retainedCabin(p: Eta2Controls, put: Put) {
  // Entering the open cockpit reveals an inner lining, not the exterior's
  // backfaces. The vertical cushions stop below the closed upper glass.
  put("well", "well", "capsule", [0, 0.67, -0.77], "shadow", (s) => {
    s.box([0, 0.63, -0.884], [0.76, 0.079, 1.35]);
    s.box([0, 1.02, -1.593], [0.91, 0.93, 0.11]);
    for (const sign of [-1, 1]) s.box([sign * 0.451, 0.844, -0.879], [0.117, 0.44, 1.087]);
    s.box([0, 0.728, -0.228], [0.811, 0.195, 0.126]);
  });
  if (p.upholstery) {
    put("seat", "seat", "well", [0, 0.795, -1.123], "upholstery", (s) => {
      s.box([0, 0.776, -1.049], [0.597, 0.114, 0.581]);
      s.box([0, 1.035, -1.316], [0.597, 0.594, 0.13], -0.168);
    });
    put(
      "seat.head",
      "headrest",
      "seat",
      [0, 1.427, -1.393],
      "upholstery",
      (s) => {
        s.box([0, 1.427, -1.393], [0.44, 0.225, 0.16], -0.168);
      },
      1,
    );
    for (const k of [-1, 1]) {
      const name = k < 0 ? "well.left" : "well.right",
        a: Vec3 = [k * 0.382, 1.022, -0.718];
      put(
        name,
        "console",
        "well",
        a,
        "metal",
        (s) => {
          s.box(a, [0.163, 0.111, 0.725]);
        },
        1,
      );
      if (p.lights)
        for (let i = 0; i < 4; i++) {
          const c: Vec3 = [k * 0.37, 1.084, -0.59 - 0.087 * i];
          put(
            name + ".lamp" + String(i),
            "display",
            name,
            c,
            "lamp",
            (s) => {
              s.box(c, [0.061, 0.013, 0.04]);
            },
            0,
          );
        }
    }
    if (p.seams)
      for (let i = 0; i < 5; i++) {
        const a: Vec3 = [0, 0.9 + i * 0.08, -1.219 - i * 0.0136];
        put(
          "seat.rib" + String(i),
          "rib",
          "seat",
          a,
          "joint",
          (s) => {
            s.box(a, [0.489, 0.014, 0.03]);
          },
          0,
        );
      }
  }
}
