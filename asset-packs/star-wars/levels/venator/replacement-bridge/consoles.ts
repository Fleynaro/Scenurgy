import type { Vec3 } from "@scenurgy/contracts";
import type { BridgeRole, Paint } from "../bridge/identity";
import type { TowerStock } from "../bridge/stock";

/** X runs across the aisles, Y is vertical; the round observation wall faces -Z.
 * These are measured station datums (metres), not samples from a source mesh.
 * Individual housings, instrument graphics and annunciators are fabricated here. */
type XZ = readonly [number, number];
type UV = readonly [number, number];
type Face = { readonly origin: Vec3; readonly u: Vec3; readonly v: Vec3; readonly n: Vec3 };
type Frame = { readonly origin: XZ; readonly u: XZ; readonly d: XZ };
const up: Vec3 = [0, 1, 0];
const add = (a: Vec3, b: Vec3, k: number): Vec3 => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
];
const along = (v: XZ): Vec3 => [v[0], 0, v[1]];
const scaled = (v: Vec3, k: number): Vec3 => [v[0] * k, v[1] * k, v[2] * k];
const unit = (v: Vec3) => scaled(v, 1 / Math.hypot(...v));
const delta = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** @param p Rear-centre location in plan. @param d Horizontal unit vector pointing *toward* the operator.
 * Flipping the frame swaps the station's handedness without changing its viewing normal. */
function frame(p: XZ, d: XZ): Frame {
  const scale = 1 / Math.hypot(...d);
  return { origin: p, d: [d[0] * scale, d[1] * scale], u: [d[1] * scale, -d[0] * scale] };
}
/** @param f Workstation frame. @param w Across console. @param h World elevation. @param depth From its rear toward the operator. */
const pt = (f: Frame, w: number, h: number, depth: number): Vec3 => [
  f.origin[0] + w * f.u[0] + depth * f.d[0],
  h,
  f.origin[1] + w * f.u[1] + depth * f.d[1],
];
/** @param f Station frame. @param h,yDepth Lower and upper side-view stations (depth,Y).
 * The up-axis of the resulting artwork follows the slanted instrument face, not world vertical.
 * Its normal points up/toward the operator whether the fascia is a shallow desk or upright rack. */
function board(f: Frame, h: UV, yDepth: UV): Face {
  const a = pt(f, 0, h[1], h[0]),
    b = pt(f, 0, yDepth[1], yDepth[0]);
  const v = unit(delta(b, a)),
    dy = yDepth[1] - h[1],
    dd = yDepth[0] - h[0];
  return { origin: a, u: along(f.u), v, n: unit([dy * f.d[0], -dd, dy * f.d[1]]) };
}
/** @param q Drawing surface. @param u,v Metres along printed readout. @param lift Real relief along the face normal. */
const on = (q: Face, u: number, v: number, lift: number): Vec3 =>
  add(add(add(q.origin, q.u, u), q.v, v), q.n, lift);

/** Thin silk-screen marks, individual lenses or an inset panel; no light or AO is painted on the metal below.
 * @param yard Occurrence/range writer. @param id Stable semantic ID. @param role Physical component class.
 * @param paint One of the shared opaque metals or self-luminous lenses. @param q Face-local chart.
 * @param x,y Centre in metres. @param w,h Dimensions in metres. @param lift Physical elevation above this chart. */
function tile(
  yard: TowerStock,
  id: string,
  role: BridgeRole,
  paint: Paint,
  q: Face,
  x: number,
  y: number,
  w: number,
  h: number,
  lift = 0.003,
) {
  const l = x - w / 2,
    r = x + w / 2,
    b = y - h / 2,
    t = y + h / 2;
  yard.faceOf(
    id,
    role,
    paint,
    q.n,
    on(q, l, b, lift),
    on(q, r, b, lift),
    on(q, r, t, lift),
    on(q, l, t, lift),
  );
}

/** Mold one raised cap only where it can be resolved at Near. The lens top has a front bevel;
 * the tiny elevation is bounded by the switch pitch so the holotable keypad cannot grow oversized.
 * Mid and Far keep a simple legible lens instead of extra subpixel side faces. */
function rocker(
  yard: TowerStock,
  id: string,
  paint: Paint,
  q: Face,
  x: number,
  y: number,
  w: number,
  h: number,
  lift: number,
  bevel: boolean,
) {
  if (yard.lod !== 0 || !bevel) {
    tile(yard, id, "button", paint, q, x, y, w, h, lift);
    return;
  }
  const front = y - h * 0.5,
    edge = Math.min(0.009, h * 0.17, w * 0.1),
    rise = Math.min(0.008, h * 0.16);
  const a = on(q, x - w * 0.5, front, lift - 0.001),
    b = on(q, x + w * 0.5, front, lift - 0.001);
  const c = on(q, x + w * 0.5, front + edge, lift + rise),
    d = on(q, x - w * 0.5, front + edge, lift + rise);
  yard.faceOf(id, "button", "rib", add(q.n, q.v, -1), a, b, c, d);
  tile(yard, id, "button", paint, q, x, y + edge * 0.5, w, h - edge, lift + rise);
}

/** @param a,b Chart-space endpoints of one printed waveform edge. @param w Physical line width.
 * Uses a capped four-vertex stroke, not a row of cubes. Back metal does not gain a false light footprint. */
function stroke(
  yard: TowerStock,
  id: string,
  q: Face,
  a: UV,
  b: UV,
  w: number,
  paint: Paint,
  lift: number,
) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    k = w / (2 * Math.hypot(dx, dy));
  if (!Number.isFinite(k)) return;
  const u = -dy * k,
    v = dx * k;
  yard.faceOf(
    id,
    "screen",
    paint,
    q.n,
    on(q, a[0] + u, a[1] + v, lift),
    on(q, b[0] + u, b[1] + v, lift),
    on(q, b[0] - u, b[1] - v, lift),
    on(q, a[0] - u, a[1] - v, lift),
  );
}
/** Extrude a deliberately drafted convex side profile between its end plates; not a decimated source mesh.
 * @param profile Ring of (depth, world Y) points; concave profiles must be split into separate castings.
 * @param width Physical panel width across its front. @param solid Fixture contact only; the tiny lamps are never blockers. */
function extrusion(
  yard: TowerStock,
  id: string,
  role: BridgeRole,
  paint: Paint,
  f: Frame,
  width: number,
  profile: readonly UV[],
  solid = false,
) {
  const body: UV = [
    profile.reduce((s, p) => s + p[0], 0) / profile.length,
    profile.reduce((s, p) => s + p[1], 0) / profile.length,
  ];
  const center = pt(f, 0, body[1], body[0]);
  yard.name(id, role, center);
  const corners = (k: number) => profile.map(([d, h]) => pt(f, (k * width) / 2, h, d));
  const l = corners(-1),
    r = corners(1);
  // A convex profile has a safe triangle fan. No extra centre-vertex tessellation is needed.
  for (let i = 1; i < profile.length - 1; i++) {
    yard.faceOf(id, role, paint, scaled(along(f.u), -1), l[0]!, l[i]!, l[i + 1]!, undefined, solid);
    yard.faceOf(id, role, paint, along(f.u), r[0]!, r[i]!, r[i + 1]!, undefined, solid);
  }
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length,
      a = profile[i]!,
      b = profile[j]!;
    const exterior = delta(pt(f, 0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2), center);
    yard.faceOf(id, role, paint, exterior, l[i]!, r[i]!, r[j]!, l[j]!, solid);
  }
}

/** Draw four distinct LCD programs (scope, trend, airframe diagram or digitiser bars).
 * @param variant Instrument firmware ID, only affecting the chart, not its fixture.
 * @param x,y,w,h Metres in the rake plane. Thick borders indicate separate gaskets even at Far;
 * Far keeps a single powered pixel strip instead of expensive unreadable graph lines. */
function lcd(
  yard: TowerStock,
  id: string,
  q: Face,
  x: number,
  y: number,
  w: number,
  h: number,
  variant: number,
) {
  tile(yard, id, "screen", "rib", q, x, y, w, h, 0.004);
  tile(yard, id + ".glass", "screen", "matte", q, x, y, w * 0.94, h * 0.9, 0.008);
  const line = (a: UV, b: UV, colour: Paint = "blue") =>
    stroke(
      yard,
      id + ".trace",
      q,
      [x + a[0] * w, y + a[1] * h],
      [x + b[0] * w, y + b[1] * h],
      Math.min(w, h) * 0.019,
      colour,
      0.0105,
    );
  line([-0.39, 0.3], [0.1, 0.3]);
  if (yard.lod === 2) return;
  const mode = ((variant % 4) + 4) % 4;
  if (mode === 0) {
    // Position plotting scope: two broken radial scales plus the detected trace.
    const count = yard.lod === 0 ? 12 : 8;
    for (let i = 0; i < count; i++) {
      const a = (i * 2 * Math.PI) / count,
        b = ((i + 0.83) * 2 * Math.PI) / count;
      line([Math.cos(a) * 0.21, Math.sin(a) * 0.32], [Math.cos(b) * 0.21, Math.sin(b) * 0.32]);
    }
    line([-0.35, 0], [0.35, 0]);
    line([0, -0.33], [0, 0.24]);
    line([0.04, 0.02], [0.13, 0.14], "lamp");
  } else if (mode === 1) {
    const chain: UV[] = [
      [-0.39, -0.08],
      [-0.25, -0.08],
      [-0.14, 0.06],
      [-0.05, -0.2],
      [0.07, 0.2],
      [0.15, -0.04],
      [0.27, 0.05],
      [0.39, 0.06],
    ];
    for (let i = 1; i < chain.length; i++) line(chain[i - 1]!, chain[i]!);
    line([-0.39, -0.25], [0.38, -0.25], "bevel");
  } else if (mode === 2) {
    // Simple shuttle design projection: not a copy of the source image.
    const outline: UV[] = [
      [0, 0.25],
      [-0.1, 0.04],
      [-0.32, -0.13],
      [-0.32, -0.21],
      [-0.07, -0.12],
      [0, -0.23],
      [0.07, -0.12],
      [0.32, -0.21],
      [0.32, -0.13],
      [0.1, 0.04],
      [0, 0.25],
    ];
    for (let i = 1; i < outline.length; i++) line(outline[i - 1]!, outline[i]!);
  } else {
    for (let i = 0; i < (yard.lod === 0 ? 7 : 4); i++) {
      const u = -0.34 + i * 0.097,
        t = 0.09 + 0.26 * (0.5 + 0.5 * Math.sin(i * 1.53 + variant));
      line([u, -0.28], [u, -0.28 + t], i === 5 ? "lamp" : "blue");
    }
  }
  if (yard.lod === 0) {
    for (let j = 0; j < 4; j++)
      tile(
        yard,
        id + ".ticks",
        "screen",
        "bevel",
        q,
        x + w * (0.25 + j * 0.043),
        y + h * 0.31,
        w * 0.026,
        h * 0.023,
        0.011,
      );
  }
}

/** @param f Face datum. @param width Width of mounting bay. @param low,top Rack elevation range.
 * @param kind The reference alternates bright annunciator matrices, fluted equipment doors and dark blank cassettes.
 * Every case keeps an independently pickable enclosure even at Far. */
function rack(
  yard: TowerStock,
  id: string,
  f: Frame,
  width: number,
  low: number,
  top: number,
  kind: number,
) {
  const H = top - low,
    gap = 0.022,
    w = width - gap,
    d = 0.112;
  extrusion(
    yard,
    id,
    "panel",
    "panel",
    f,
    w,
    [
      [0, low],
      [d * 0.7, low],
      [d, low + H * 0.045],
      [d, top - H * 0.035],
      [d * 0.73, top],
      [0, top],
    ],
    true,
  );
  const q = board(f, [d, low], [d, top]);
  tile(yard, id + ".trim", "trim", "rib", q, 0, H * 0.52, w * 0.955, H * 0.91);
  tile(yard, id + ".lower", "panel", "panel", q, 0, H * 0.248, w * 0.88, H * 0.375, 0.006);
  if (yard.lod === 0) {
    // Double lower access doors are bolted beside the edge instead of mirrored fake shading.
    tile(yard, id + ".lower.seam", "seam", "matte", q, 0, H * 0.25, 0.008, H * 0.34, 0.009);
    for (const s of [-1, 1])
      tile(
        yard,
        id + ".lower.catch." + (s < 0 ? "l" : "r"),
        "switch",
        "rib",
        q,
        s * w * 0.31,
        H * 0.365,
        w * 0.08,
        H * 0.014,
        0.01,
      );
  }
  const type = kind % 4;
  if (type === 0 || type === 3) {
    tile(yard, id + ".inset", "panel", "matte", q, 0, H * 0.695, w * 0.89, H * 0.425, 0.007);
    // Split large matrices into discrete removable cassettes: in the reference these bright rows stop halfway down.
    const cols =
      yard.lod === 0 ? Math.max(3, Math.min(7, Math.round(w / 0.14))) : yard.lod === 1 ? 4 : 2;
    const rows = yard.lod === 0 ? 5 : yard.lod === 1 ? 3 : 2;
    const cw = (w * 0.84) / cols,
      rh = (H * 0.37) / rows;
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const n = (i * 17 + j * 11 + kind * 7) % 29;
        // Most caps are unpowered neutral companders; bright caps are sparse, red/blue lenses group in the lower rows.
        const paint: Paint =
          j === 0 && (i + kind) % 4 === 0
            ? "red"
            : j === 1 && i % 4 === 0
              ? "blue"
              : n < 4
                ? "lamp"
                : n < 12
                  ? "bevel"
                  : n < 21
                    ? "shell"
                    : "rib";
        rocker(
          yard,
          id + ".key." + j + "." + i,
          paint,
          q,
          (i + 0.5 - cols / 2) * cw,
          H * 0.695 + (j + 0.5 - rows / 2) * rh,
          cw * 0.87,
          rh * 0.79,
          0.011,
          j === 0 || j === rows - 1 || i % 3 === 0,
        );
      }
  } else if (type === 1) {
    const rows = yard.lod === 0 ? 7 : yard.lod === 1 ? 4 : 2;
    for (let i = 0; i < rows; i++) {
      const height = H * (0.39 + (0.46 * (i + 0.5)) / rows);
      tile(
        yard,
        id + ".slat." + i,
        "vent",
        i % 2 ? "panel" : "matte",
        q,
        0,
        height,
        w * 0.84,
        (H * 0.3) / rows,
        0.01,
      );
    }
    if (yard.lod < 2)
      tile(yard, id + ".status", "lamp", "red", q, w * 0.3, H * 0.9, w * 0.07, H * 0.023, 0.008);
  } else if (kind === 6) {
    // Aft central electronics bays have stacked dark drawers and a lower diagnostic matrix instead of glazed blanks.
    tile(yard, id + ".cassette", "panel", "matte", q, 0, H * 0.76, w * 0.9, H * 0.33, 0.007);
    for (let i = 0; i < (yard.lod === 0 ? 4 : 2); i++)
      tile(
        yard,
        id + ".cassette.row." + i,
        "panel",
        "panel",
        q,
        0,
        H * (0.65 + i * (yard.lod === 0 ? 0.072 : 0.14)),
        w * 0.83,
        H * (yard.lod === 0 ? 0.057 : 0.118),
        0.011,
      );
    lcd(yard, id + ".meter", q, -w * 0.16, H * 0.505, w * 0.49, H * 0.102, kind);
    if (yard.lod === 0) {
      for (let j = 0; j < 5; j++)
        tile(
          yard,
          id + ".meter.ticks",
          "trim",
          "rib",
          q,
          w * (0.16 + j * 0.05),
          H * 0.507,
          w * 0.022,
          H * 0.077,
          0.009,
        );
      for (let j = 0; j < 9; j++)
        tile(
          yard,
          id + ".fuses." + j,
          "switch",
          j === 1 ? "red" : "rib",
          q,
          w * (-0.38 + j * 0.095),
          H * 0.36,
          w * 0.048,
          H * 0.044,
          0.01,
        );
    }
  } else {
    tile(yard, id + ".plate", "plate", "panel", q, 0, H * 0.69, w * 0.86, H * 0.44, 0.008);
    if (yard.lod === 0)
      tile(
        yard,
        id + ".latch",
        "switch",
        "bevel",
        q,
        w * 0.31,
        H * 0.47,
        w * 0.105,
        H * 0.018,
        0.012,
      );
  }
}
/** @param q Tilted keyboard face. @param cols,rows Maximum visible cap count; the crossed-slope terminal row remains attached at all LOD.
 * @param seed Controls lamp selection only; 0 and 1 therefore cannot move a station relative to its surveyed seat. */
function keypad(
  yard: TowerStock,
  id: string,
  q: Face,
  x: number,
  y: number,
  w: number,
  h: number,
  cols: number,
  rows: number,
  seed: number,
) {
  tile(yard, id, "switch", "matte", q, x, y, w, h, 0.004);
  if (yard.lod === 2) {
    tile(yard, id + ".pilot", "lamp", "red", q, x + w * 0.25, y, w * 0.065, h * 0.16, 0.008);
    return;
  }
  if (yard.lod === 1) {
    cols = Math.min(cols, 4);
    rows = Math.min(rows, 2);
  }
  const dx = (w * 0.94) / cols,
    dy = (h * 0.84) / rows;
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++) {
      const last = i === cols - 1,
        n = (seed + i * 3 + j * 5) % 9;
      const paint: Paint = last
        ? j === 0
          ? "red"
          : j % 3 === 0
            ? "blue"
            : "lamp"
        : n === 2
          ? "shell"
          : n === 3
            ? "bevel"
            : "rib";
      rocker(
        yard,
        id + ".cap." + j + "." + i,
        paint,
        q,
        x + (i + 0.5 - cols / 2) * dx,
        y + (j + 0.5 - rows / 2) * dy,
        dx * 0.81,
        dy * 0.73,
        0.008,
        true,
      );
    }
}

/** A single operator CRT: raked CRT, keyboard shelf and rear support are three different physical parts.
 * @param f Origin = centre of the LCD top edge in plan. Every glass has independently measured
 * 0.410 m width, 0.211 m horizontal setback and 0.274 m rise. The projected shoulder cannot drift onto a chair. */
function pitTerminal(yard: TowerStock, id: string, f: Frame, variant: number) {
  yard.name(id, "console", pt(f, 0, -0.8, 0.14));
  extrusion(
    yard,
    id + ".pedestal",
    "housing",
    "panel",
    f,
    0.5,
    [
      [-0.067, -1.676],
      [0.225, -1.676],
      [0.264, -1.55],
      [0.264, -0.895],
      [-0.067, -0.895],
    ],
    true,
  );
  extrusion(
    yard,
    id + ".crt",
    "housing",
    "rib",
    f,
    0.505,
    [
      [-0.08, -1.011],
      [0.258, -1.011],
      [0.238, -0.818],
      [-0.026, -0.474],
      [-0.08, -0.474],
    ],
    true,
  );
  const c = board(f, [0.238, -0.818], [-0.026, -0.474]);
  lcd(yard, id + ".crt.display", c, 0, 0.209, 0.41, 0.344, variant);
  extrusion(
    yard,
    id + ".keyshelf",
    "panel",
    "panel",
    f,
    0.505,
    [
      [0.212, -0.936],
      [0.545, -1.04],
      [0.556, -0.978],
      [0.556, -0.938],
      [0.212, -0.803],
    ],
    true,
  );
  const keys = board(f, [0.556, -0.938], [0.212, -0.803]);
  keypad(yard, id + ".keyshelf.keyboard", keys, 0, 0.169, 0.441, 0.283, 7, 5, variant);
  if (yard.lod === 0)
    tile(yard, id + ".crt.tube-latch", "trim", "bevel", c, 0, 0.403, 0.365, 0.012, 0.004);
}
/** @param a,b Endpoints in XZ. @param d Worker's approach direction; the front surface never crosses the opposite walkway.
 * @param pieces Kinds on distinct physical racks (left end to right end, not shader bands). */
function rackRun(
  yard: TowerStock,
  id: string,
  a: XZ,
  b: XZ,
  d: XZ,
  low: number,
  top: number,
  pieces: readonly number[],
) {
  const w = Math.hypot(b[0] - a[0], b[1] - a[1]) / pieces.length;
  pieces.forEach((type, i) => {
    const t = (i + 0.5) / pieces.length;
    rack(
      yard,
      id + ".bay." + i,
      frame([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d),
      w,
      low,
      top,
      type,
    );
  });
}
/** Re-create vertical equipment skins and 6 seated terminals in each recessed well.
 * @param side - Mirrored side (+1 = positive X); locations and headings are mirrored together.
 * The far-edge polygon changes direction twice before straightening; treating it as an X-aligned wall
 * would bury the forward screen. Four glass planes face inward, two sit back-to-back across the inner aisle. */
function pit(yard: TowerStock, id: string, side: number, seed: number) {
  const at = (x: number, z: number): XZ => [x * side, z];
  const low = -1.674,
    top = -0.245;
  yard.name(id, "well", pt(frame(at(2.2, 1.3), [1, 0]), 0, low, 0));
  const run = (k: string, a: XZ, b: XZ, t: readonly number[], toward: XZ) => {
    rackRun(yard, id + "." + k, at(...a), at(...b), at(...toward), low, top, t);
  };
  run("inward", [1.026, -2.87], [1.026, 5.405], [3, 2, 1, 0, 2, 3, 1, 0, 2, 1], [1, 0]);
  run("rear", [1.18, 5.51], [3.337, 5.51], [1, 0, 3], [0, -1]);
  run("outer", [3.38, 0.13], [3.38, 4.89], [0, 2, 3, 2, 0, 2], [-1, 0]);
  run("outerReturn", [3.38, 4.89], [3.05, 5.46], [1], [-0.865, -0.501]);
  run("foreChamfer", [1.81, -2.73], [2.82, -1.4], [3, 2], [-0.8, 0.6]);
  run("foreShoulder", [2.82, -1.4], [3.38, 0.13], [0, 1], [-0.94, 0.34]);
  run("foreTip", [1.08, -3.15], [1.81, -2.73], [1], [-0.5, 0.86]);
  // Explicit screen-station table: [top-edge X,Z, toward-operator X,Z]. Port/stbd mirrors have identical clearances.
  const stations: readonly (readonly [number, number, number, number])[] = [
    [3.143, 1.316, -1, 0],
    [3.143, 2.899, -1, 0],
    [3.143, 4.484, -1, 0],
    [2.344, -1.598, -0.812, 0.583],
    [1.491, 1.231, 0, -1],
    [1.487, 1.544, 0, 1],
  ];
  stations.forEach(([x, z, nx, nz], i) =>
    pitTerminal(yard, id + ".terminal." + i, frame(at(x, z), at(nx, nz)), i + seed),
  );
}

/** Cross-sections of a folded wing desk are shared between adjacent panels. @param a,b Cross-section functions
 * map a (depth,Y) to its world point. The mitres make this a joined horseshoe rather than three boxes with intersecting caps. */
function deskCasting(
  yard: TowerStock,
  id: string,
  a: (p: UV) => Vec3,
  b: (p: UV) => Vec3,
  f: Frame,
) {
  const profile: readonly UV[] = [
    [0, 0.64],
    [0.715, 0.64],
    [0.8, 0.711],
    [0.8, 0.813],
    [0.085, 1.083],
    [0, 1.083],
  ];
  const center = pt(f, 0, 0.84, 0.39),
    left = profile.map(a),
    right = profile.map(b);
  yard.name(id, "housing", center);
  for (let i = 0; i < profile.length; i++) {
    const j = (i + 1) % profile.length;
    const c = add(add(left[i]!, delta(right[i]!, left[i]!), 0.5), delta(left[j]!, left[i]!), 0.5);
    yard.faceOf(
      id,
      "housing",
      i === 3 ? "panel" : i === 2 ? "rib" : "shell",
      delta(c, center),
      left[i]!,
      right[i]!,
      right[j]!,
      left[j]!,
      true,
    );
  }
  for (const end of [left, right])
    for (let i = 1; i < end.length - 1; i++)
      yard.faceOf(
        id,
        "housing",
        "panel",
        delta(end[0]!, center),
        end[0]!,
        end[i]!,
        end[i + 1]!,
        undefined,
        true,
      );
}
/** Aft command bay: two chamfered ends around a straight run, all at the actual +9.90 m holo plane.
 * @param side Reflection of the entire back-bank, including all its normals. The GLB repeats some internal submeshes;
 * a single casting and one set of surface keys per station avoids duplicated coplanar faces. */
function aft(yard: TowerStock, id: string, side: number, seed: number) {
  const points: readonly XZ[] = [
    [4.73 * side, 6.65],
    [5.997 * side, 7.92],
    [5.997 * side, 11.88],
    [4.73 * side, 13.15],
  ];
  const dirs: XZ[] = [],
    miters: XZ[] = [];
  for (let i = 0; i < 3; i++) {
    const a = points[i]!,
      b = points[i + 1]!,
      dx = b[0] - a[0],
      dz = b[1] - a[1],
      L = Math.hypot(dx, dz);
    dirs.push([(-dz * side) / L, (dx * side) / L]);
  }
  for (let i = 0; i < 4; i++) {
    const p = dirs[Math.max(0, i - 1)]!,
      n = dirs[Math.min(2, i)]!;
    const k = 1 / (1 + p[0] * n[0] + p[1] * n[1]);
    miters.push([(p[0] + n[0]) * k, (p[1] + n[1]) * k]);
  }
  // Seam vertices at a 45-degree corner lie on the bisector; 1/(1+n₀⋅n₁) preserves each perpendicular desk depth.
  const section =
    (i: number) =>
    (p: UV): Vec3 => [
      points[i]![0] + p[0] * miters[i]![0],
      p[1],
      points[i]![1] + p[0] * miters[i]![1],
    ];
  yard.name(id, "console", [5.3 * side, 1, 9.9]);
  const stock = [
    [3, 2, 1],
    [1, 0, 6, 6, 3, 1],
    [1, 2, 3],
  ] as const;
  for (let i = 0; i < 3; i++) {
    const a = points[i]!,
      b = points[i + 1]!,
      d = dirs[i]!,
      k = id + ".wing." + i;
    const f = frame([(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5], d),
      L = Math.hypot(a[0] - b[0], a[1] - b[1]);
    deskCasting(yard, k + ".desk", section(i), section(i + 1), f);
    rackRun(yard, k + ".rack", a, b, d, 1.141, 2.362, stock[i]!);
    const count = i === 1 ? 6 : 3;
    // Leave 30 cm clear at angular joints so adjacent instrument bezels cannot overlap as their rake changes.
    const pitch = (L - 0.47) / count,
      face = board(f, [0.8, 0.813], [0.085, 1.083]);
    for (let j = 0; j < count; j++) {
      const u = (j + 0.5 - count / 2) * pitch,
        sid = k + ".station." + j;
      lcd(yard, sid + ".upper", face, u, 0.506, pitch * 0.81, 0.254, seed + i + j);
      if (j % 3 !== 1)
        keypad(yard, sid + ".keybed", face, u, 0.201, pitch * 0.84, 0.242, 5, 3, seed + j);
      else {
        lcd(
          yard,
          sid + ".scope",
          face,
          u - pitch * 0.161,
          0.195,
          pitch * 0.45,
          0.168,
          seed + j + 2,
        );
        keypad(
          yard,
          sid + ".signals",
          face,
          u + pitch * 0.24,
          0.195,
          pitch * 0.26,
          0.157,
          2,
          3,
          seed + j,
        );
      }
    }
  }
}

/** Original bow is almost a half-circle of low, dark inset sills. It is not a continuous glowing dashboard.
 * @param seed Affects only the six switch groups. Taper between radii 4.25…4.70 m and heights
 * 0.795…1.099 m leaves the source window envelope untouched. The shallow return past ±90° is intentional. */
function fore(yard: TowerStock, id: string, seed: number) {
  const total = 28,
    extent = 1.699;
  yard.name(id, "console", [0, 0.946, -4.47]);
  for (let i = 0; i < total; i++) {
    const a = -extent + (2 * extent * (i + 0.022)) / total,
      b = -extent + (2 * extent * (i + 0.978)) / total,
      t = (a + b) * 0.5;
    const p = (angle: number, r: number, h: number): Vec3 => [
      Math.sin(angle) * r,
      h,
      -Math.cos(angle) * r,
    ];
    const g = id + ".plate." + i,
      d: XZ = [-Math.sin(t), Math.cos(t)];
    yard.faceOf(
      g,
      "plate",
      i % 7 === 0 ? "rib" : "panel",
      up,
      p(a, 4.25, 0.83),
      p(b, 4.25, 0.83),
      p(b, 4.7, 1.099),
      p(a, 4.7, 1.099),
      true,
    );
    yard.faceOf(
      g,
      "plate",
      "rib",
      along(d),
      p(a, 4.25, 0.794),
      p(b, 4.25, 0.794),
      p(b, 4.25, 0.83),
      p(a, 4.25, 0.83),
      true,
    );
    // The thin instrument shelf is two-sided solid metal. Its underside closes each wedge
    // even when a player looks up from the well; the shell owns the independent outer pressure skin.
    yard.faceOf(
      g,
      "plate",
      "panel",
      [0, -1, 0],
      p(a, 4.25, 0.794),
      p(b, 4.25, 0.794),
      p(b, 4.7, 1.063),
      p(a, 4.7, 1.063),
      true,
    );
    yard.faceOf(
      g,
      "plate",
      "rib",
      [-d[0], 0, -d[1]],
      p(a, 4.7, 1.063),
      p(b, 4.7, 1.063),
      p(b, 4.7, 1.099),
      p(a, 4.7, 1.099),
      true,
    );
    for (const [angle, sign] of [
      [a, -1],
      [b, 1],
    ] as const) {
      // Real returns on either end of each casting bound the recessed growth joint.
      yard.faceOf(
        g,
        "plate",
        "rib",
        [sign * Math.cos(angle), 0, sign * Math.sin(angle)],
        p(angle, 4.25, 0.794),
        p(angle, 4.25, 0.83),
        p(angle, 4.7, 1.099),
        p(angle, 4.7, 1.063),
        true,
      );
    }
    if (i > 0) {
      const prior = a - (2 * extent * 0.044) / total;
      yard.faceOf(
        g + ".joint",
        "seam",
        "matte",
        up,
        p(prior, 4.25, 0.815),
        p(a, 4.25, 0.815),
        p(a, 4.7, 1.084),
        p(prior, 4.7, 1.084),
        true,
      );
    }
    if (yard.lod === 0)
      yard.faceOf(
        g + ".cap",
        "trim",
        "bevel",
        up,
        p(a, 4.66, 1.077),
        p(b, 4.66, 1.077),
        p(b, 4.667, 1.081),
        p(a, 4.667, 1.081),
      );
  }
  for (const s of [-1, 1])
    for (const [i, angle] of [0.514, 0.927, 1.399].entries()) {
      const ux = Math.sin(angle) * s,
        uz = -Math.cos(angle),
        f = frame([ux * 4.68, uz * 4.68], [-ux, -uz]),
        k = id + ".control." + (s < 0 ? "left" : "right") + "." + i;
      const q = board(f, [0.396, 0.865], [0.047, 1.073]);
      tile(yard, k, "console", "matte", q, 0, 0.188, i === 1 ? 0.44 : 0.208, 0.333, 0.016);
      const narrow = i !== 1;
      // Offset copies of the complete chart keep the 3 mm artwork visibly above the mounting plate.
      const raised = { ...q, origin: add(q.origin, q.n, 0.017) };
      keypad(
        yard,
        k + ".keys",
        raised,
        narrow ? 0 : 0.092,
        0.16,
        narrow ? 0.169 : 0.141,
        0.215,
        narrow ? 3 : 2,
        3,
        seed + i,
      );
      if (i === 1) lcd(yard, k + ".monitor", raised, -0.106, 0.201, 0.172, 0.181, seed + 3);
    }
}

/** Source side wings: a transverse bank at z≈1.22, a low bank below (not over) side glazing, and two dark
 * interface plates by the rear divider. @param side Reflect the stock and work faces as one unit. */
function sideStation(yard: TowerStock, id: string, side: number, seed: number) {
  const a = (x: number, z: number): XZ => [side * x, z];
  yard.name(id, "console", [6.2 * side, 1.38, 2.99]);
  rackRun(
    yard,
    id + ".forward-rack",
    a(4.829, 1.221),
    a(6.82, 1.221),
    [0, 1],
    1.049,
    2.367,
    [0, 1, 3],
  );
  const strips: readonly [XZ, XZ, number, number, number][] = [
    [a(5.826, 1.347), [0, 1], 1.99, 4, 0],
    [a(7.415, 3.588), [-side, 0], 2.486, 6, 1],
  ];
  strips.forEach(([p, d, w, count, type], i) => {
    const f = frame(p, d),
      k = id + ".low." + i;
    extrusion(
      yard,
      k,
      "panel",
      "panel",
      f,
      w,
      [
        [0, 0.818],
        [0.361, 0.791],
        [0.361, 0.846],
        [0.018, 1.013],
        [0, 1.013],
      ],
      true,
    );
    const q = board(f, [0.36, 0.846], [0.018, 1.013]),
      pitch = w / count;
    for (let j = 0; j < count; j++) {
      const centre = (j + 0.5 - count / 2) * pitch,
        mid = seed + j + type;
      if (j % 3 === 0) lcd(yard, k + ".readout." + j, q, centre, 0.18, pitch * 0.86, 0.235, mid);
      else keypad(yard, k + ".switches." + j, q, centre, 0.18, pitch * 0.82, 0.23, 4, 3, mid);
    }
  });
  const panels = [5.55, 6.13];
  panels.forEach((x, i) =>
    rack(yard, id + ".aft-jack." + i, frame(a(x, 6.055), [0, -1]), 0.41, 1.019, 1.868, 2),
  );
}
/** The mesh names Table_1–4 actually refer to tiny keypads, not four extra pieces of furniture.
 * @param f Near-side housing. @param width,low,high Scale taken from the individual fitting; the
 * holo pedestal's key slants up rather than standing on the rear wall like the other three. */
function remote(
  yard: TowerStock,
  id: string,
  f: Frame,
  width: number,
  low: number,
  high: number,
  depth: number,
  seed: number,
) {
  const h = high - low;
  extrusion(
    yard,
    id,
    "console",
    "rib",
    f,
    width,
    [
      [0, low],
      [depth, low],
      [depth, low + 0.02 * h],
      [0.12 * depth, high],
      [0, high],
    ],
    true,
  );
  const q = board(f, [depth, low + 0.02 * h], [0.12 * depth, high]),
    L = Math.hypot(h * 0.98, depth * 0.88);
  keypad(yard, id + ".buttons", q, 0, L * 0.5, width * 0.83, L * 0.79, 3, 4, seed);
}
/** Populate only named control groups; seating/holotable/cable/shell geometry belong to their own builders.
 * @param yard Standalone provider-owned stock, shared physical material batches across every station.
 * @param seed Deterministic electronics layout seed: editable pigments/grain come from the parent finish recipe. */
export function buildConsoles(yard: TowerStock, seed = 1): void {
  const k = "bridge.consoles";
  yard.name(k, "console", [0, 0, 0]);
  fore(yard, k + ".bow", seed);
  for (const s of [-1, 1]) {
    const suffix = s < 0 ? "port" : "starboard";
    pit(yard, k + ".pit." + suffix, s, seed);
    aft(yard, k + ".aft." + suffix, s, seed + 2);
    sideStation(yard, k + ".side." + suffix, s, seed + 4);
  }
  remote(yard, k + ".entry.outer", frame([-2.039, 13.201], [0, -1]), 0.202, 0.846, 1.192, 0.063, 1);
  remote(yard, k + ".entry.inner", frame([-2.039, 13.658], [0, 1]), 0.202, 0.846, 1.192, 0.063, 2);
  remote(yard, k + ".holo-control", frame([0, 10.391], [0, 1]), 0.108, 0.707, 0.835, 0.167, 3);
  remote(yard, k + ".side-access", frame([4.389, 6.617], [0, 1]), 0.149, 0.891, 1.147, 0.046, 4);
}
