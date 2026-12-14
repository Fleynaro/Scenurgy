import type { Inputs, V, Stock } from "../../catalog/stock";
import { legs, apron } from "../../catalog/joints";
import { row, side, sides, type JointOperation, type Workshop } from "../../catalog/workshop";
import { controls } from "./controls";

/** Two telescoping rails pull the halves clear before the lift brings the
 * centre leaves to the same height. Reversal follows the same stroke in
 * reverse: the travelling insert must clear *both* edge mouldings before
 * the end halves can telescope. No geometry is added at the open stop.
 * @param b - Interactive workshop in metres.
 * @param p - Checked proportions and initial tabletop span.
 */
export function telescopingTable(b: Workshop, p: Inputs<typeof controls>) {
  const { width: w, height: h, depth: d } = p;
  // A zero extension is the folded presentation, not stock 0 metres
  // thick. Keep the standard insert kit below its unbroken tabletop.
  const initial = p.extension === 0 ? 0 : 1;
  const extra = w * (p.extension || controls.extension.initial);
  const t = h * p.slab;
  const g = Math.min(w, d) * 0.049;
  const raised = h - t;
  const lift = t * (1 + p.lip) + 0.004;
  const base = raised - lift - g;
  const span = w * (1 - 2 * p.overhang);
  const stem = Math.min(0.04 * w, 0.6 * extra);
  // Keep all four feet stationary. The two vertical guides beneath the
  // base straddle the central lift columns without crossing their stroke.
  legs(b, p, [span, base, 0.77 * d], g);
  apron(b, span, base, d * 0.77, p.rail * h, g);
  for (const s of sides) {
    b.board(
      "slide.guide." + side(s),
      "metal",
      [0, base + 0.42 * g, s * 0.25 * d],
      [0.88 * w, 0.84 * g, 0.05 * d],
    );
    b.board(
      "apron.guide." + side(s),
      "wood",
      [s * (stem * 0.5 + 0.012 * w), base - lift / 2, 0],
      [0.024 * w, lift, 0.77 * d],
    );
  }

  // This single actuator owns all three assemblies. The bind pose may
  // be folded or extended, but a partially operated state never re-plans
  // the base, rail length, insert count or phase break.
  const strokes = new Map<string, readonly JointOperation[]>();
  const slide = [0, 0.72] as const;
  const raise = [0.72, 1] as const;
  const fit = (
    id: string,
    stock: Stock,
    origin: V,
    size: V,
    delta: V,
    phase: readonly [number, number],
    trim = false,
  ) => {
    strokes.set(id, [{ kind: "translate", phase, delta }]);
    const [x, y, z] = origin;
    b.board(
      id,
      stock,
      [x + initial * delta[0], y + initial * delta[1], z + initial * delta[2]],
      size,
      [0, 0, 0],
      trim ? 1 : 2,
    );
  };
  b.moving(
    {
      id: "extend",
      path: ["table", "leaves"],
      label: "Extend dining table",
      durationTicks: 100,
      initial,
      motion: strokes,
    },
    () => {
      for (const s of sides) {
        const outward: V = [(s * extra) / 2, 0, 0];
        fit(
          "leaf." + side(s),
          "inset",
          [(s * w) / 4, h - t / 2, 0],
          [0.499 * w, t, d],
          outward,
          slide,
        );
        for (const z of sides) {
          const id = side(s) + "." + side(z);
          // Keep the vertical end shoes outside the entire stowed tray,
          // even with maximum extension and minimum end setback.
          fit(
            "slide.rail." + id,
            "metal",
            [s * 0.24 * w, base + 0.465 * g, z * 0.2 * d],
            [0.43 * w, 0.93 * g, 0.05 * d],
            outward,
            slide,
          );
          fit(
            "slide.shoe." + id,
            "metal",
            [s * 0.434 * w, raised - (lift + 0.07 * g) / 2, z * 0.2 * d],
            [0.03 * w, lift + 0.07 * g, 0.05 * d],
            outward,
            slide,
          );
          if (p.lip > 0)
            fit(
              "moulding." + id,
              "wood",
              [(s * w) / 4, raised - (t * p.lip) / 2, z * 0.46 * d],
              [0.494 * w, t * p.lip, 0.051 * d],
              outward,
              slide,
              true,
            );
        }
      }
      const low = raised - lift;
      const up: V = [0, lift, 0];
      row(p.leaves, (extra * (1 - 1 / p.leaves)) / 2, (x, i) => {
        fit(
          "insert." + String(i),
          "inset",
          [x, low + t / 2, 0],
          [(0.995 * extra) / p.leaves, t, d],
          up,
          raise,
        );
      });
      for (const s of sides) {
        fit(
          "slide.tray." + side(s),
          "metal",
          [0, low - 0.325 * g, s * 0.123 * d],
          [0.992 * extra, 0.65 * g, 0.035 * d],
          up,
          raise,
        );
        fit(
          "slide.post." + side(s),
          "metal",
          [0, low - 0.65 * g - (lift + 0.4 * g) / 2, s * 0.123 * d],
          [stem, lift + 0.4 * g, 0.035 * d],
          up,
          raise,
        );
        if (p.lip > 0)
          fit(
            "moulding.centre." + side(s),
            "wood",
            [0, low - (t * p.lip) / 2, s * 0.46 * d],
            [0.992 * extra, t * p.lip, 0.051 * d],
            up,
            raise,
            true,
          );
      }
    },
  );
  b.mount("table", [0, h, 0]);
}
