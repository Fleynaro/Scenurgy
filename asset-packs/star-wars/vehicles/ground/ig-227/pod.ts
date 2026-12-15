import type { Vec3 } from "@scenurgy/contracts";
import { fore, point, tau, top, type Frame } from "../../../shared/deck-vehicle/skin";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { applique, boss, precision, tube } from "./forms";
import type { Rig } from "./parameters";

/** @param m - Output. @param y - Height above the datum.
 * @param rx - Nominal lateral radius at this height. @param rz - Half-depth.
 * @returns An ellipse sampler, with θ=0 facing the viewer (+Z). */
function orbit(m: Rig, y: number, rx: number, rz: number) {
  return (a: number): Vec3 => [m.p.breadth * rx * Math.sin(a), y, m.p.length * rz * Math.cos(a)];
}
/** @param m - Writer. @param key - Cowl or chin.
 * @param levels - Ascending (Y, X radius, Z radius, finish to next row).
 * @param n - Subdivision count at the stepped lower lip and chin. */
function loft(
  m: Rig,
  key: string,
  levels: readonly (readonly [number, number, number, Paint])[],
  n: number,
) {
  m.partId(key, key);
  for (let i = 0; i < levels.length - 1; i++) {
    const row = levels[i],
      next = levels[i + 1];
    if (!row || !next) throw Error("Incomplete shell profile");
    const base = orbit(m, row[0], row[1], row[2]),
      cap = orbit(m, next[0], next[1], next[2]);
    const dx = row[1] - next[1],
      dz = row[2] - next[2],
      dy = next[0] - row[0];
    for (let j = 0; j < n; j++) {
      const a = (j * tau) / n,
        b = ((j + 1) * tau) / n,
        angle = (a + b) / 2;
      const c = Math.cos(angle),
        s = Math.sin(angle),
        tint = row[3];
      const slope = (dx * s * s + dz * c * c) / dy;
      // Smooth around a latitude using the elliptical gradient, but leave
      // the distinct changes in meridional slope at the rolled shell lips.
      const rx = (row[1] + next[1]) * 0.5 * m.p.breadth,
        rz = (row[2] + next[2]) * 0.5 * m.p.length;
      m.face(tint, [s, slope, c], base(a), base(b), cap(b), cap(a), (p) => [
        p[0] / rx,
        slope,
        p[2] / rz,
      ]);
    }
  }
}
/** @param m - Output. @param n - Azimuth samples, shared by the rim below.
 * One rounded casting begins at the rolled lip. Sample the same analytical
 * XY/Z profile at each LOD; more samples refine the silhouette without changing
 * seams, parts or the shape controls. The vent stripes are material boundaries,
 * not separate flat wedges or fake highlights. */
function cowl(m: Rig, n: number) {
  const height = 2.355;
  // The original rings widened to 0.985 × 0.942 m at the lip. The fitted
  // 0.816 m rise preserves the shoulder profile and rounds off its old flat cap.
  const rise = 0.816 * m.p.dome;
  const x = 0.985 * m.p.breadth;
  const z = 0.942 * m.p.length;
  const shoulder = 0.08;
  // Preserve the reported heights of the visor crest and vent material seams.
  const heights = [0, 0.225, 0.447, 0.638, 0.769, 0.816];
  const angles = heights.map((h) => Math.asin(h / 0.816));
  const cells = Math.max(1, precision(m) - 1);
  // P(b, a) = (x r(b) sin a, Y + rise sin b, z r(b) cos a).
  // The 8% taper trims the ellipse at the shoulders. Differentiate it
  // analytically to avoid a brightness break when crossing a latitude.
  function station(b: number) {
    const s = Math.sin(b),
      c = Math.cos(b);
    const r = b === Math.PI / 2 ? 0 : c * (1 - shoulder * s);
    return {
      y: height + rise * s,
      r,
      // Proportional to ∂P/∂a × ∂P/∂b after dropping the common radius.
      // This remains defined at the pole, where the position collapses.
      meridian: s + shoulder * (c * c - s * s),
      lateral: rise * c,
    };
  }
  for (let i = 0; i < angles.length - 1; i++) {
    const first = angles[i],
      last = angles[i + 1];
    if (first === undefined || last === undefined) throw Error("Broken cowl bands");
    for (let k = 0; k < cells; k++) {
      const a = station(first + (last - first) * (k / cells));
      const b = station(k + 1 === cells ? last : first + (last - first) * ((k + 1) / cells));
      function at(t: typeof a, angle: number): Vec3 {
        return [t.r * x * Math.sin(angle), t.y, t.r * z * Math.cos(angle)];
      }
      function normal(p: Vec3): Vec3 {
        const t = p[1] === a.y ? a : b;
        if (t.r === 0) return [0, 1, 0];
        return [(t.lateral * p[0]) / (x * x * t.r), t.meridian, (t.lateral * p[2]) / (z * z * t.r)];
      }
      for (let j = 0; j < n; j++) {
        const lo = (j * tau) / n,
          hi = ((j + 1) * tau) / n;
        const theta = (lo + hi) / 2;
        const fromNose = Math.min(theta, tau - theta);
        let tint: Paint = "shell";
        if (i === angles.length - 2) {
          m.partId("head.cap", "case");
        } else if (fromNose < 0.184) {
          m.partId("head.crest", "brow");
          tint = "faded";
        } else if (i < 3 && fromNose > 0.84 && fromNose < (i === 0 ? 1.52 : 1.23)) {
          m.partId(theta > Math.PI ? "head.leftVent" : "head.rightVent", "vent");
          tint = "inset";
        } else if (i === 1 && fromNose > 2.55) {
          m.partId("head.backVent", "vent");
          tint = "inset";
        } else m.partId("head", "head");
        const p = at(a, lo),
          q = at(a, hi),
          r = at(b, hi);
        // One triangle per segment at the pole: avoid degenerate quads
        // and a small flat disc with a mismatched normal.
        m.face(tint, normal(p), p, q, r, b.r === 0 ? undefined : at(b, lo), normal);
      }
    }
  }
}
/** @param m - Writer. @param side - Symmetric side of centre bank.
 * @param id - Named relief. A solid decorative lozenge with a grid of
 * fixed bosses and a pair of open top loops; purely exterior ornament. */
function relief(m: Rig, side: number, id: string) {
  const n = precision(m),
    cx = side * (1.06 + (m.p.breadth - 1) * 0.54),
    cy = 3.23 + (m.p.dome - 1) * 0.44;
  m.partId(id, "pod");
  const o: Vec3 = [cx, cy, -0.05],
    h = 0.596;
  tube(m, "detail", [0.55 * side * m.p.breadth, 2.75, 0], [cx, cy, -0.04], 0.18, 0.155, 8 + n);
  const f = fore(o);
  const diamond = [
    [0, -h],
    [h, 0],
    [0, h],
    [-h, 0],
  ] as const;
  applique(m, "strut", f, diamond, 0.103);
  applique(m, "strut", { o: f.o, n: [0, 0, -1], u: f.u, v: f.v }, diamond, 0.075);
  // Stagger the diamonds in depth, preserving all sixteen locations even
  // on the far relief. They are capped, not hollow, and never actuated.
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const localX = 0.171 * (i - j),
        localY = 0.171 * (i + j - 3);
      const z = 0.65 - 0.043 * Math.abs(localX) - 0.08 * Math.abs(localY);
      const frame = fore(point(f, localX, localY));
      m.partId(id + ".stud" + String(4 * i + j), "stud");
      const samples = n === 0 ? 4 : 4 + n;
      if (n === 0) {
        boss(
          m,
          "dark",
          frame,
          [
            [-0.07, 0.082],
            [0.51, 0.076],
          ],
          samples,
        );
        continue;
      }
      // A shallow ridge catches an independent specular line across each row.
      boss(
        m,
        "dark",
        frame,
        [
          [0.075, 0.08],
          [z - 0.17, 0.081],
          [z - 0.09, 0.069],
        ],
        samples,
      );
      boss(
        m,
        "detail",
        frame,
        [
          [z - 0.1, 0.068],
          [z - 0.056, 0.068],
          [z, 0.039],
        ],
        samples,
      );
      boss(
        m,
        "dark",
        { ...frame, n: [0, 0, -1] },
        [
          [0.067, 0.077],
          [0.44, 0.074],
          [0.51, 0.048],
        ],
        samples,
      );
      if (n >= 3) {
        boss(
          m,
          "strut",
          frame,
          [
            [0.2, 0.081],
            [0.23, 0.089],
            [0.25, 0.081],
          ],
          samples,
        );
        boss(
          m,
          "strut",
          { ...frame, n: [0, 0, -1] },
          [
            [0.39, 0.078],
            [0.43, 0.086],
          ],
          samples,
        );
      }
    }
  if (n > 0)
    for (const index of [-1, 1]) {
      m.partId(id + (index > 0 ? ".fore" : ".aft"), "hoop");
      const f = fore([cx, cy + 0.63, -0.05 + index * 0.115]);
      const count = 9 + n;
      for (let i = 0; i < count; i++) {
        const at = (j: number) =>
          point(f, 0.082 * Math.cos((j * tau) / count), 0.082 * Math.sin((j * tau) / count));
        tube(m, "strut", at(i), at(i + 1), 0.02, 0.02, 5, false);
      }
    }
}
/** @param m - Writer. @param y - Lens centre. The raised triangular visor
 * covers the eye bezel and drains into a short triangular chin. The eye
 * is a separate luminous cap, so its live setting never stains the shell. */
function visor(m: Rig, y: number) {
  const { length: l, breadth: w, eye } = m.p,
    n = 12 + precision(m) * 4;
  const nose = 0.955 * l;
  m.partId("head.visor", "mask");
  const f = fore([0, y, nose - 0.17]);
  const topY = 0.275 + 0.04 * m.p.dome;
  applique(
    m,
    "detail",
    f,
    [
      [-0.324 * w, -0.157],
      [0.324 * w, -0.157],
      [0.128, topY * 0.69],
      [0, topY],
      [-0.128, topY * 0.69],
    ],
    0.17,
  );
  m.partId("head.visor.chin", "chin");
  applique(
    m,
    "strut",
    fore([0, y - 0.156, nose - 0.13]),
    [
      [0, -0.45],
      [0.294 * w, 0],
      [-0.294 * w, 0],
    ],
    0.12,
  );
  const axis = fore([0, y, nose]);
  m.partId("head.visor.socket", "collar");
  boss(
    m,
    "dark",
    axis,
    [
      [-0.035, 1.212 * eye],
      [0.038, eye * 1.18],
    ],
    n,
  );
  boss(
    m,
    "trim",
    axis,
    [
      [0.028, eye * 1.16],
      [0.065, eye],
      [0.071, 0.89 * eye],
    ],
    n,
  );
  m.partId("head.visor.eye", "eye");
  boss(
    m,
    "light",
    axis,
    [
      [0.067, 0.862 * eye],
      [0.094, 0.69 * eye],
      [0.105, 0.46 * eye],
    ],
    n,
  );
  if (m.lod !== 2) {
    for (const s of [-1, 1]) {
      const z = nose - 0.144;
      m.partId("head.visor.marker" + (s === 1 ? "R" : "L"), "eye");
      tube(
        m,
        "light",
        [s * 0.164, y + 0.187, z - 0.14],
        [s * 0.164, y + 0.187, z + 0.054],
        0.028,
        0.019,
        8,
      );
    }
    m.partId("head.visor.chin.vent", "grille");
    for (let i = 0; i < 5; i++)
      m.box([0, y - 0.2 - 0.046 * i, nose], [0.206 - 0.02 * i, 0.023, 0.021], "dark");
  }
}
/** @param m - Writer. The ring-centred head sits low, never at axle height.
 * Body levels are in nominal metres. A fixed belt at 2.23 m isolates shell
 * variation from the two arm sockets and small underbody details. */
export function pod(m: Rig) {
  const { length: l, breadth: w, dome: d, vents, shoulders } = m.p,
    n = 12 + precision(m) * 8;
  const h = (height: number) => 2.355 + height * d;
  m.partId("head", "head");
  loft(
    m,
    "head",
    [
      [2.015, 0.69, 0.654, "dark"],
      [2.16, 0.827, 0.766, "strut"],
      [2.254, 0.962, 0.893, "shell"],
      [h(0), 0.985, 0.942, "shell"],
    ],
    n,
  );
  cowl(m, n);
  m.partId("chin", "chin");
  loft(
    m,
    "chin",
    [
      [1.28, 0.375, 0.302, "strut"],
      [1.38, 0.42, 0.376, "shell"],
      [1.423, 0.51, 0.464, "joint"],
      [1.477, 0.516, 0.492, "shell"],
      [1.63, 0.656, 0.591, "strut"],
      [1.683, 0.665, 0.601, "dark"],
      [2.042, 0.682, 0.657, "dark"],
      [2.144, 0.761, 0.703, "dark"],
    ],
    n,
  );
  // Rear and front grilles differ in breadth and pitch, using radial vanes
  // which follow the shell rather than a flat plate floating in front of it.
  for (const sign of [-1, 1]) {
    const prefix = "chin." + (sign < 0 ? "aft" : "front");
    const count = m.lod === 2 ? 6 : vents;
    m.partId(prefix, "grille");
    for (let i = 0; i < count; i++) {
      const a = ((i + 0.5) / count - 0.5) * 1.73;
      const x = Math.sin(a) * 0.643 * w,
        z = sign * Math.cos(a) * 0.622 * l;
      m.partId(prefix + ".slat" + String(i), "grille");
      m.box([x, 1.87, z], [(0.419 * w) / count, 0.361, 0.183 * l], "strut");
    }
  }
  visor(m, h(0.209));
  for (const s of [-1, 1]) {
    const name = s > 0 ? "right" : "left";
    m.partId("chin." + name, "mask");
    const p: Frame = { o: [0.668 * s * w, 1.863, 0.21], u: [0, 0, -s], v: [0, 1, 0], n: [s, 0, 0] };
    applique(
      m,
      "shell",
      p,
      [
        [-0.36, -0.109],
        [0.31, -0.133],
        [0.28, 0.138],
        [-0.087, 0.202],
      ],
      0.193 * w,
    );
    if (shoulders) relief(m, s, "head." + name);
  }
  m.partId("chin.foot", "collar");
  const axis: Frame = { ...top([0, 1.292, 0]), n: [0, -1, 0] };
  boss(
    m,
    "strut",
    axis,
    [
      [0, 0.364 * Math.max(l, w)],
      [0.079, 0.282],
      [0.098, 0.13],
      [0.279, 0.13],
    ],
    n,
  );
  boss(
    m,
    "detail",
    axis,
    [
      [0.23, 0.14],
      [0.26, 0.268],
      [0.324, 0.269],
      [0.381, 0.201],
    ],
    n,
  );
  if (m.lod !== 2) {
    m.partId("chin.foot.fin", "tip");
    for (const s of [-1, 1]) {
      tube(m, "dark", [0.073 * s, 1.055, 0.046], [0.103 * s, 1.011, 0.642], 0.042, 0.027, 7);
      m.box([0.103 * s, 1.014, 0.542], [0.026, 0.274, 0.122], "strut");
    }
  }
}
