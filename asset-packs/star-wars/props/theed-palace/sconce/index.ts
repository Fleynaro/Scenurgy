import { model } from "../model";
import { block, turned } from "../profiles";

/** This item alone uses a wall-centred datum. The rear plate is at Z=0;
 * its outward normal is +Z. A luminous finish does not allocate a light. */
export const sconce = model(
  "sconce",
  "Palace sconce",
  "Twin opal diffusers with rounded terminals, fine metal end rings and a wall stem.",
  [0.2, 1.16, 0.28],
  { stone: 0x988267, glow: 0xffe7b2, trim: 0xb79c66, dark: 0x564732 },
  {
    intensity: [1.1, 0, 3, 0.01, "Opal emission"],
    belt: [0.146, 0.08, 0.26, 0.001, "Belt height"],
    bulb: [0.43, 0.28, 0.46, 0.01, "Diffuser radius"],
    end: [0.069, 0.035, 0.12, 0.001, "Cap rise"],
    studs: [true, "Plate studs"],
    bands: [2, 0, 4, 1, "End bands"],
    stem: [0.17, 0.12, 0.22, 0.01, "Stem width"],
  },
  [
    ["Marble column", "Ivory double-ended fixture.", {}],
    [
      "Blue hour",
      "Cool, narrow light with dark cuffs.",
      { glow: 0xb9dfff, stone: 0x465064, bands: 3, bulb: 0.36, intensity: 0.88 },
    ],
    [
      "Unlit bronze",
      "Opaque, non-emitting milk glass.",
      { intensity: 0, belt: 0.21, bands: 0, glow: 0xebddbd, stone: 0x825d37 },
    ],
  ],
  (d, p) => {
    const z = 0.644,
      r = p.bulb,
      b = r * 0.707,
      t = p.belt;
    d.add("plate", "socket", "dark", block(0, 0, 0.052, 0.789, t * 1.37, 0.104, 0.18), {
      solid: true,
    });
    d.add("bracket", "stem", "stone", block(0, 0, 0.332, p.stem, t * 0.64, 0.468));
    d.add(
      "cuff",
      "band",
      "stone",
      turned(
        [
          [-t / 2, 0.5, 0.356, 0, z],
          [t / 2, 0.5, 0.356, 0, z],
        ],
        24,
      ),
      { solid: true },
    );
    for (const k of [-1, 1]) {
      const id = k < 0 ? "lower" : "upper",
        a = 0.5 - p.end;
      d.add(
        id,
        "shade",
        "glow",
        turned(
          [
            [(k * t) / 2, r, b, 0, z],
            [k * a, r, b, 0, z],
            [k * (a + p.end * 0.38), r * 0.93, b * 0.93, 0, z],
            [k * (a + p.end * 0.72), r * 0.69, b * 0.69, 0, z],
            [k * (a + p.end * 0.94), r * 0.35, b * 0.35, 0, z],
            [k * 0.5, r * 0.09, b * 0.09, 0, z],
          ],
          24,
        ),
        { solid: true },
      );
      if (p.studs)
        d.add(
          id + ".bolt",
          "knob",
          "trim",
          block(0, k * t * 0.545, 0.113, 0.104, 0.015, 0.023, 0.33),
          { last: 0 },
        );
      for (let i = 0; i < p.bands; i++) {
        const y = k * (a - 0.004 - 0.012 * i);
        d.add(
          id + ".ring" + String(i),
          "band",
          "trim",
          turned([
            [y - 0.002, r + 0.012, b + 0.009, 0, z],
            [y + 0.002, r + 0.012, b + 0.009, 0, z],
          ]),
          { last: i === 0 ? 1 : 0 },
        );
      }
    }
  },
);
