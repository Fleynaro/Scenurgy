import { fore, side, top, type Frame, point } from "../../../shared/deck-vehicle/skin";
import type { Paint } from "../../../shared/deck-vehicle/identity";
import { cabinFloor, deck, halfWidth, halfLength, slab, type Cabinet, type Detail } from "./layout";
import { spindle } from "./roof";

/** Extrude a narrow rail in the drawing plane: the same recipe works on
 * either mirrored wall and on seat backs. Use actual beveled strips rather
 * than a tiling image or baked highlights. */
function rail(
  m: Cabinet,
  f: Frame,
  a: number,
  b: number,
  c: number,
  e: number,
  w: number,
  paint: Paint,
) {
  const l = Math.hypot(a - c, b - e);
  if (l < 0.023) return;
  const u = (w * (e - b)) / l / 2,
    v = (w * (a - c)) / l / 2;
  const l0 = point(f, a - u, b - v),
    l1 = point(f, c - u, e - v),
    l2 = point(f, c + u, e + v),
    l3 = point(f, a + u, b + v);
  const p0 = point(f, a, b, w * 0.48),
    p1 = point(f, c, e, w * 0.48);
  m.face(paint, f.n, l0, l1, p1, p0);
  m.face(paint, f.n, p0, p1, l2, l3);
}

/** Sloping strips are clipped analytically at the seams before drawing,
 * so no triangle protrudes through the ceiling, floor or opposing wall. */
function quilting(m: Cabinet, f: Frame, width: number, height: number) {
  const w = width / 2,
    h = height / 2,
    pitch = m.p.detailPitch;
  for (const slope of [-1, 1])
    for (let k = -Math.floor((w + h) / pitch); k <= (w + h) / pitch; ++k) {
      const intercept = k * pitch;
      const a = Math.max(-w, -h - slope * intercept),
        b = Math.min(w, h - slope * intercept);
      rail(m, f, a, slope * a + intercept, b, slope * b + intercept, 0.026, "trim");
    }
}

function station(m: Cabinet, d: Detail, sign: number) {
  const { seatPitch, cushionLift } = m.p,
    x = (sign * seatPitch) / 2;
  const root = "station." + (sign < 0 ? "left" : "right");
  const y = cabinFloor + cushionLift;
  m.partId(root, "station");
  m.partId(root + ".pedestal", "pedestal");
  m.box(
    [x, cabinFloor + cushionLift / 2 - 0.05, 0.111],
    [0.36, cushionLift - 0.1, 0.39],
    "trim",
    true,
  );
  m.box([x, cabinFloor + 0.024, 0.106], [0.51, 0.048, 0.48], "strut");
  m.partId(root + ".seat", "cushion");
  m.box([x, y - 0.058, 0.11], [0.721, 0.116, 0.545], "joint", true);
  m.partId(root + ".back", "backrest");
  m.box([x, y + 0.322, -0.171], [0.731, 0.824, 0.115], "trim", true);
  m.box([x, y + 0.358, -0.095], [0.661, 0.695, 0.1], "joint");
  if (d.tier > 0) {
    m.partId(root + ".restraint", "harness");
    m.box([x, y + 0.625, -0.244], [0.55, 0.054, 0.047], "strut");
    m.box([x, y + 0.326, -0.26], [0.074, 0.54, 0.039], "strut");
    m.box([x, y + 0.3, -0.295], [0.164, 0.203, 0.053], "joint");
    for (const s of [-1, 1]) {
      const dx = x + s * 0.282;
      m.box([dx, y + 0.311, -0.247], [0.052, 0.62, 0.036], "strut");
      m.partId(root + ".bolster." + (s < 0 ? "left" : "right"), "bolster");
      m.box([dx, y + 0.36, -0.04], [0.09, 0.65, 0.091], "dark");
      m.box([dx, y + 0.017, 0.134], [0.083, 0.043, 0.421], "dark");
      if (d.tier > 1)
        for (const offset of [0.045, 0.28, 0.585]) {
          spindle(m, "gloss", fore([dx, y + offset, -0.269]), 0.012, 0.012, 6);
        }
    }
    if (d.tier > 1) {
      m.partId(root + ".pleats", "cushion");
      for (let i = 0; i < 6; i++) {
        m.box([x, y + 0.075 + 0.106 * i, -0.039], [0.45, 0.087, 0.021], "joint");
        m.box([x, y + 0.003, 0.026 + i * 0.057], [0.45, 0.009, 0.044], "dark");
      }
    }
  }
  const out = sign * 1.171;
  // The aft end of a side console stops clear of the standing position
  // beside the seat. The slab underneath the front window stays above knees.
  m.partId(root + ".desk", "console");
  m.box([out, 0.52, 0.88], [0.384, 0.54, 0.76], "trim", true);
  m.box([out, 0.818, 0.877], [0.408, 0.056, 0.769], "shell", true);
  m.partId(root + ".stick", "stick");
  spindle(m, "joint", top([out, 0.867, 0.89]), 0.089, 0.045, d.sides);
  spindle(m, "strut", top([out, 0.952, 0.89]), 0.028, 0.167, d.sides);
  m.box([out, 1.068, 0.884], [0.112, 0.105, 0.104], "dark");
  if (d.tier >= 1) {
    m.partId(root + ".switches", "switch");
    keypad(m, out, 0.846, 0.627, d);
    for (let i = 0; i < 4; i++) {
      m.box([out, 0.868 + i * 0.016, 0.89], [0.108 - i * 0.018, 0.011, 0.11 - i * 0.018], "dark");
    }
    m.box([out - 0.025 * sign, 1.122, 0.874], [0.029, 0.014, 0.035], "emblem");
    m.partId(root + ".speaker", "vent");
    for (let i = 0; i < 5; i++) m.box([out, 0.85, 1.045 + i * 0.04], [0.225, 0.008, 0.022], "dark");
  }
}

function keypad(m: Cabinet, x: number, y: number, z: number, d: Detail) {
  m.box([x, y + 0.01, z], [0.217, 0.02, 0.148], "dark");
  for (let i = 0; i < 6; i++) {
    const cap: Paint = i === 0 || i === 4 ? "emblem" : i === 1 || i === 5 ? "light" : "gloss";
    const ox = x + ((i % 3) - 1) * 0.065,
      oz = z + (i < 3 ? -1 : 1) * 0.033;
    m.box([ox, y + 0.03, oz], [0.055, 0.02, 0.053], cap);
    if (d.tier >= 3) m.box([ox, y + 0.042, oz], [0.029, 0.005, 0.008], "window");
  }
}

function instrumentPanel(m: Cabinet, d: Detail) {
  m.partId("terminal", "terminal");
  m.box([0, 0.414, 0.855], [0.368, 0.668, 0.589], "trim", true);
  m.box([0, 0.782, 0.867], [0.384, 0.068, 0.62], "shell", true);
  m.box([0, 1.375, 1.241], [0.465, 1.49, 0.42], "trim", true);
  if (d.tier > 0) {
    m.partId("terminal.floorKeys", "switch");
    keypad(m, 0, 0.816, 0.662, d);
    for (let i = 0; i < 2; i++)
      spindle(m, "dark", side([0, 0.86, 0.765 + 0.132 * i], 1), 0.061, 0.255, d.sides);
  }
  for (const sign of [-1, 1]) {
    const x = sign * 0.102;
    m.partId("terminal.screen." + (sign < 0 ? "left" : "right"), "monitor");
    m.box([x, 1.45, 1.018], [0.198, 0.174, 0.064], "joint");
    m.box([x, 1.45, 0.982], [0.166, 0.126, 0.014], "light");
    if (d.tier >= 2) {
      for (let k = 0; k < 5; k++) {
        const width = 0.042 + ((k + sign + 1) % 3) * 0.026;
        m.box([x - 0.062 + width * 0.5, 1.49 - k * 0.019, 0.973], [width, 0.007, 0.005], "window");
      }
      m.box([x + 0.059, 1.446, 0.973], [0.007, 0.082, 0.005], "gloss");
    }
    m.partId("terminal.dial." + (sign < 0 ? "left" : "right"), "dial");
    spindle(m, "joint", fore([x, 1.227, 1.005]), 0.069, 0.062, d.sides);
    spindle(m, "gloss", fore([x, 1.227, 0.967]), 0.046, 0.019, d.sides);
    if (d.tier > 1) m.box([x, 1.221, 0.955], [0.017, 0.062, 0.01], "trim");
  }
  if (d.tier === 0) return;
  m.partId("terminal.grille", "vent");
  for (let i = 0; i < 6; i++) m.box([0, 1.62 + 0.032 * i, 1.024], [0.374, 0.019, 0.025], "joint");
  m.partId("terminal.bundle", "conduit");
  for (let i = 0; i < 7; i++) {
    const x = 0.047 * (i - 3);
    m.box([x, 1.947, 1.016], [0.032, 0.291, 0.042], i % 2 ? "dark" : "strut");
    m.box([x, 2.095, 1.158], [0.032, 0.043, 0.301], "dark");
    m.box([x, 0.97, 1.009], [0.022, 0.24, 0.05], i % 2 ? "joint" : "strut");
    m.box([x, 0.848, 0.954], [0.022, 0.043, 0.154], "dark");
    if (d.tier >= 3)
      for (let j = 0; j < 3; j++)
        m.box([x, 1.89 + j * 0.086, 0.985], [0.043, 0.013, 0.022], "trim");
  }
}

function lining(m: Cabinet, d: Detail, sign: number) {
  const root = "liner." + (sign < 0 ? "left" : "right");
  const h = deck - slab - cabinFloor;
  m.partId(root, "wall");
  m.box(
    [sign * (halfWidth + 0.032), cabinFloor + h / 2, 0],
    [0.064, h, 2 * halfLength],
    "shell",
    true,
  );
  if (d.tier > 0) {
    m.partId(root + ".quilting", "lattice");
    quilting(
      m,
      side([sign * (halfWidth - 0.002), cabinFloor + h / 2, 0], -sign),
      2 * halfLength - 0.03,
      h - 0.024,
    );
    m.partId(root + ".cabinet", "cabinet");
    // Cabinet stays out of the rear access corridor. Recessed pulls and
    // stamped trim face inwards; they’re legible from the opposite seat.
    const x = sign * (halfWidth - 0.063);
    m.box([x, 1.375, 0.977], [0.131, 1.228, 0.82], "detail");
    for (let j = 0; j < 2; j++) {
      const y = 1.829 - j * 0.257;
      m.box([x - sign * 0.083, y, 0.953], [0.069, 0.183, 0.502], "trim");
      m.box([x - sign * 0.114, y, 0.953], [0.051, 0.111, 0.391], "strut");
    }
    m.partId(root + ".fan", "vent");
    spindle(m, "trim", side([x - sign * 0.104, 1.115, 0.955], -sign), 0.212, 0.112, d.sides);
    spindle(m, "joint", side([x - sign * 0.161, 1.115, 0.955], -sign), 0.162, 0.033, d.sides);
    if (d.tier >= 2)
      for (let i = -3; i <= 3; i++)
        m.box(
          [x - sign * 0.18, 1.115 + i * 0.04, 0.955],
          [0.015, 0.018, Math.sqrt(0.31 ** 2 - (i * 0.08) ** 2)],
          "strut",
        );
  }

  m.partId(root + ".slit", "frame");
  const cx = sign * 1.014,
    z = halfLength + 0.029;
  // The paired openings remain clear holes, not fake dark rectangles.
  m.box([sign * 1.541, 1.431, z], [0.158, 0.364, 0.058], "detail", true);
  for (const k of [-1, 1]) {
    m.box([cx, 1.431 + k * 0.177, halfLength - 0.014], [0.793, 0.044, 0.069], "trim", true);
    m.box([cx + 0.384 * k, 1.431, halfLength - 0.014], [0.043, 0.311, 0.069], "trim", true);
  }
  m.partId(root + ".shelf", "console");
  m.box([cx, 0.89, 1.361], [1.025, 0.196, 0.531], "detail", true);
  m.box([cx, 1.017, 1.361], [0.975, 0.068, 0.522], "shell", true);
  m.partId(root + ".brow", "overhead");
  m.box([sign * 0.861, 1.811, 1.401], [1.31, 0.196, 0.453], "trim", true);
  if (d.tier > 0) {
    for (let i = 0; i < 7; i++) {
      const u = sign * (0.365 + i * 0.166);
      spindle(
        m,
        i % 3 === 0 ? "gloss" : "dark",
        fore([u, 1.812, 1.161]),
        0.041,
        0.036,
        d.sides / 2,
      );
      if (d.tier >= 2)
        spindle(m, i === 4 ? "light" : "strut", fore([u, 1.812, 1.139]), 0.021, 0.01, d.sides / 2);
    }
    m.partId(root + ".shelfBank", "switch");
    for (let j = 0; j < 3; j++) {
      const x = cx + (j - 1) * 0.218;
      m.box([x, 1.077, 1.261], [0.189, 0.056, 0.244], "trim");
      for (let i = 0; i < 3; i++)
        m.box(
          [x + (i - 1) * 0.051, 1.11, 1.221],
          [0.036, 0.02, 0.059],
          i === j ? "emblem" : "strut",
        );
    }
  }
}

export function drawCabin(m: Cabinet, d: Detail) {
  m.partId("floor", "floor");
  m.box([0, cabinFloor / 2, 0], [2 * halfWidth, cabinFloor, 2 * halfLength], "detail", true);
  const roof = deck - slab;
  m.partId("aft", "wall");
  m.box(
    [0, (roof + cabinFloor) / 2, -halfLength - 0.031],
    [2 * halfWidth, roof - cabinFloor, 0.062],
    "shell",
    true,
  );
  if (d.tier > 0) {
    m.partId("aft.seams", "lattice");
    quilting(
      m,
      fore([0, (roof + cabinFloor) / 2, -halfLength + 0.002]),
      2 * halfWidth - 0.03,
      roof - cabinFloor - 0.022,
    );
  }
  m.partId("front", "wall");
  const z = halfLength + 0.029;
  m.box(
    [0, (1.249 + cabinFloor) / 2, z],
    [2 * halfWidth, 1.249 - cabinFloor, 0.058],
    "shell",
    true,
  );
  m.box([0, (roof + 1.613) / 2, z], [2 * halfWidth, roof - 1.613, 0.058], "shell", true);
  m.box([0, 1.431, z], [1.179, 0.364, 0.058], "shell", true);
  for (const sign of [-1, 1]) {
    lining(m, d, sign);
    station(m, d, sign);
  }
  instrumentPanel(m, d);
  if (d.tier >= 1) {
    m.partId("floor.tread", "rib");
    for (let i = -5; i <= 5; i++) {
      m.box([i * 0.263, cabinFloor + 0.001, 0], [0.009, 0.002, 3.202], "trim");
    }
    for (let j = -5; j <= 5; j++)
      m.box([0, cabinFloor + 0.0015, j * 0.28], [3.18, 0.003, 0.009], "trim");
    if (d.tier >= 3) {
      m.partId("floor.studs", "rib");
      for (let i = -4; i <= 4; ++i)
        for (let j = -4; j <= 4; ++j)
          spindle(
            m,
            "gloss",
            top([i * 0.263 + 0.019, cabinFloor + 0.002, j * 0.28 + 0.019]),
            0.009,
            0.005,
            6,
          );
    }
  }
}
