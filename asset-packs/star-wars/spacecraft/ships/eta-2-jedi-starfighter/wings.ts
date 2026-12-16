import type { Vec3 } from "@scenurgy/contracts";
import type { Eta2Controls } from "./parameters";
import { across, add, front, mid, mul, radians, sub, up } from "./surfaces";
import { skin, wellLip } from "./refit/berth";
import type { Put } from "./surfaces";

/** Refit shoulder bearing in drawing metres at 100% wing span. This
 * dimension is shared by both platform and moving leaves, so a silhouette
 * correction cannot strand a hinge outside its own stationary rim. */
export const actisShoulderBeam = 2.232;

/** Each station specifies z, inner X and outer X, before mirroring.
 * @param p - Base plan. @param refit - Reserve the wider physical bay.
 * @returns The kink and the two shoulders are common to every LOD. Only small insets
 * are omitted at distance. A wing is NOT a scaled triangular prism. */
export function wingStations(p: Eta2Controls, refit = false) {
  const b = p.span / 100,
    d = p.forkGap / 100;
  // A full-size transverse cassette changes the sweep of the shoulder.
  // Recess the inner edge inside the bubble, not through the cushions.
  // The Anakin silhouette needs a fuller outboard shoulder and a distinct
  // concave waist before the two small muzzle caps. Nine hand-authored
  // sections preserve the repeated inset topology and existing full-size bay.
  // No source loop or point table was imported.
  if (refit)
    return [
      [-1.965, 0.38, 0.94 * b],
      [-1.56 + p.sweep, 0.54, actisShoulderBeam * b],
      [-0.29 + p.sweep, 0.46, actisShoulderBeam * b],
      [0.25, 0.314 * d, Math.max(1.826, 1.73 * b)],
      [0.53, 0.3 * d, 1.57 * b],
      [0.76, 0.29 * d, 1.30 * b],
      [1.38, 0.285 * d, 1.12 * b],
      [2.03, 0.265 * d, 0.84 * b],
      [2.735, 0.252 * d, 0.69 * b],
    ] as const;
  return [
    [-1.965, 0.38, 1.02 * b],
    [-1.43 + p.sweep, 0.36, 2.14 * b],
    [-0.09 + p.sweep, 0.33, 2.14 * b],
    [0.42, 0.305 * d, 1.62 * b],
    [0.54, 0.3 * d, 1.38 * b],
    [0.72, 0.29 * d, 1.38 * b],
    [1.04, 0.285 * d, 1.25 * b],
    [2.37, 0.265 * d, 0.82 * b],
    [2.735, 0.26 * d, 0.69 * b],
  ] as const;
}
/** @param p - Local section controls. @param z - Signed drawing station.
 * @returns Wing altitude. The forward rails and skin use this exact linear datum. */
export const altitude = (p: Eta2Controls, z: number) =>
  0.824 + ((p.lift - 0.184) * (z + 1.965)) / 4.7;
export const halfDepth = (p: Eta2Controls) => p.depth * 0.00078;
/** @param p - Full recipe. @param side - Port or starboard. @param put - Feature sink.
 * @param refit - Admit the removable shoulder cassette.
 * A small deterministic set of panel cuts separates the broad enamel band
 * from bare alloy. No livery branch chooses between different geometries. */
export function wing(p: Eta2Controls, side: number, put: Put, refit = false) {
  const root = side < 0 ? "port" : "starboard",
    b = p.span / 100,
    t = halfDepth(p);
  const nodes = wingStations(p, refit),
    lip = refit && side < 0 === p.portSocket ? wellLip(p) : undefined;
  const surface = (x: number, z: number, offset = t): Vec3 => [
    x * side,
    altitude(p, z) + offset,
    z,
  ];
  const at = (i: number, f: number, dy = 0): Vec3 => {
    const [z, x0, x1] = nodes[i] ?? nodes[0];
    return surface(x0 + (x1 - x0) * f, z, t + dy);
  };
  const outer = mul(across, side),
    bar = p.stripe / 100;
  const values = [0.77, 0.48, 0.64, 0.81, 0.75, 0.79, 0.59, 0.51, 0.86];
  const colorStart = (i: number) => Math.max(0.04, 0.28 - 0.22 * bar + 0.015 * i);
  const colorStop = (i: number) =>
    Math.max(colorStart(i) + 0.031, Math.min(0.927, (values[i] ?? 0.45) * bar + 0.04));
  // Visually thin knife-edge laminations: the skin turns into a slanted
  // chamfer, then a narrow outer face. The same section endpoints are reused
  // by the dark inset strips, and the wingtip hinge stays on the outer beam.
  const bevel = (p.edgeBevel / 100) * 0.046;
  const upper = (i: number) => at(i, 1, -t * 0.53);
  const lower = (i: number) => at(i, 1, -t * 1.47);

  for (const nose of [false, true]) {
    const id = nose ? root + ".tine" : root;
    const n0 = nose ? 4 : 0,
      n1 = nose ? 8 : 4;
    put(
      id,
      nose ? "fork" : "wing",
      nose ? root : "capsule",
      surface((nose ? 0.62 : 1.2) * b, nose ? 1.66 : -0.56, 0),
      "body",
      (s) => {
        for (let i = n0; i < n1; i++) {
          const j = i + 1;
          const a = at(i, 0),
            b0 = at(i, 1 - bevel),
            c = at(j, 1 - bevel),
            d = at(j, 0);
          const under = (v: Vec3) => sub(v, [0, 2 * t, 0]);
          skin(s, lip, up, a, b0, c, d);
          skin(s, lip, [0, -1, 0], under(a), under(b0), under(c), under(d));
          // Leave a real interval for the dark reveal. An offset decal on
          // the vertical edge becomes a disconnected sliver in silhouette.
          for (const sign of [-1, 1]) {
            const inner = (i: number, h: number) => at(i, 0, (sign * h - 1) * t);
            s.sheet(mul(outer, -1), inner(i, 1), inner(j, 1), inner(j, 0.714), inner(i, 0.714));
          }
          skin(s, lip, up, b0, c, upper(j), upper(i));

          skin(s, lip, [0, -1, 0], under(b0), under(c), lower(j), lower(i));
          if (i === 0) {
            s.sheet([0, 0, -1], a, b0, under(b0), under(a));
            s.sheet([0, 0, -1], b0, upper(i), lower(i), under(b0));
          }
          if (j === 8) {
            s.sheet(front, c, d, under(d), under(c));
            s.sheet(front, c, upper(j), lower(j), under(c));
          }
        }
      },
    );
    put(id + ".enamel", "stripe", id, at(n0 + 1, 0.3), "enamel", (s) => {
      for (let i = n0; i < n1; i++) {
        const j = i + 1;
        for (const sign of [1, -1]) {
          const y = sign === 1 ? 0.003 : -2 * t - 0.003;
          skin(
            s,
            lip,
            mul(up, sign),
            at(i, colorStart(i), y),
            at(i, colorStop(i), y),
            at(j, colorStop(j), y),
            at(j, colorStart(j), y),
          );
        }
      }
    });
    put(id + ".moulding", "rim", id, upper(n0 + 1), "shadow", (s) => {
      for (let i = n0; i < n1; i++) {
        const j = i + 1;
        const edge = (k: number, h: number) => at(k, 1, (h - 1) * t);
        s.sheet(outer, edge(i, 0.47), edge(j, 0.47), edge(j, -0.47), edge(i, -0.47));
        // Break the wide, otherwise flat inner walls into a rail and a
        // shaded reveal. Neither strip is allowed to bridge the fork.
        const gap = (k: number, h: number) => at(k, 0, (h - 1) * t);
        s.sheet(mul(outer, -1), gap(i, 0.714), gap(j, 0.714), gap(j, -0.714), gap(i, -0.714));
      }
      // Wrap the final few centimetres onto both faces of the nose.
      if (nose)
        for (const sign of [1, -1]) {
          const h = sign === 1 ? 0.011 : -2 * t - 0.011;
          s.sheet(
            mul(up, sign),
            at(8, 0.002, h),
            at(8, 1 - bevel, h),
            sub(at(8, 1 - bevel, h), [0, 0, 0.043]),
            sub(at(8, 0.002, h), [0, 0, 0.043]),
          );
        }
    });
    if (p.seams)
      put(
        id + ".clamps",
        "mounting",
        id,
        at(n0 + 1, 0.06),
        "metal",
        (s) => {
          const x = mul(outer, 0.006);
          for (let i = n0; i < n1; i++) {
            const j = i + 1;
            const edge = (u: number, h: number) => {
              const k = at(i, 1, (h - 1) * t),
                l = at(j, 1, (h - 1) * t);
              return add(add(mul(k, 1 - u), mul(l, u)), x);
            };
            for (const u of [0.08, 0.48, 0.87]) {
              const left = edge(u, 0.43),
                right = edge(u + 0.042, 0.43),
                l = edge(u, -0.43),
                r = edge(u + 0.042, -0.43);
              s.sheet(up, left, right, sub(right, x), sub(left, x));
              s.sheet(mul(up, -1), l, r, sub(r, x), sub(l, x));
              s.sheet(
                outer,
                edge(u, 0.43),
                edge(u + 0.042, 0.43),
                edge(u + 0.042, -0.43),
                edge(u, -0.43),
              );
            }
          }
        },
        1,
      );
    if (p.seams)
      put(
        id + ".joints",
        "seam",
        id,
        at(n0 + 1, 0.5),
        "joint",
        (s) => {
          for (let i = n0 + 1; i < n1; i++) {
            const v = at(i, 0.03, 0.006),
              w = at(i, 1 - bevel, 0.006);
            skin(s, lip, up, v, w, add(w, [0, 0, 0.009]), add(v, [0, 0, 0.009]));
          }
          for (let i = n0; i < n1; i++)
            for (const f of [0.055, 0.91])
              skin(
                s,
                lip,
                up,
                at(i, f, 0.005),
                at(i, f + 0.007, 0.005),
                at(i + 1, f + 0.007, 0.005),
                at(i + 1, f, 0.005),
              );
        },
        1,
      );
  }
  // The forward fairing is intentionally interrupted. Each swept cheek
  // carries a nested access panel, cut along its own station interpolation,
  // so a wider gap or narrower tip never leaves a panel hanging in space.
  const sample = (f: number, z: number, h: number) =>
    add(mul(at(6, f, h), 1 - z), mul(at(7, f, h), z));
  if (p.seams) {
    for (const [suffix, coat, left, right, end, height] of [
      ["gasket", "joint", 0.565, 0.912, 0.832, 0.009],
      ["plate", "metal", 0.58, 0.895, 0.804, 0.013],
      ["inlay", "body", 0.64, 0.868, 0.73, 0.016],
    ] as const)
      put(
        root + ".tine." + suffix,
        "panel",
        root + ".tine",
        sample(0.72, 0.46, height),
        coat,
        (s) => {
          s.sheet(
            up,
            sample(left, 0.048, height),
            sample(right, 0.154, height),
            sample(right, end, height),
            sample(left, end - 0.17, height),
          );
        },
        1,
      );
    for (let i = 0; i < 5; i++)
      put(
        root + ".tine.flute" + String(i),
        "vent",
        root + ".tine",
        sample(0.72, 0.215 + i * 0.049, 0.02),
        "joint",
        (s) => {
          const k = 0.19 + i * 0.049;
          s.sheet(
            up,
            sample(0.665, k, 0.019),
            sample(0.826, k + 0.049, 0.019),
            sample(0.826, k + 0.065, 0.019),
            sample(0.665, k + 0.016, 0.019),
          );
        },
        0,
      );
  }
  put(root + ".shoulder", "stripe", root, at(2, 0.69, 0.009), "enamel", (s) => {
    skin(
      s,
      lip,
      up,
      at(1, 0.605, 0.009),
      at(1, 0.877, 0.009),
      at(2, 0.918, 0.009),
      at(2, 0.802, 0.009),
    );
    skin(
      s,
      lip,
      up,
      at(2, 0.802, 0.009),
      at(2, 0.918, 0.009),
      at(3, 0.92, 0.009),
      at(3, 0.88, 0.009),
    );
  });
  put(root + ".flank", "stripe", root, at(1, 0.712, 0.006), "enamel", (s) => {
    s.sheet(up, at(0, 0.122, 0.005), at(0, 0.89, 0.005), at(1, 0.953, 0.005), at(1, 0.533, 0.005));
  });
  // The outer trailing bars are individual paint masks; zero bars means
  // neither geometry nor a hidden semantic placeholder for a bar.
  for (let i = 0; i < p.bands; i++) {
    const z = -1.84 + 0.074 * i + p.sweep * 0.39;
    put(
      root + ".bar" + String(i),
      "stripe",
      root,
      surface(1.013 * b, z),
      "metal",
      (s) => {
        const x0 = 0.922 * b,
          x1 = (1.292 + 0.106 * i) * b;
        s.sheet(
          up,
          surface(x0, z, t + 0.012),
          surface(x1, z + 0.19, t + 0.012),
          surface(x1, z + 0.23, t + 0.012),
          surface(x0, z + 0.04, t + 0.012),
        );
      },
      1,
    );
  }
  // The tines have a dark open strip looking down the gap. Leave the
  // centre completely empty; a single wide collision box would seal it.
  const a = at(3, 0.035, 0.025),
    c = at(8, 0.035, 0.025);
  put(root + ".rail", "seal", root + ".tine", mid(a, c), "shadow", (s) => {
    for (let i = 3; i < 8; i++) {
      const j = i + 1;
      s.sheet(
        up,
        at(i, 0.005, 0.013),
        at(i, 0.155, 0.013),
        at(j, 0.155, 0.013),
        at(j, 0.005, 0.013),
      );
    }
  });
  put(
    root + ".rim",
    "spar",
    root + ".tine",
    mid(a, c),
    "metal",
    (s) => {
      for (let i = 3; i < 8; i++)
        s.tube(
          at(i, 0.073, 0.042),
          sub(at(i + 1, 0.073, 0.042), [0, 0, i === 7 ? 0.009 : 0]),
          0.033,
          0.033,
          s.n(9, 6, 4),
          false,
        );
    },
    1,
  );
  if (p.seams) {
    // Narrow panel latches along the spine are attached in the same local
    // rail frame. Each latch remains independently addressable at close LOD.
    for (const [j, i] of [4, 6, 7].entries()) {
      const v = at(i, 0.073, 0.042);
      put(
        root + ".latch" + String(j),
        "mounting",
        root + ".rim",
        v,
        "joint",
        (s) => {
          s.tube(sub(v, [0, 0, 0.039]), add(v, [0, 0, 0.039]), 0.046, 0.046, s.n(10, 7, 5));
        },
        1,
      );
    }
  }
  // Tall cheek fairings cradle the bubble. Cross-sections narrow at the
  // two ends and stop before the gap to keep the forward window visible.
  const chine = (x: number, y: number, z: number): Vec3 => [side * x, altitude(p, z) + t + y, z];
  const sections = [
    [-1.92, 0.57, 0.06],
    [-1.44, 0.755, 0.307],
    [-0.77, 0.79, 0.095],
    [-0.54, 0.75, 0.174],
    [0.28, 0.51, 0.008],
  ] as const;
  put(root + ".cheek", "spar", root, chine(0.703, 0.115, -0.86), "enamel", (s) => {
    for (let i = 1; i < sections.length; i++) {
      const [z0, x0, h0] = sections[i - 1] ?? sections[0],
        [z1, x1, h1] = sections[i] ?? sections[0];
      const aa = chine(x0, -0.04, z0),
        bb = chine(x1, -0.04, z1),
        cc = chine(x1 - 0.06, h1, z1),
        dd = chine(x0 - 0.06, h0, z0);
      s.sheet(outer, aa, bb, cc, dd);
      s.sheet(up, cc, dd, chine(x0 - 0.18, h0, z0), chine(x1 - 0.18, h1, z1));
      if (!refit)
        s.sheet(
          mul(outer, -1),
          chine(x0 - 0.18, h0, z0),
          chine(x1 - 0.18, h1, z1),
          chine(x1 - 0.18, -0.04, z1),
          chine(x0 - 0.18, -0.04, z0),
        );
    }
  });
  if (refit)
    put(root + ".lining", "panel", root, chine(0.6, 0.115, -0.86), "shadow", (s) => {
      for (let i = 1; i < sections.length; i++) {
        const [z0, x0, h0] = sections[i - 1] ?? sections[0],
          [z1, x1, h1] = sections[i] ?? sections[0];
        s.sheet(
          mul(outer, -1),
          chine(x0 - 0.18, h0, z0),
          chine(x1 - 0.18, h1, z1),
          chine(x1 - 0.18, -0.04, z1),
          chine(x0 - 0.18, -0.04, z0),
        );
      }
    });
  put(
    root + ".vent",
    "vent",
    root,
    surface(0.98 * b, -1.03),
    "shadow",
    (s) => {
      s.sheet(
        up,
        surface(0.83 * b, -1.27, t + 0.013),
        surface(1.225 * b, -1.27, t + 0.013),
        surface(0.83 * b, -0.89, t + 0.013),
      );
    },
    1,
  );
  for (let i = 0; i < 5; i++)
    put(
      root + ".vent.l" + String(i),
      "rib",
      root + ".vent",
      surface((0.87 + 0.067 * i) * b, -1.19),
      "accent",
      (s) => {
        const x = (0.87 + 0.067 * i) * b,
          z = -0.97 - i * 0.053;
        s.sheet(
          up,
          surface(x, -1.245, t + 0.016),
          surface(x + 0.021, -1.245, t + 0.016),
          surface(x + 0.021, z - 0.021, t + 0.016),
          surface(x, z, t + 0.016),
        );
      },
      0,
    );
}
/** @param p - Airframe and pose. @param side - Sign of X. @param sign - Top or bottom.
 * @returns A single hinge frame shared by the radiator mesh and contact proxy.
 * Chord and static opening angle are orthogonal, rather than preset-specific. */
export function foilFrame(p: Eta2Controls, side: number, sign: number) {
  const angle = radians(sign === 1 ? p.upperFoils : p.lowerFoils);
  const a = (side * 2.14 * p.span) / 100,
    z = -0.76 + p.sweep;
  const origin: Vec3 = [a, altitude(p, z) + sign * (halfDepth(p) + 0.048), z];
  const u: Vec3 = [-side * Math.cos(angle), sign * Math.sin(angle), 0];
  const n: Vec3 = [side * Math.sin(angle), sign * Math.cos(angle), 0];
  // The lower leaf must clear the deck even at full opening. Limit only
  // the manufactured chord, not its motion, for unusually deep wings.
  const width = Math.min(
    (0.586 * p.foilWidth) / 100,
    sign > 0 ? 1 : altitude(p, z + 0.45) - halfDepth(p) - 0.076,
  );
  const point = (x: number, v: number, h: number): Vec3 => {
    const offset = add(mul(u, x * width), mul(n, h));
    return add(origin, add(offset, [0, altitude(p, z + v) - altitude(p, z), v]));
  };
  return { origin, point, n, angle, width };
}
/** @param p - Assignment. @param side - Port/starboard. @param sign - Radiator bank.
 * @param put - Feature sink. The outer wing and moving leaf do not share vertices.
 * Rotate all inserts in hinge space, including both borders and the centre spine. */
export function radiator(p: Eta2Controls, side: number, sign: number, put: Put) {
  const root = side < 0 ? "port" : "starboard",
    id = root + (sign === 1 ? ".upper" : ".lower");
  const { point, n, origin } = foilFrame(p, side, sign);
  const out = mul(across, side);
  put(id, "foil", root, point(0.5, 0, 0), "enamel", (s) => {
    const a = point(0.025, -0.58, 0.018),
      b = point(1, -0.4, 0.018),
      c = point(1, 0.445, 0.018),
      d = point(0.025, 0.58, 0.018);
    const f = (v: Vec3) => sub(v, mul(n, 0.036));
    s.sheet(n, a, b, c, d);
    s.sheet(mul(n, -1), f(a), f(b), f(c), f(d));
    s.sheet(mul(front, -1), a, b, f(b), f(a));
    s.sheet(front, c, d, f(d), f(c));
    s.sheet(sub(b, a), b, c, f(c), f(b));
    s.sheet(out, a, d, f(d), f(a));
  });
  put(id + ".fill", "panel", id, point(0.5, 0, 0.02), "accent", (s) => {
    for (const f of [-1, 1])
      s.sheet(
        mul(n, f),
        point(0.12, -0.496, 0.02 * f),
        point(0.914, -0.35, 0.02 * f),
        point(0.914, 0.385, 0.02 * f),
        point(0.12, 0.502, 0.02 * f),
      );
  });
  put(id + ".hinge", "hinge", id, origin, "shadow", (s) => {
    s.tube(point(0, -0.602, 0), point(0, 0.602, 0), 0.043, 0.043, s.n(12, 8, 5));
  });
  for (const h of [-1, 1])
    put(
      id + (h < 0 ? ".aft" : ".fore"),
      "mounting",
      id,
      point(0, h * 0.389, 0),
      "metal",
      (s) => {
        s.tube(
          point(0, h * 0.389 - 0.092, 0),
          point(0, h * 0.389 + 0.092, 0),
          0.054,
          0.054,
          s.n(12, 8, 5),
        );
      },
      1,
    );
  for (let i = 1; i <= 3; i++) {
    const u = i * 0.203 + 0.1;
    put(
      id + ".channel" + String(i),
      "seam",
      id,
      point(u, 0, 0.022),
      "joint",
      (s) => {
        const a = 0.495 - u * 0.177;
        for (const f of [-1, 1])
          s.sheet(
            mul(n, f),
            point(u, -a, 0.023 * f),
            point(u + 0.015, -a, 0.023 * f),
            point(u + 0.015, a, 0.023 * f),
            point(u, a, 0.023 * f),
          );
      },
      1,
    );
  }
}
