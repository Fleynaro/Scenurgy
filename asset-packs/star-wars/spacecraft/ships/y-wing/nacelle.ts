import type { Vec3 } from "@scenurgy/contracts";
import { across, add, front, mul, radians, tau, up } from "../../shared/sheet-metal";
import { block, pipe, type Frame, type Put, type Metal } from "./frame";
import type { YWingControls } from "./parameters";

/** @param m - Selected representation. @param centre - Equator centre.
 * @param r - Circular radius. @param depth - Independent +Z extent.
 * Parametric half ellipsoid with analytical inverse-scale normals. The pole
 * is emitted as a triangle fan, never a collapsed final strip of quads. */
function cap(m: Metal, centre: Vec3, r: number, depth: number) {
  const rows = m.n(8, 5, 3),
    n = m.n(40, 24, 12);
  const sample = (i: number, j: number) => {
    const a = (tau * i) / n,
      b = (Math.PI * 0.5 * j) / rows,
      t = r * Math.cos(b);
    return add(centre, [Math.cos(a) * t, Math.sin(a) * t, Math.sin(b) * depth]);
  };
  const normal = (v: Vec3): Vec3 => [
    (v[0] - centre[0]) / (r * r),
    (v[1] - centre[1]) / (r * r),
    (v[2] - centre[2]) / (depth * depth),
  ];
  for (let i = 0; i < n; i++)
    for (let j = 0; j < rows; j++) {
      const a = sample(i, j),
        b = sample(i + 1, j);
      m.sheet(
        front,
        a,
        b,
        sample(i + 1, j + 1),
        j + 1 === rows ? undefined : sample(i, j + 1),
        normal,
      );
    }
}
/** @param p - Admitted proportions and paint. @param f - Shared frame.
 * @param put - Occurrence cut list. @param d - Reflection sign.
 * Pods share one local polar frame about the +Z axis. Re-clocking a rail
 * changes its entire bracket chain, never the location of the rear hoop. */
export function nacelle(p: YWingControls, f: Frame, put: Put, d: number) {
  const { at, beam } = f,
    id = d < 0 ? "port.pod" : "starboard.pod",
    x = (d * p.span) / 2,
    r = p.radius;
  const centre = (z: number) => at(x, 0, z);
  const polar = (angle: number, z: number, radius = r) =>
    at(x + d * radius * Math.cos(angle), radius * Math.sin(angle), z);
  // The support starts inside the shoulder and terminates at the pod's
  // tangent, with a short embedded overlap to close the two curved seams.
  const width = Math.abs(x) - r + 0.106 - beam,
    middle = d * (beam + width * 0.5),
    root = id + ".wing";
  const arm = at(middle, 0.02, -1.519);
  put(root, "wing", "shoulder", arm, "shell", (m) => {
    m.box(arm, [width, 0.279, 1.686]);
  });
  for (const sign of [-1, 1]) {
    const suffix = sign < 0 ? "bottom" : "top";
    for (const n of [0, 1, 2, 3]) {
      const z = -2.291 + n * 0.494;
      pipe(
        put,
        root + "." + suffix + String(n),
        "conduit",
        root,
        n === 2 ? "copper" : "steel",
        at(d * beam, sign * 0.171 + 0.02, z),
        at(x, sign * 0.171 + 0.02, z),
        n === 0 ? 0.087 : 0.038,
        n === 0 ? 2 : 1,
      );
    }
  }
  for (let i = 0; i < p.hatches; i++) {
    const pos = d * (beam + ((i + 0.5) * width) / p.hatches);
    block(
      put,
      root + ".hatch" + String(i),
      "skin",
      root,
      i % 2 === 0 ? "cast" : "graphite",
      at(pos, 0.173, -1.014),
      [(0.82 * width) / p.hatches, 0.029, 0.306],
      1,
    );
    block(
      put,
      root + ".clip" + String(i),
      "fixture",
      root,
      "steel",
      at(pos, 0.193, -1.011),
      [0.073, 0.018, 0.118],
      0,
    );
  }
  pipe(
    put,
    root + ".bottle",
    "module",
    root,
    "cast",
    at(d * (beam + 0.381), 0.204, -1.543),
    at(d * (beam + 0.381), 0.204, -1.315),
    0.112,
    1,
  );
  // Coincident angular samples guarantee that adjacent rings mate even at
  // the coarsest level. Internal caps are omitted where a solid meets a band.
  const length = (m: Metal) => m.n(40, 24, 12);
  put(id, "pod", root, centre(-0.71), "shell", (m) => {
    m.tube(centre(-2.79), centre(0.62), r, r, length(m), false);
  });
  put(id + ".cuff", "band", id, centre(0.961), "blue", (m) => {
    m.tube(centre(0.62), centre(1.298), r, r, length(m), false);
  });
  put(id + ".paint", "stripe", id, centre(1.37), p.markings ? "accent" : "shell", (m) => {
    m.tube(centre(1.298), centre(1.45), r, r, length(m), false);
  });
  put(id + ".head", "cap", id, centre(1.45 + 0.41 * p.capLength), "ivory", (m) => {
    cap(m, centre(1.45), r, p.capLength);
  });
  // Narrow flutes belong to the near tier. Their coarse silhouette is the
  // continuous sleeve underneath; no generated normal map or painted glint.
  for (let i = 0; i < p.ribCount; i++) {
    const a = 0.613 + (0.679 * (i + 0.5)) / p.ribCount;
    put(
      id + ".rib" + String(i),
      "rib",
      id + ".cuff",
      centre(a),
      "graphite",
      (m) => {
        m.tube(centre(a - 0.006), centre(a + 0.006), r + 0.003, r + 0.003, 40, false);
      },
      0,
    );
  }
  // Curved maintenance covers follow their cylinder, with short radial
  // returns at both ends. Alternate coating IDs, not light or ambient shading.
  for (let i = 0; i < p.hatches; i++) {
    const z = -2.36 + (2.75 * (i + 0.5)) / p.hatches,
      half = 1.124 / p.hatches;
    for (const j of [0, 1]) {
      const a = j * Math.PI * 0.5;
      put(
        id + ".panel" + String(j) + "." + String(i),
        "skin",
        id,
        polar(a, z),
        i % 3 === 1 ? "cast" : "steel",
        (m) => {
          const n = m.n(6, 3, 2),
            w = 0.277;
          for (let q = 0; q < n; q++) {
            const u = a - w + (2 * w * q) / n,
              v = u + (2 * w) / n;
            const path = (t: number, z: number) => polar(t, z, r + 0.023);
            const normal: Vec3 = [d * Math.cos(u), Math.sin(u), 0];
            m.sheet(
              normal,
              path(u, z - half),
              path(v, z - half),
              path(v, z + half),
              path(u, z + half),
            );
            for (const sign of [-1, 1]) {
              const c = z + sign * half;
              m.sheet(
                mul(front, sign),
                polar(u, c, r - 0.025),
                polar(v, c, r - 0.025),
                path(v, c),
                path(u, c),
              );
            }
          }
        },
        1,
      );
    }
  }
  // Dark inset, tapered central outlet and an actual source, not a gradient
  // on the walls. The separate frame at -8 is open along the sight axis.
  put(id + ".rear", "outlet", id, centre(-2.79), "dark", (m) => {
    m.ring(centre(-2.79), up, across, r, 0, length(m));
  });
  put(id + ".nozzle", "outlet", id, centre(-3.168), "cast", (m) => {
    m.tube(centre(-2.79), centre(-3.565), 0.719 * r, 0.446 * r, length(m), false);
  });
  put(id + ".face", "ring", id + ".nozzle", centre(-3.565), "graphite", (m) => {
    m.ring(centre(-3.565), up, across, 0.446 * r, 0.363 * r, length(m));
  });
  put(id + ".drive", "glow", id + ".nozzle", centre(-3.542), "exhaust", (m) => {
    m.ring(centre(-3.542), up, across, 0.371 * r, 0, length(m));
  });
  for (let i = 0; i < 6; i++) {
    const a = (tau * i) / 6;
    const radius = (z: number, t: number) => polar(a, z, r * t);
    put(
      id + ".fin" + String(i),
      "vane",
      id + ".nozzle",
      radius(-3.07, 0.714),
      "steel",
      (m) => {
        const normal: Vec3 = [-d * Math.sin(a), Math.cos(a), 0];
        m.sheet(
          normal,
          radius(-2.782, 0.653),
          radius(-2.782, 0.966),
          radius(-3.354, 0.691),
          radius(-3.354, 0.455),
        );
      },
      1,
    );
  }
  const ring = id + ".hoop",
    rr = (p.ringSize * r) / 100;
  put(ring, "ring", id, centre(-7.742), "shell", (m) => {
    const n = length(m);
    m.tube(centre(-8), centre(-7.51), 0.829 * rr, rr, n, false);
    // The annulus must be open on both sides. Match each bevel exactly;
    // the bore is far enough inside the step to form a visible lip.
    m.ring(centre(-8), up, across, 0.829 * rr, 0.731 * rr, n);
    m.ring(centre(-7.51), across, up, rr, 0.9 * rr, n);
  });
  put(ring + ".liner", "ring", ring, centre(-7.742), "graphite", (m) => {
    const n = length(m);
    for (let i = 0; i < n; i++) {
      const a = (tau * i) / n,
        b = (tau * (i + 1)) / n;
      m.sheet(
        [-d * Math.cos(a), -Math.sin(a), 0],
        polar(a, -8, 0.731 * rr),
        polar(a, -7.51, 0.9 * rr),
        polar(b, -7.51, 0.9 * rr),
        polar(b, -8, 0.731 * rr),
      );
    }
  });
  for (let i = 0; i < p.rails; i++) {
    const a = radians(p.railRoll) + (tau * i) / p.rails,
      n = id + ".rail" + String(i);
    const start = polar(a, 1.455, r + 0.024),
      cuff = polar(a, -2.76, r + 0.024),
      end = polar(a, -7.54, 0.989 * rr);
    pipe(put, n, "rail", id, "steel", start, cuff, 0.043);
    pipe(put, n + ".tail", "rail", n, "steel", cuff, end, 0.041);
    pipe(
      put,
      n + ".foot",
      "ledge",
      n,
      "cast",
      polar(a, -7.479, 0.974 * rr),
      polar(a, -7.92, 0.832 * rr),
      0.067,
      1,
    );
    pipe(
      put,
      n + ".clip",
      "ledge",
      n,
      "graphite",
      polar(a, 0.118, r + 0.023),
      polar(a, 0.342, r + 0.023),
      0.103,
      1,
    );
    pipe(
      put,
      n + ".plate",
      "ledge",
      n,
      "ivory",
      start,
      polar(a, 1.45 + 0.451 * p.capLength, 0.883 * r),
      0.077,
      1,
    );
    if (p.vanes) {
      const from = polar(a, -7.753, 0.785 * rr),
        to = polar(a + Math.PI * 0.32, -7.685, 0.318 * rr);
      pipe(put, n + ".vane", "vane", ring, "steel", from, to, 0.034, 1);
    }
  }
  if (p.vanes)
    put(
      id + ".inner",
      "ring",
      ring,
      centre(-7.685),
      "cast",
      (m) => {
        m.tube(centre(-7.75), centre(-7.68), 0.34 * rr, 0.34 * rr, m.n(20, 12, 8), false);
        m.ring(centre(-7.75), up, across, 0.34 * rr, 0.249 * rr, m.n(20, 12, 8));
        m.ring(centre(-7.68), across, up, 0.34 * rr, 0.249 * rr, m.n(20, 12, 8));
      },
      1,
    );
}
