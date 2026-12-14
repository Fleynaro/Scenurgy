import type { Vec3 } from "@scenurgy/contracts";
import { panelFrame } from "../../shared/instrument-face";
import { add, across, mul, up } from "../../shared/sheet-metal";
import { mix, sides, type Frame, type Metal } from "./frame";

type Station = (t: number, y: number, depth?: number) => Vec3;

/** @param face - Unscaled console, station zero at the pilot's elbow.
 * @param t - Centre of a single rocker in that console.
 * @param pressed - Which end is down in the authored drawing.
 * @returns A switch, a separate aperture and a bezel footprint. Travel stays
 * within the switch's original 42 mm envelope even with nine fitted side by
 * side. Only the narrow window uses the emissive lacquer. */
export function rocker(face: Station, t: number, pressed: boolean) {
  const { u, v, n, at, strip } = panelFrame(face(t, 0.105), face(t, 0.105, 0.02));
  const height = (y: number) => 0.025 + y * (pressed ? 0.34 : -0.34);
  const body = (m: Metal) => {
    // The stem seats through the larger foot and into the metal bank.
    const corners = (x: number, y: number, top: boolean) => at(x, y, top ? height(y) : -0.001);
    const a = 0.021,
      b = 0.017;
    for (const sign of sides) {
      const x = a * sign,
        y = b * sign;
      m.sheet(
        mul(u, sign),
        corners(x, -b, false),
        corners(x, b, false),
        corners(x, b, true),
        corners(x, -b, true),
      );
      m.sheet(
        mul(v, sign),
        corners(-a, y, false),
        corners(a, y, false),
        corners(a, y, true),
        corners(-a, y, true),
      );
    }
    m.sheet(
      n,
      corners(-a, -b, true),
      corners(a, -b, true),
      corners(a, b, true),
      corners(-a, b, true),
    );
    strip(m, 0, 0, 0.003, 0.053, 0.046);
  };
  const lamp = (m: Metal) => {
    const q = (x: number, y: number) => at(x, y, height(y) + 0.001);
    m.sheet(n, q(-0.013, 0.005), q(0.013, 0.005), q(0.013, 0.011), q(-0.013, 0.011));
  };
  return { body, lamp };
}

/** @param m - Rolled steel cheek of the dial.
 * @param face - Sloping bank frame. @param t - Centre station.
 * @param fine - Include the second calibration line and ventilation slots.
 * Printed strokes and the tiny circular collars remain part of the dial
 * casting. The face genuinely recedes behind its ferrule, at any camera. */
export function fascia(m: Metal, face: Station, t: number, fine: boolean) {
  const { u, v, at, strip } = panelFrame(face(t, 0.298), face(t, 0.298, 0.01));
  for (const x of [-0.0295, 0, 0.0295]) m.ring(at(x, 0, 0.002), u, v, 0.011, 0, 8);
  for (const d of sides) {
    strip(m, 0.053 * d, -0.084, 0.002, 0.018, 0.003);
    if (fine) strip(m, 0.058 * d, -0.093, 0.002, 0.008, 0.002);
  }
  // A real engraved scale strip above the indicators, not a text texture.
  strip(m, 0, 0.027, 0.002, 0.11, 0.002);
  for (let k = -4; k <= 4; k++)
    strip(m, k * 0.012, 0.034, 0.002, 0.005, k % 2 === 0 ? 0.01 : 0.006);
  if (fine) for (let k = -3; k <= 3; k++) strip(m, k * 0.014, 0.084, 0.002, 0.009, 0.015, 0.235);
}

/** @param m - Cast instrument hood. @param at - Local drawing translated by stance.
 * @param fine - Secondary folded ventilation lips. The lamp colours never
 * enter the pigment; all relief is geometry sharing the cast-metal draw. */
export function shroud(m: Metal, at: Frame["at"], fine: boolean) {
  m.box(at(0, 0.419, 5.401), [0.771, 0.051, 0.438]);
  for (const side of sides) {
    m.box(at(side * 0.193, 0.445, 5.354), [0.318, 0.005, 0.167]);
    for (let i = 0; i < (fine ? 13 : 8); i++) {
      const x = side * (0.063 + i * (fine ? 0.021 : 0.036));
      const edge = at(x, 0.448, 5.301);
      // Bent louvres have a bright leading edge under grazing light.
      m.sheet(
        up,
        edge,
        add(edge, [0.011, 0.007, 0]),
        add(edge, [0.011, 0.007, 0.105]),
        add(edge, [0, 0, 0.105]),
      );
      if (fine)
        m.sheet(
          across,
          add(edge, [0.011, 0.007, 0]),
          add(edge, [0.013, 0, 0]),
          add(edge, [0.013, 0, 0.105]),
          add(edge, [0.011, 0.007, 0.105]),
        );
    }
    m.box(at(side * 0.351, 0.397, 5.183), [0.023, 0.051, 0.055]);
  }
}

/** @param m - Existing rubber part. @param a - Stem. @param b - Head.
 * @param fine - Add shallow finger scallops along the axis. Each station
 * uses a continuous strip; hidden caps between stations are never emitted. */
export function handrest(m: Metal, a: Vec3, b: Vec3, fine: boolean) {
  const n = fine ? 24 : 16;
  const stations = [
    [0, 0.031],
    [0.06, 0.037],
    [0.2, 0.038],
    ...(fine
      ? ([
          [0.28, 0.033],
          [0.37, 0.036],
          [0.46, 0.033],
          [0.55, 0.036],
          [0.64, 0.033],
        ] as const)
      : []),
    [0.74, 0.036],
    [0.84, 0.041],
    [0.94, 0.038],
    [1, 0.031],
    [1.027, 0.022],
  ] as const;
  let prev = a,
    radius = 0.031;
  for (const [t, r] of stations.slice(1)) {
    const point = mix(a, b, t);
    m.tube(prev, point, radius, r, n, false);
    prev = point;
    radius = r;
  }
  const { u, v } = panelFrame(a, b, [0, 0, 1]);
  m.ring(prev, u, v, radius, 0, n);
  m.ring(a, v, u, 0.031, 0, n);
}

/** @param m - One trim row. @param at - Shared drawing. @param sign - Bank.
 * Inset hardware follows the actual 158 mrad recline and the seat slide.
 * @param z - Live seat datum. The light catches the shoulder webbing buckle
 * on its angled faces without adding an independent material slot. */
export function buckle(m: Metal, at: Frame["at"], sign: number, z: number) {
  const h = 0.465;
  const anchor = at(sign * 0.155, h, z - 0.248 - 0.158 * (h - 0.312) + 0.019);
  for (const side of sides) {
    m.box(add(anchor, [side * 0.041, 0, 0]), [0.009, 0.083, 0.012], -0.158);
    m.box(add(anchor, [0, side * 0.037, -side * 0.006]), [0.079, 0.009, 0.012], -0.158);
  }
}
