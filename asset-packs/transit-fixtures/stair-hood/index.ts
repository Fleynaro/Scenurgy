import { practicals } from "../construction/practicals";
import {
  cement,
  count,
  dial,
  finish,
  flag,
  glazing,
  lighting,
  m,
  markings,
  type Assignment,
} from "../construction/controls";
import { fixture } from "../construction/provider";
import { turn, type Survey } from "../construction/survey";

const schema = {
  width: m("Clear throat", 2.6, 1.5, 5),
  run: m("Covered opening", 4.5, 2, 9),
  height: m("Springline", 2.6, 2.25, 3.6),
  crown: m("Arch rise", 0.84, 0.24, 1.9),
  gauge: m("Post width", 0.115, 0.08, 0.18, 0.005),
  bays: count("Side bays", 4, 1, 7),
  wall: m("Parapet height", 0.6, 0.22, 1.1),
  panes: flag("Side glazing"),
  skylight: flag("Translucent roof"),
  rear: flag("Rear guard"),
  rails: count("Side handrails", 2, 0, 3),
  fascia: flag("Entrance lintel"),
  lights: count("Soffit lights", 2, 0, 6),
  lip: m("Roof overhang", 0.26, 0, 0.6),
  liner: dial("Vault wall / outer radius", 0.047, 0.02, 0.17, 0.001),
  concrete: cement,
  ...finish,
  ...glazing,
  ...markings,
  ...lighting,
};
/** Exterior perimeter of a stair void; no pavement spanning the aperture.
 * The caller may supply a stair or keep the opening as an empty survey. */
class StairHood {
  /** @param w - Drawing at local sidewalk level. @param p - Editable widths,
   * vault section, support pattern and optional protective surfaces. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const g = p.gauge,
      x = (p.width + g) / 2,
      z = p.run / 2,
      y = p.height,
      span = p.width + 2 * g,
      step = (p.run - g) / p.bays;
    // A shared elliptical springline puts both roof lips exactly on the top
    // of the outer wall. The bore is a true opening, not a dark end decal.
    w.piece(
      "canopy.vault.skin",
      p.skylight ? "glass" : "steel",
      [0, y, 0],
      [span, p.crown, p.run + 2 * p.lip],
      { bore: 1 - p.liner },
      "vault",
    );
    for (let j = 0; j <= p.bays; j++) {
      const station = z - g / 2 - step * j;
      // Exposed edge ribs overlap the skin in depth only. The inner radius
      // nests below its soffit to keep a legible section from the front.
      w.piece(
        `canopy.rib.${String(j)}`,
        "steel",
        [0, y, station],
        [span + 0.04, p.crown + 0.03, g],
        { bore: 1 - p.liner - 0.048, solid: false },
        "vault",
      );
    }
    if (w.close)
      for (const side of [-1, 1]) {
        // Folded barge trim seats over the actual vault rim, and deliberately
        // follows the overhang instead of an assumed final bay position.
        const edge = side * (z + p.lip - 0.018);
        w.piece(
          `canopy.band.${String(side + 1)}`,
          "alloy",
          [0, y, edge],
          [span + 0.066, p.crown + 0.047, 0.042],
          { bore: 1 - p.liner - 0.037, last: 0 },
          "vault",
        );
      }
    for (const side of [-1, 1]) {
      const group = side < 0 ? "west" : "east",
        cx = side * x;
      w.piece(`${group}.sill.wall`, "concrete", [cx, p.wall / 2, 0], [g, p.wall, p.run], {
        bevel: 0.012,
      });
      w.piece(`${group}.rail.coping`, "alloy", [cx, p.wall + 0.025, 0], [g + 0.035, 0.05, p.run], {
        bevel: 0.009,
      });
      w.piece(`${group}.rail.spring`, "steel", [cx, y - 0.04, 0], [g, 0.08, p.run + 2 * p.lip], {
        bevel: 0.012,
      });
      for (let j = 0; j <= p.bays; j++) {
        const station = z - g / 2 - j * step;
        w.port(group + "." + String(j), [cx, 0, station], "bearing");
        w.piece(
          `${group}.post.${String(j)}`,
          "steel",
          [cx, (p.wall + y) / 2, station],
          [g, y - p.wall, g],
          { bevel: 0.009 },
        );
        w.piece(
          `${group}.collar.${String(j)}`,
          "alloy",
          [cx, p.wall + 0.092, station],
          [g + 0.017, 0.084, g + 0.015],
          { last: 0 },
        );
        if (w.close) {
          w.piece(
            `${group}.plate.saddle${String(j)}`,
            "alloy",
            [cx, y - 0.113, station],
            [g + 0.028, 0.066, g + 0.012],
            { last: 0, bevel: 0.004 },
          );
          if (w.ultra)
            for (const [k, dy] of [p.wall + 0.092, y - 0.113].entries()) {
              const edge = side * (x + g / 2 + (k === 0 ? 0.009 : 0.015));
              w.piece(
                `${group}.bolt.${String(j)}.${String(k)}`,
                "steel",
                [edge, dy, station],
                [0.025, 0.025, 0.009],
                { last: 0, rotation: turn(1, Math.PI / 2) },
                "pin",
              );
            }
          // Avoid clamping through an absent pane. Each pressure strip is
          // centred on the real post, never beyond its clear bay width.
          if (w.ultra && p.panes) {
            w.piece(
              `${group}.rail.cap${String(j)}`,
              "alloy",
              [side * (x + g / 2 + 0.001), (p.wall + y) / 2, station],
              [0.006, y - p.wall - 0.32, g * 0.45],
              { last: 0, bevel: 0.002 },
            );
          }
        }
        if (j < p.bays && p.panes)
          w.piece(
            `${group}.pane.${String(j)}`,
            "glass",
            [cx, (p.wall + y - 0.03) / 2, station - step / 2],
            [0.018, y - p.wall - 0.13, step - g],
          );
      }
      // Handrails sit against the inner wall so a closed passage is never
      // manufactured by a collision box stretching between both sides.
      for (let j = 0; j < p.rails; j++)
        w.piece(
          `${group}.rail.${String(j)}`,
          "alloy",
          [side * (p.width / 2 - 0.018), 0.75 + 0.19 * j, 0],
          [0.055, 0.055, p.run],
          {},
          "pin",
        );
    }
    if (p.rear)
      w.piece(
        "end.pane.guard",
        p.panes ? "glass" : "steel",
        [0, 0.59, -z + g / 2],
        [p.width, 1.18, g],
      );
    if (p.fascia) {
      const front = z + p.lip;
      w.piece("entry.fascia.header", "steel", [0, y - 0.105, z - g / 2], [span, 0.21, g], {
        bevel: 0.012,
      });
      w.piece(
        "entry.stripe.line",
        "stripe",
        [0, y - 0.06, z + 0.004],
        [span * 0.97, 0.042, 0.009],
        { solid: false },
      );
      // Three diminishing bars form a simple nonlinguistic lintel marker.
      for (let j = 0; j < 3; j++)
        w.piece(
          `entry.glyph.${String(j)}`,
          "lamp",
          [0, y - 0.105 - j * 0.031, z + 0.007],
          [0.4 - j * 0.1, 0.019, 0.014],
          { last: 1 },
        );
      if (w.close) {
        w.piece("entry.plate.legend", "alloy", [0, y - 0.139, z + 0.001], [0.5, 0.105, 0.008], {
          last: 0,
        });
        if (w.ultra)
          for (const s of [-1, 1])
            for (let i = 0; i < 4; i++) {
              w.piece(
                `entry.bar.${String(s + 1)}.${String(i)}`,
                "alloy",
                [s * (span * 0.38 - 0.039 * i), y - 0.139, z + 0.003],
                [0.018, 0.083, 0.011],
                { last: 0, rotation: turn(2, s * 0.3) },
              );
            }
      }
      w.port("sign", [0, y, front], "splice");
    }
    // Supported strips attach to the underside of the side beams.
    for (let j = 0; j < p.lights; j++)
      for (const side of [-1, 1])
        w.piece(
          `${side < 0 ? "west" : "east"}.lamp.${String(j)}`,
          "lamp",
          [side * (x - g / 2 - 0.006), y - 0.05, -z + ((j + 0.5) * p.run) / p.lights],
          [0.014, 0.04, (0.66 * p.run) / p.lights],
          { last: 1 },
        );
    w.port("mouth", [0, 0, z], "threshold");
    w.port("tail", [0, 0, -z], "threshold", turn(1, Math.PI));
  };
}
export default fixture({
  id: "stair-hood",
  name: "Stair entrance hood",
  category: "Passenger",
  description: "Barrel roof, visible stair void, glazing and independent guard rails.",
  kg: 1100,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new StairHood().draw,
  preview(p, stock, level) {
    // Each wall receives one bounded circuit irrespective of bay count.
    // The independent entrance glyph is signage, not another strip light.
    return practicals(
      p,
      stock,
      level,
      ["west", "east"].flatMap((side, i) =>
        Array.from({ length: p.lights }, (_, j) => ({
          lens: side + ".lamp." + String(j),
          label: i ? "Right soffit" : "Left soffit",
          offset: [i ? -0.04 : 0.04, -0.024, 0] as const,
        })),
      ),
      1.25 * p.height,
    );
  },
  presets: [
    ["Glazed arcade", "High translucent shell and paired rails.", {}],
    [
      "Foundry exit",
      "Low opaque canopy over a short open-sided cut.",
      {
        bays: 2,
        run: 3,
        panes: false,
        skylight: false,
        crown: 0.4,
        steel: 0x8a3425,
        wear: 0.61,
        rails: 3,
        lights: 0,
      },
    ],
    [
      "Long pavilion",
      "Wide portico with a deep curved roof.",
      {
        width: 4.6,
        run: 7.8,
        bays: 6,
        gauge: 0.16,
        lights: 6,
        crown: 1.5,
        glass: 0x7ba6bc,
        steel: 0xdadfda,
        alloy: 0x845f32,
      },
    ],
    [
      "Open transfer",
      "Unobstructed rear with an illuminated canopy.",
      {
        rear: false,
        height: 3.05,
        crown: 0.53,
        run: 3.5,
        lip: 0.46,
        steel: 0x202b42,
        lamp: 0x91f8ff,
        emission: 1.3,
        rails: 1,
        fascia: false,
      },
    ],
  ],
});
