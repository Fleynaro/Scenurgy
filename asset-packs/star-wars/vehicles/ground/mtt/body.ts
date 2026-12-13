import { side, fore, shift, top, type Frame } from "../../../shared/deck-vehicle/skin";
import { stand } from "../../../shared/deck-vehicle/stand";
import { casing, grille, panel, type Kit, type Rib } from "./sections";

/** @param m - Current nominal hull. Wrapped upper cab above a much
 * lower, broad cargo spine. One continuous dark service band lines up
 * across both housings without relying on UV seams or texture files. */
export function body(m: Kit) {
  const { p } = m,
    H = p.standHeight;
  const a = p.seamZ - p.seamWidth / 2,
    b = p.seamZ + p.seamWidth / 2;
  m.partId("hull", "shell");
  casing(
    m,
    [
      [-17.89, 2.42, 1.07, 3.84],
      [-17.16, 3.42, 0.73, 4.74],
      [-15.4, 3.78, 0.48, 5.37],
      [-8, 3.78, 0.48, 5.57],
      [-1, 3.78, 0.48, 5.74],
      [0.5, 3.8, 0.47, 6.11],
      [7.2, 3.8, 0.48, 6.24],
      [9.92, 3.73, 0.49, 5.82],
      [12.43, 3.32, 0.52, 4.94],
      [15.61, 2.66, 0.53, 1.91],
      [16.46, 2.22, 0.57, 1.17],
    ],
    (i) => (i < 2 ? "detail" : "shell"),
    0.33,
    m.lod === 0 ? 20 : 12,
  );
  m.box([0, H + 2.93, -4.52], [7.27, 4.92, 25.38], null, true);
  m.box([0, H + 2.46, 10.32], [6.56, 3.94, 5.06], null, true);
  m.box([0, H + 1.37, 14.15], [4.64, 1.75, 4.3], null, true);
  m.partId("hull.undercroft", "undercroft");
  casing(
    m,
    [
      [-16.32, 2.76, 0.29, 1.32],
      [-13, 3.58, 0.216, 1.37],
      [7.94, 3.58, 0.216, 1.37],
      [14.91, 2.84, 0.23, 1.31],
      [16, 2.24, 0.32, 1.16],
    ],
    "inset",
    0.33,
    12,
  );
  m.box([0, H + 0.51, -0.73], [6.04, 0.57, 29.8], null, true);
  m.partId("tower", "brow");
  const ribs: Rib[] = [
    [-2.18, 3.51, 3.65, 5.82],
    [1.86, 3.82, 3.52, 8.34],
    [2.63, 3.82, 3.51, 8.46],
    [a - 0.11, 3.82, 3.51, 8.46],
    [a, 3.855, 3.49, 8.48],
    [b, 3.855, 3.49, 8.48],
    [b + 0.09, 3.82, 3.51, 8.46],
    [9.33, 3.82, 3.51, 8.46],
    [10.36, 3.67, 3.49, 8.18],
    [11.78, 3.19, 3.49, 7.38],
    [12.63, 2.86, 3.44, 7.05],
  ];
  casing(
    m,
    ribs,
    (i) => (i === 5 ? "trim" : i === 4 || i === 6 ? "strut" : "shell"),
    0.3,
    m.lod === 0 ? 24 : 12,
  );
  m.box([0, H + 6.12, 5.33], [7.38, 4.18, 10.2], null, true);
  const w = p.crestWidth / 2,
    e = p.crestHeight,
    t = 8.277 + e,
    front = p.crestFore,
    rear = p.crestAft;
  const run = front - rear;
  m.partId("tower.crest", "bridge");
  casing(
    m,
    [
      [rear, w * 0.75, 7.82, 8.28 + 0.71 * e],
      [rear + run * 0.125, w * 0.947, 7.79, 8.26 + 0.94 * e],
      [rear + run * 0.23, w, 7.75, t],
      [rear + run * 0.78, w, 7.75, t],
      [front - 0.43, w * 0.91, 7.82, t - 0.21],
      [front - 0.088, w * 0.741, 8.01, t - 0.49],
      [front, w * 0.54, 8.09, t - 0.79],
    ],
    (i) => (i <= 1 ? "trim" : "shell"),
    p.crestRound,
  );
  m.box([0, H + (7.79 + t) / 2, (front + rear) / 2], [w * 1.86, t - 7.79, run * 0.92], null, true);
  const band = Math.max(a, rear + run * 0.236),
    end = Math.max(b, band + 0.512);
  m.partId("tower.crest.band", "rib");
  casing(
    m,
    [
      [band, w + 0.031, 7.74, t + 0.023],
      [end, w + 0.031, 7.74, t + 0.023],
    ],
    "trim",
    p.crestRound,
  );
  // The service strap is a raised strip. Reserve its 23 mm in the declared
  // envelope by keeping the basic crown just below the authored roof datum.
  if (m.lod !== 2) {
    for (const [i, z] of [band - 0.046, end + 0.046].entries()) {
      m.partId("tower.crest.cinch." + String(i), "seam");
      casing(
        m,
        [
          [z - 0.029, w + 0.034, 7.74, t + 0.023],
          [z + 0.029, w + 0.034, 7.74, t + 0.023],
        ],
        "strut",
        p.crestRound,
      );
    }
  }
  for (const k of [-1, 1]) {
    const id = k < 0 ? "port" : "starboard";
    // Four visible service wells in a row and two small red panes underneath
    // are independently readable on the reference port and starboard views.
    m.partId(id, "shield");
    const f = side([k * 3.845, H, 0], k);
    m.box([k * 3.805, H + 5.676, 8.009], [0.096, 2.37, 3.65], "detail");
    for (let i = 0; i < p.sensorCount; i++) {
      m.partId(id + ".upper." + String(i), "porthole");
      const slot = shift(f, 9.38 - ((i + 0.5) * 2.5) / p.sensorCount, 6.59, 0.036);
      const r = Math.min(0.174, 1.01 / p.sensorCount);
      m.disc("strut", slot, r + 0.034, 0.007, m.sides / 2);
      m.disc("joint", slot, r, 0.018, m.sides / 2);
      if (m.lod === 0) m.disc("inset", slot, 0.77 * r, 0.021, 12);
    }
    for (let i = 0; i < p.lightCount; i++) {
      const origin = shift(f, 9.61 - ((i + 0.5) * 2.44) / p.lightCount, 5.742, 0.031);
      m.partId(id + ".signal." + String(i), "eye");
      panel(m, origin, 1.969 / p.lightCount, 0.815, 0.032, "light");
    }
    const count = p.sideRows * p.sideColumns;
    const field = side([k * 3.957, H + 3.121, 6.29], k);
    m.partId(id + ".intake", "grille");
    m.box([k * 3.817, H + 3.121, 6.29], [0.276, 2.22, 2.05], "detail");
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / p.sideColumns),
        col = i % p.sideColumns;
      const x = ((col + 0.5) / p.sideColumns - 0.5) * 1.78,
        y = ((row + 0.5) / p.sideRows - 0.5) * 1.94;
      const r = 0.519 / Math.max(p.sideColumns, p.sideRows);
      const cover = shift(field, x, y);
      m.partId(id + ".intake." + String(i), "porthole");
      m.disc("joint", cover, r, 0.016, m.lod === 0 ? 12 : 6);
      if (m.lod < 2)
        m.ring("strut", cover, [r * 1.17, r * 1.17, 0.001], [r, r, 0.018], m.lod === 0 ? 12 : 6);
    }
    grille(
      m,
      id + ".strap",
      k * 3.868,
      k,
      p.seamZ,
      5.74,
      p.seamWidth * 0.812,
      3.34,
      m.lod === 2 ? 2 : 8,
    );
    for (const [j, z] of [-11.08, 4.6, 12.3].entries()) {
      stand(m, id + ".runner." + String(j), k * 1.92, z, 1.24, 2.78, 0.327);
    }
  }
}

/** @param m - Vehicle with complete spine. Broad angled skirts enclose
 * the rear half only. The cut-back trailing corners reveal the underbody;
 * the forward point tapers toward the exposed service panels. */
export function skirts(m: Kit) {
  const { p } = m,
    H = p.standHeight,
    h = p.skirtRise;
  for (const k of [-1, 1]) {
    const id = (k < 0 ? "port" : "starboard") + ".skirt";
    const tip = p.skirtEnd;
    const rib = (z: number, x: number, bot: number, t: number, inward: number): Rib => [
      z,
      (x - inward) / 2,
      bot,
      t,
      (k * (x + inward)) / 2,
    ];
    m.partId(id, "skirt");
    casing(
      m,
      [
        rib(-17.48, 6.54, 0.39, 2.36, 2.47),
        rib(-16.5, 7.15, 0.19, h - 0.209, 2.74),
        rib(-15.68, 7.15, 0.19, h, 2.69),
        rib(-8.59, 7.15, 0.19, h, 2.61),
        rib(-7.18, 6.71, 0.68, h - 0.125, 2.6),
        rib(-5.35, 4.64 + p.skirtSplay * 1.49, 0.87, h - 0.46, 2.54),
        rib(tip, 3.99 + 0.926 * p.skirtSplay, 1.11, 1.96, 2.55),
      ],
      (i) => (i === 1 || i === 4 ? "detail" : "shell"),
      0.263,
      m.lod === 0 ? 24 : m.lod === 1 ? 16 : 8,
    );
    m.box([k * 5.17, H + (h + 0.21) / 2, -12.39], [3.94, h - 0.21, 8.2], null, true);
    m.box([k * 4.11, H + 1.8, (tip - 8.4) / 2], [2.09, 1.34, tip + 8.4], null, true);
    stand(m, id + ".foot", k * 5.42, -12.1, 1.24, 3.66, 0.236);
    const sideWall = side([k * 7.171, H + h * 0.49, -12.28], k);
    m.partId(id + ".replaceable", "panel");
    // Back the stamped insert all the way to the casing and retain its
    // narrow rim at far LOD: it sets the measured maximum beam.
    m.box([k * 7.11, H + h * 0.49, -12.28], [0.126, h * 0.611, 4.71], "inset");
    m.patch("strut", shift(sideWall, 0, h * 0.28), 4.64, 0.027, 0.029);
    if (m.lod < 2) {
      panel(m, sideWall, 4.63, h * 0.59, 0.022, "detail");
      for (const d of [-1, 1]) {
        m.patch("inset", shift(sideWall, d * 3, 0.014), 0.052, h * 0.759, 0.016);
        m.patch("strut", shift(sideWall, d * 2.38, 0), 0.032, h * 0.534, 0.026);
      }
      const roof = top([k * 5.03, H + h, -12.099]);
      m.patch("detail", roof, 2.51, 6.51, 0.009);
      for (let i = 1; i < 4; i++)
        m.patch("inset", shift(roof, 0, (i - 2) * 1.643), 2.51, 0.044, 0.012);
    }
    m.partId(id + ".recess", "grille");
    m.box([k * 3.611, H + 4.897, -9.225], [0.416, p.recessHeight + 0.29, 11.51], "detail");
    for (const [i, z] of [-12.31, -6.14].entries()) {
      grille(
        m,
        id + ".vent." + String(i),
        k * 3.812,
        k,
        z,
        4.977,
        5.139,
        p.recessHeight,
        p.grilleCount,
      );
    }
    for (const j of [0, 1]) {
      m.partId(id + ".light." + String(j), "eye");
      panel(m, side([k * 3.819, H + 4.457, -12.7 + j * 2.42], k), 1.67, 0.18, 0.064, "emblem");
    }
  }
  // The last eight centimetres of the design length are a service
  // recess. Do not hide the grille behind the end cap of the loft.
  const stern: Frame = { ...fore([0, H + 2.57, -17.89]), n: [0, 0, -1] };
  m.partId("hull.stern", "rear");
  m.box([0, H + 2.57, -17.88], [3.73, 1.62, 0.115], "trim");
  m.patch("joint", stern, 3.55, 1.32, 0.053);
  const blades = m.lod === 2 ? 3 : m.lod === 1 ? 5 : 7;
  for (let j = 0; j < blades; j++) {
    m.patch(
      "detail",
      shift(stern, 0, ((j + 0.5) / blades - 0.5) * 1.304),
      3.42,
      0.696 / blades,
      0.065,
    );
  }
  m.patch("strut", stern, 0.175, 1.47, 0.08);
  for (const k of [-1, 1]) {
    m.partId((k < 0 ? "port" : "starboard") + ".stern", "eye");
    const badge = shift(stern, k * 1.12, -0.95);
    m.patch("inset", badge, 1.48, 0.196, 0.022);
    m.patch("emblem", badge, 1.34, 0.104, 0.037);
  }
}
