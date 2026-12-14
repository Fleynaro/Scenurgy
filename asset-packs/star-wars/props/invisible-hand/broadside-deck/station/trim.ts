import type { Vec3 } from "@scenurgy/contracts";
import { arc, block, medallion, type Profile } from "../../../shared/profiles";
import type { Decor } from "../workshop";

interface Casing {
  readonly breadth: number;
  readonly crownHeight: number;
  readonly face: number;
  readonly border: number;
  readonly panel: boolean;
  readonly trim: boolean;
  readonly ribs: number;
}

/** @param x - Local centre. @param y - Mid-height. @param z - Supporting
 * plane. @param w - Span. @param h - Height. @param depth - Signed offset.
 * @returns One closed embossed plate. Real bevels break the highlight;
 * nothing on the underlying material has baked shadows or painted seams. */
function bevel(x: number, y: number, z: number, w: number, h: number, depth: number): Profile {
  const bevel = Math.min(0.19 * w, 0.24 * h, Math.abs(depth) * 0.85);
  return {
    rows: [-0.1, 0.45, 1].map((t) => {
      const inset = t === 1 ? bevel : 0,
        a = w / 2 - inset,
        b = h / 2 - inset;
      const c = Math.min(a, b) * 0.38;
      return [
        [-a + c, -b],
        [a - c, -b],
        [a, -b + c],
        [a, b - c],
        [a - c, b],
        [-a + c, b],
        [-a, b - c],
        [-a, -b + c],
      ].map(([u = 0, v = 0]): Vec3 => [x + u, y + v, z + depth * t]);
    }),
  };
}

/** @param d - Preview cut list. @param p - Actual panel dimensions.
 * @param r - Elliptical surround's minor radius. @param cx - Bend centre X.
 * @param cy - Bend centre Y. @param rx - Outer bend X radius. @param ry - Outer bend Y radius.
 * Geometry lives in the existing panel's range, so a picked embossed detail
 * still resolves to the panel and the finish batch count stays constant. */
export function dressCasing(
  d: Decor,
  p: Casing,
  r: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
) {
  const ultra = d.quality === "ultra",
    half = p.breadth / 2,
    h = p.crownHeight;
  const start = -p.face + p.border * 1.34 + 0.04,
    span = cx - start;
  // Let a change in overhang or rib density alter the cadence. Clipping the
  // first plate to the start of the parallel section clears the raked edge.
  const panels = Math.max(3, Math.round(span / 0.86));
  const pitch = span / panels;
  for (const side of [-1, 1]) {
    const id = side > 0 ? "near" : "far",
      z = side * half,
      field = z - side * 0.02;
    const trim = "hood.ledge" + String(side);
    for (let j = 0; j < panels; j++) {
      const centre = start + (j + 0.5) * pitch;
      d.relief(
        "hood.brow0",
        bevel(centre, h - p.border * 0.56, z, pitch - 0.037, p.border - 0.14, side * 0.043),
      );
      if (ultra) {
        // An integrated folded return and pressed fastener impressions, not
        // independent controls. The outer plate still owns these highlights.
        for (const k of [-1, 1]) {
          d.relief(
            "hood.brow0",
            medallion(
              centre + k * (pitch / 2 - 0.09),
              h - p.border * 0.56,
              0.026,
              0.026,
              z + side * 0.041,
              z + side * 0.059,
              12,
            ),
          );
        }
        d.relief(
          trim,
          block(centre, h - 0.068, z + side * 0.028, pitch - 0.094, 0.036, 0.034, 0.32),
        );
      }
    }
    for (let j = 0; j < 5; j++) {
      const a = (j * Math.PI) / 10,
        gap = 0.009;
      d.relief(
        "hood.curve0",
        arc(
          "front",
          [cx, cy],
          [rx, ry],
          [a + gap, a + Math.PI / 10 - gap],
          0.986,
          z - side * 0.002,
          z + side * 0.04,
          ultra ? 14 : 8,
        ),
      );
    }
    // Keep the lifted plated bezel inside the actual visible annulus between
    // the two ellipses. Each sector touches the steel rather than floating.
    const sectors = Math.max(8, p.ribs + 3),
      step = (Math.PI * 2) / sectors;
    for (let j = 0; j < sectors; j++) {
      const a = j * step;
      d.relief(
        id + ".border",
        arc(
          "front",
          [-0.24, 2.33],
          [r * 1.57 * 0.995, r * 0.995],
          [a + 0.011, a + step - 0.011],
          0.963,
          field - side * 0.006,
          field + side * 0.031,
          ultra ? 12 : 6,
        ),
      );
      if (ultra)
        d.relief(
          id + ".border",
          medallion(
            -0.24 + r * 1.57 * 0.976 * Math.cos(a + step / 2),
            2.33 + r * 0.976 * Math.sin(a + step / 2),
            0.019,
            0.019,
            field + side * 0.029,
            field + side * 0.046,
            12,
          ),
        );
    }
    for (const [k, x, y, size] of [
      [0, -1.52, 2.49, 0.28],
      [1, 0.86, 2.91, 0.32],
      [2, 1.62, 1.57, 0.181],
    ] as const) {
      const face = z + side * 0.212;
      d.relief(
        id + ".plug" + String(k),
        medallion(
          x,
          y,
          size * 0.51,
          size * 0.51,
          face - side * 0.005,
          face + side * 0.031,
          ultra ? 40 : 24,
        ),
      );
      if (ultra)
        d.relief(
          id + ".plug" + String(k),
          bevel(x, y, face + side * 0.031, size * 0.74, size * 0.23, side * 0.016),
        );
    }
    if (p.panel) {
      const face = z + side * 0.203;
      for (const k of [-1, 1])
        d.relief(id + ".trim", bevel(0.08 + k * 0.526, 1.69, face, 0.105, 0.525, side * 0.03));
      if (ultra)
        for (let j = 0; j < 7; j++)
          d.relief(id + ".trim", bevel(-0.27 + 0.116 * j, 1.537, face, 0.073, 0.128, side * 0.029));
    }
    if (ultra) {
      const edge = side * (half + 0.751);
      for (const k of [-1, 1]) {
        d.relief(
          "foot.recess" + String(side),
          bevel(k * 2.96, 0.535, edge, 0.225, 0.136, side * 0.019),
        );
      }
    }
  }
}
