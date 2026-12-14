import { side, shift } from "../../../shared/deck-vehicle/skin";
import { stand } from "../../../shared/deck-vehicle/stand";
import { casing, panel, type Kit, type Rib } from "./sections";
import { stern } from "./stern";
import { spine, straps } from "./spine";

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
      // The sloping rear module owns the stern. No earlier closing
      // section may poke through it at high rake, even on tall skirts.
      [-15.62, 3.48, 0.49, 4.51],
      [-14.89, 3.74, 0.48, 5.04],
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
  m.box([0, H + 2.93, -3.57], [7.27, 4.92, 23.48], null, true);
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
    [-3.62, 3.51, 3.65, 6.06],
    [-1.57, 3.734, 3.52, 7.57],
    [1.86, 3.82, 3.52, 7.76],
    [2.63, 3.82, 3.51, 7.91],
    [a - 0.11, 3.82, 3.51, 7.91],
    [a, 3.855, 3.49, 7.93],
    [b, 3.855, 3.49, 7.93],
    [b + 0.09, 3.82, 3.51, 7.91],
    [9.33, 3.82, 3.51, 7.91],
    [10.36, 3.67, 3.49, 8.18],
    [11.78, 3.19, 3.49, 7.38],
    [12.63, 2.86, 3.44, 7.05],
  ];
  casing(
    m,
    ribs,
    (i) => (i === 6 ? "trim" : i === 5 || i === 7 ? "strut" : "shell"),
    0.3,
    m.lod === 0 ? 24 : 12,
  );
  m.box([0, H + 5.91, 4.47], [7.38, 3.84, 11.92], null, true);
  const w = p.crestWidth / 2,
    e = p.crestHeight,
    t = 8.277 + e,
    front = p.crestFore,
    rear = p.crestAft - p.crestTail;
  const run = front - rear;
  m.partId("tower.crest", "bridge");
  casing(
    m,
    [
      // Quarter-elliptic end stations round off the projecting rear.
      // Use the same tailward datum with every crest width and height.
      [rear, w * 0.27, 7.59 + 0.31 * e, 8.19 + 0.63 * e],
      [rear + run * 0.036, w * 0.57, 7.445 + 0.09 * e, 8.22 + 0.791 * e],
      [rear + run * 0.098, w * 0.824, 7.263 + 0.024 * e, 8.25 + 0.925 * e],
      [rear + run * 0.171, w * 0.958, 7.154, 8.27 + 0.987 * e],
      [rear + run * 0.23, w, 7.11, t],
      [rear + run * 0.78, w, 7.11, t],
      [front - 0.43, w * 0.91, 7.82, t - 0.21],
      [front - 0.088, w * 0.741, 8.01, t - 0.49],
      [front, w * 0.54, 8.09, t - 0.79],
    ],
    (i) => (i <= 1 ? "detail" : "shell"),
    p.crestRound,
  );
  m.box([0, H + (7.17 + t) / 2, (front + rear) / 2], [w * 1.86, t - 7.17, run * 0.92], null, true);
  const band = Math.max(a, rear + run * 0.236),
    end = Math.max(b, band + 0.512);
  m.partId("tower.crest.band", "rib");
  casing(
    m,
    [
      [band, w + 0.031, 7.1, t + 0.023],
      [end, w + 0.031, 7.1, t + 0.023],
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
          [z - 0.029, w + 0.034, 7.1, t + 0.023],
          [z + 0.029, w + 0.034, 7.1, t + 0.023],
        ],
        "strut",
        p.crestRound,
      );
    }
  }
  straps(m, band, end, t);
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
    for (const [j, z] of [-11.08, 4.6, 12.3].entries()) {
      stand(m, id + ".runner." + String(j), k * 1.92, z, 1.24, 2.78, 0.327);
    }
  }
}

/** @param m - Completed front and centre. Keep the raised sloping spine
 * independent of the wraparound stern so neither relies on a view mask. */
export function skirts(m: Kit) {
  stern(m);
  spine(m);
}
