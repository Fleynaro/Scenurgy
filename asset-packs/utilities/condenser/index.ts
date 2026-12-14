import type { AssetConstruction } from "@scenurgy/asset-sdk";
import { pivots } from "../construction/motion";
import {
  colour,
  count,
  dial,
  finishes,
  metres,
  option,
  type Inputs,
} from "../construction/controls";
import { across, type Fixture, phase, pitch, roll, up } from "../construction/fixture";
import { register } from "../construction/provider";
const fields = {
  diameter: metres("Nominal fan diameter", 0.49, 0.27, 0.96),
  rows: count("Fan rows", 1, 1, 3),
  columns: count("Fan columns", 2, 1, 3),
  depth: metres("Casing depth", 0.44, 0.23, 1.2),
  border: dial("Margin / fan diameter", 0.12, 0.07, 0.29),
  side: dial("Service strip / fan diameter", 0.45, 0, 0.91),
  blades: count("Blades per fan", 6, 3, 10),
  chord: dial("Blade chord / radial cell", 0.67, 0.27, 0.88),
  sweep: dial("Blade sweep", 22, -34, 34, 1, "°"),
  hub: dial("Hub / fan radius", 0.22, 0.15, 0.35),
  rings: count("Circular guard wires", 5, 0, 8),
  struts: count("Guard spokes", 5, 0, 12),
  fins: count("Side radiator fins", 13, 3, 26),
  rails: option("Raised skid rails"),
  feet: metres("Foot height", 0.07, 0.025, 0.21, 0.005),
  label: option("Stamped access plaque"),
  signal: colour("Plaque insert", 0x67adbb),
  ...finishes(0xd1d5d2, 0x67757b, 0x24333e),
};
/** Condenser housing with recessed stationary rotors and wire safety guards.
 * Nothing moves or exchanges energy; the case is a single exterior asset. */
class CondenserBuilder {
  readonly fields = fields;
  /** @param p - Fan matrix. @param stock - Surveyed motor centres.
   * This is an indexed spin, not a fictitious perpetual drive. A half-blade
   * pitch after three turns leaves a visibly different final pose even for
   * a symmetric fan. Neither the recess nor the grille follows the rotor. */
  preview(p: Inputs<typeof fields>, stock: AssetConstruction) {
    const at = pivots(stock);
    return {
      joints: Array.from({ length: p.rows * p.columns }, (_, index) => {
        const row = Math.floor(index / p.columns),
          col = index % p.columns;
        const key = "fan." + String(row) + "." + String(col),
          motor = key + ".hub.motor";
        const parts = [
          motor,
          ...Array.from({ length: p.blades }, (_, i) => key + ".blade." + String(i)),
        ];
        return {
          id: "index",
          path: [key],
          label: "Fan " + String(row + 1) + " / " + String(col + 1),
          initial: 0,
          durationTicks: 240,
          stops: [
            { id: "start", label: "Initial index", value: 0 },
            { id: "turned", label: "Spin forward", value: 1 },
          ],
          motions: parts.map((root) => ({
            root,
            kind: "hinge" as const,
            axis: [0, 0, 1] as const,
            pivot: at(motor),
            radians: Math.PI * (6 + 1 / p.blades),
          })),
        };
      }),
    };
  }

  /** @param f - Current job. @param p - Fan array, case and finish controls. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const r = p.diameter / 2,
      pitchCell = p.diameter * (1 + p.border);
    const w = pitchCell * p.columns + 2 * r * p.side,
      h = pitchCell * p.rows,
      d = p.depth;
    const base = p.rails ? p.feet : 0,
      z = d / 2,
      g = Math.min(d * 0.038, r * 0.051),
      front = pitch(Math.PI / 2);
    if (p.rails)
      for (const sign of [-1, 1]) {
        const x = sign * w * 0.36,
          name = sign > 0 ? "right" : "left";
        f.foot(name, [x, 0, 0]);
        f.piece("skid", "foot", name, "inset", [x, base / 2, 0], [w * 0.082, base, d * 1.12]);
        f.piece(
          "skid",
          "rail",
          name,
          "trim",
          [x, base * 0.12, 0],
          [w * 0.107, base * 0.24, d * 1.21],
          { through: 1 },
        );
      }
    else f.foot("casing");
    f.piece("body", "case", "skin", "body", up(base + h / 2), [w, h, d]);
    f.piece("body", "visor", "hood", "body", up(base + h + g * 0.5), [w + 2 * g, g, d + 2 * g], {
      solid: false,
    });
    f.datum("rear", [0, base + h / 2, -z], pitch(-Math.PI / 2));
    for (const sign of [-1, 1]) {
      const x = sign * w * 0.5,
        side = sign < 0 ? "left" : "right";
      f.piece(side, "coil", "intake", "inset", [x, base + h * 0.5, 0], [g, h * 0.86, d * 0.82], {
        solid: false,
      });
      for (let i = 0; i < p.fins; i++)
        f.piece(
          side,
          "fin",
          i,
          "trim",
          [x + sign * g * 0.63, base + h * 0.5, across(i, p.fins) * d * 0.8],
          [g * 0.62, h * 0.86, (d * 0.31) / p.fins],
          { through: 1 },
        );
    }
    if (p.side > 0) {
      const x = w / 2 - r * p.side,
        width = 2 * r * p.side;
      f.piece(
        "panel",
        "door",
        "access",
        "trim",
        [x, base + h / 2, z + 0.3 * g],
        [width * 0.89, h * 0.94, 0.6 * g],
        { solid: false },
      );
      if (p.label) {
        f.piece(
          "panel",
          "plate",
          "mark",
          "signal",
          [x, base + h * 0.76, z + g * 0.69],
          [width * 0.72, r * 0.22, g * 0.18],
          { through: 1 },
        );
        for (let i = 0; i < 3; i++)
          f.piece(
            "panel",
            "rib",
            i,
            "inset",
            [x, base + h * 0.76 + r * 0.11 * across(i, 3), z + g * 0.85],
            [width * 0.47, r * 0.012, g * 0.16],
            { through: 0 },
          );
      }
      for (let i = 0; i < 5; i++)
        f.piece(
          "panel",
          "louver",
          i,
          "inset",
          [x, base + h * 0.21 + across(i, 5) * r * 0.41, z + 0.67 * g],
          [width * 0.69, r * 0.038, g * 0.2],
          { through: 1 },
        );
    }
    for (let row = 0; row < p.rows; row++)
      for (let col = 0; col < p.columns; col++) {
        const group = "fan." + String(row) + "." + String(col);
        const x = (col + 0.5) * pitchCell - w / 2,
          y = base + (row + 0.5) * pitchCell;
        const pad = z + 0.35 * g,
          bladeZ = z + 1.09 * g,
          guard = z + 2 * g;
        f.turned(group, "disk", "recess", "inset", [x, y, pad], r, g * 0.7, {
          turn: front,
          solid: false,
        });
        f.turned(group, "rim", "bezel", "body", [x, y, z + 1.14 * g], r, 2.28 * g, {
          turn: front,
          bore: 0.92,
          solid: false,
        });
        const motor = r * p.hub;
        f.turned(group, "hub", "motor", "body", [x, y, z + 1.52 * g], motor, g * 1.77, {
          turn: front,
          solid: false,
        });
        for (let j = 0; j < p.blades; j++) {
          const a = phase(j, p.blades),
            distance = (motor + r * 0.81) / 2;
          const width = (p.chord * r * 2.7) / p.blades;
          // Sweep the blade about its own radial station; independent rotor
          // sectors remain readable through the true openings in the grill.
          f.piece(
            group,
            "blade",
            j,
            "trim",
            [x + distance * Math.cos(a), y + distance * Math.sin(a), bladeZ],
            [r * 0.88 - motor, width, g * 0.69],
            { turn: roll(a + (p.sweep * Math.PI) / 180), solid: false },
          );
        }
        const stride = (r * 0.92 - motor) / (p.rings + 1),
          wire = Math.min(g * 0.39, stride * 0.33);
        for (let j = 0; j < p.rings; j++) {
          const radius = motor + (j + 1) * stride;
          f.turned(group, "guard", j, "body", [x, y, guard], radius, wire, {
            turn: front,
            bore: 1 - wire / radius,
            through: 0,
          });
        }
        for (let j = 0; j < p.struts; j++) {
          const a = phase(j, p.struts),
            distance = r * 0.51;
          f.piece(
            group,
            "grille",
            j,
            "body",
            [x + distance * Math.cos(a), y + distance * Math.sin(a), guard + wire * 0.61],
            [r * 0.89, wire * 1.44, wire],
            { turn: roll(a), through: 1 },
          );
        }
      }
  }
}
export default register(new CondenserBuilder(), {
  id: "condenser",
  name: "Condenser housing",
  category: "Service stock",
  kg: 87,
  description:
    "Exterior cooling shell with individually modelled stationary rotors, guards and side fins.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Twin fan", "Skid mounted pair with steel guards.", {}],
    [
      "Old wall box",
      "Weathered single fan, no feet and a deep service strip.",
      {
        columns: 1,
        rails: false,
        diameter: 0.39,
        side: 0.61,
        wear: 0.86,
        blades: 4,
        struts: 3,
        body: 0xbbaa8e,
        trim: 0x566766,
      },
    ],
    [
      "Rooftop tower",
      "Six separate, guarded rotors and a louvered service bay.",
      {
        rows: 3,
        columns: 2,
        diameter: 0.66,
        depth: 0.83,
        rings: 6,
        fins: 22,
        blades: 7,
        side: 0.68,
        body: 0x83929d,
        trim: 0xc0ccd1,
      },
    ],
    [
      "Silent alloy",
      "Slim dark enclosure with blue rotors and radial bars.",
      {
        columns: 3,
        side: 0,
        depth: 0.31,
        rings: 0,
        struts: 10,
        sweep: -22,
        blades: 5,
        trim: 0x7fbed4,
        body: 0x35434e,
        inset: 0x151f25,
        gloss: 0.77,
      },
    ],
  ],
});
