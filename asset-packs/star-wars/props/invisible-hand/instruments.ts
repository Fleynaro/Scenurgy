import { arc, block, medallion, type Profile } from "../shared/profiles";
import type { Workshop } from "./stock";
import type { Finish } from "./identity";

/** Build static, abstract meter graphics as real raised surfaces. The operator
 * looks down -Z in this one-panel frame. Its bounds are x/y ±.5; surface z=0.
 * A shared projection is applied equally to the bezel, dials and their ticks,
 * so an inclined display never receives floating stickers or loses its IDs. */
export function instruments(
  d: Workshop,
  id: string,
  project: (p: Profile) => Profile,
  rows: number,
  keys: number,
  ink: Finish,
  wide = false,
) {
  const panel = (x: number, y: number, z: number, w: number, h: number, t: number) =>
    project(block(x, y, z, w, h, t));
  d.add(id + ".glass", "panel", "shadow", panel(0, 0, 0, 1, 1, 0.012));
  const first = wide ? -0.45 : -0.402;
  // A wide bank is on the side of the central desk; each has a round gauge
  // at either end with a ribbon of independently addressable traces between.
  const gauges = wide ? [-0.387, 0.387] : [0];
  for (const [i, x] of gauges.entries()) {
    const tag = id + ".dial" + String(i),
      rx = wide ? 0.069 : 0.14,
      ry = wide ? 0.315 : 0.166,
      y = wide ? 0.025 : 0.134;
    d.add(tag + ".face", "dial", ink, project(medallion(x, y, rx, ry, 0.006, 0.014)), { last: 1 });
    d.add(
      tag + ".inside",
      "dial",
      "shadow",
      project(medallion(x, y, 0.759 * rx, 0.759 * ry, 0.013, 0.017)),
      { last: 1 },
    );
    d.add(
      tag + ".arc",
      "ring",
      "blue",
      project(
        arc("front", [x, y], [rx * 1.227, ry * 1.227], [-0.47, 3.8], 0.909, 0.005, 0.017, 16),
      ),
      { last: 0 },
    );
    d.add(
      tag + ".core",
      "light",
      "warm",
      project(medallion(x, y, rx * 0.22, ry * 0.22, 0.016, 0.022)),
      { last: 0 },
    );
  }
  if (wide) {
    d.add(id + ".band", "readout", "blue", panel(0, 0.015, 0.011, 0.48, 0.307, 0.012));
    d.add(id + ".inset", "readout", "shadow", panel(0, 0.015, 0.019, 0.46, 0.228, 0.006), {
      last: 1,
    });
    for (let j = 0; j < rows; j++) {
      // Vary the bar length continuously across the display without branching on
      // any preset name. Repetition order is by reading direction, not mesh order.
      const y = 0.33 - ((j + 0.5) * 0.66) / rows;
      d.add(
        id + ".line" + String(j),
        "strip",
        j % 2 === 0 ? "warm" : ink,
        panel(0, y, 0.017, 0.146 + 0.304 * Math.abs(Math.sin(j * 0.8 + 0.31)), 0.102 / rows, 0.024),
        { last: 0 },
      );
    }
  } else {
    for (const sign of [-1, 1]) {
      d.add(
        id + (sign < 0 ? ".port" : ".starboard"),
        "readout",
        "blue",
        panel(sign * 0.331, 0.139, 0.011, 0.219, 0.447, 0.012),
      );
      for (let j = 0; j < rows; j++) {
        const y = 0.32 - (j * 0.362) / rows;
        d.add(
          id + (sign < 0 ? ".p" : ".s") + String(j),
          "strip",
          j === 0 ? "warm" : "shadow",
          panel(
            sign * 0.331,
            y,
            0.02,
            0.091 + 0.09 * Math.abs(Math.cos(j + sign)),
            0.143 / rows,
            0.01,
          ),
          { last: 0 },
        );
      }
    }
  }
  for (let i = 0; i < keys; i++) {
    const step = (-first * 2) / keys,
      x = first + step * (i + 0.5),
      y = wide ? -0.393 : -0.26;
    d.add(
      id + ".key" + String(i),
      "key",
      i % 3 === 0 ? "warm" : ink,
      panel(x, y, 0.015, step * 0.538, wide ? 0.044 : 0.085, 0.021),
      { last: i % 2 ? 0 : 1 },
    );
  }
}
