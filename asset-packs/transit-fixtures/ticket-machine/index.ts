import { practicals } from "../construction/practicals";
import {
  count,
  dial,
  finish,
  flag,
  lighting,
  m,
  markings,
  paint,
  rubber,
  type Assignment,
} from "../construction/controls";
import { fixture } from "../construction/provider";
import { turn, type Survey } from "../construction/survey";
const schema = {
  width: m("Cabinet width", 0.72, 0.46, 1.15),
  depth: m("Cabinet depth", 0.43, 0.28, 0.72),
  height: m("Cabinet height", 1.83, 1.3, 2.2),
  corner: m("Casing fillet", 0.047, 0.006, 0.075, 0.001),
  plinth: m("Plinth height", 0.115, 0.065, 0.19, 0.005),
  visor: m("Visor extension", 0.115, 0, 0.32, 0.005),
  panel: dial("Display width / cabinet", 0.79, 0.52, 0.88),
  aspect: dial("Display height / cabinet", 0.23, 0.14, 0.26),
  lines: count("Display rows", 4, 0, 7),
  columns: count("Button columns", 3, 1, 5),
  rows: count("Button rows", 4, 0, 5),
  returns: flag("Change cup"),
  card: flag("Card slot"),
  vents: count("Vent slots each side", 7, 0, 12),
  right: flag("Keypad on right"),
  display: paint("Screen enamel", 0x17273b),
  rubber,
  ...finish,
  ...lighting,
  ...markings,
};
/** One inspection-scale ticket cabinet, without a service, payments or UI.
 * Repack the control zone on either side without mirroring the drawer. */
class TicketMachine {
  /** @param w - Drawing. @param p - Enclosure and independent fitting choices. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const h = p.height,
      b = p.width,
      d = p.depth,
      z = d / 2,
      s = p.right ? 1 : -1,
      width = b * p.panel,
      height = h * p.aspect,
      face = z + 0.034;
    w.port("front", [0, 0, z], "threshold");
    for (const i of [-1, 1])
      for (const j of [-1, 1])
        w.port("foot." + String(i) + "." + String(j), [i * 0.32 * b, 0, j * 0.3 * d], "bearing");
    w.piece("case.foot.shoe", "rubber", [0, p.plinth / 2, 0], [b * 0.94, p.plinth, d * 0.93], {
      bevel: 0.018,
    });
    w.piece("case.housing.shell", "steel", [0, (h + p.plinth) / 2, 0], [b, h - p.plinth, d], {
      bevel: p.corner,
    });
    w.piece("case.plate.service", "alloy", [0, h * 0.44, z + 0.012], [b * 0.84, h * 0.38, 0.028], {
      bevel: 0.011,
    });
    w.piece(
      "case.stripe.header",
      "stripe",
      [0, h * 0.925, z + 0.004],
      [b * 0.81, h * 0.054, 0.014],
      { solid: false },
    );
    if (p.visor > 0)
      w.piece(
        "case.shroud.visor",
        "alloy",
        [0, h - 0.018, z + p.visor / 2 - 0.05],
        [b * 1.025, 0.041, p.visor + 0.1],
        { bevel: 0.013 },
      );
    w.piece(
      "display.console.bezel",
      "rubber",
      [0, h * 0.761, z + 0.015],
      [width + 0.031, height + 0.033, 0.039],
      { bevel: 0.013 },
    );
    w.piece(
      "display.screen.surface",
      "display",
      [0, h * 0.761, face + 0.001],
      [width, height, 0.006],
      { solid: false },
    );
    if (w.close) {
      // The door gasket sits behind the existing service plate. Leave the
      // pocket, scanner centre and ticket pick-up point directly readable.
      w.piece(
        "case.seal.service",
        "rubber",
        [0, h * 0.44, z + 0.002],
        [b * 0.87, h * 0.392, 0.011],
        { last: 0, bevel: 0.004 },
      );
      w.piece(
        "case.plate.drawer",
        "alloy",
        [0, h * 0.17, z + 0.001],
        [b * 0.81, h * 0.113, 0.012],
        { last: 0, bevel: 0.005 },
      );
      w.piece("case.plate.flap", "steel", [0, h * 0.17, z + 0.007], [b * 0.785, h * 0.102, 0.005], {
        last: 0,
      });
      for (const t of [-1, 1]) {
        const id = String(t + 1);
        w.piece(
          `outlet.guide.${id}`,
          "alloy",
          [t * b * 0.348, h * 0.302 + 0.018, face + 0.047],
          [0.013, 0.035, 0.081],
          { last: 0, bevel: 0.004 },
        );
        w.piece(
          `display.rail.${id}`,
          "alloy",
          [t * (width / 2 + 0.005), h * 0.761, face],
          [0.009, height * 0.97, 0.008],
          { last: 0, bevel: 0.003 },
        );
        if (w.ultra) {
          w.piece(
            `case.hinge.${id}`,
            "alloy",
            [-s * b * 0.412, h * (0.44 + t * 0.105), z + 0.023],
            [0.019, 0.047, 0.019],
            { last: 0, bevel: 0.005 },
          );
          for (const j of [-1, 1])
            w.piece(
              `case.bolt.access${id}.${String(j + 1)}`,
              "steel",
              [t * b * 0.37, h * (0.44 + j * 0.164), z + 0.026],
              [0.015, 0.015, 0.005],
              { last: 0 },
              "pin",
            );
        }
      }
      if (w.ultra) {
        w.piece(
          "case.collar.service",
          "alloy",
          [s * b * 0.32, h * 0.17, z + 0.012],
          [0.039, 0.039, 0.006],
          { last: 0 },
          "pin",
        );
        w.piece(
          "case.slot.lock",
          "display",
          [s * b * 0.32, h * 0.17, z + 0.016],
          [0.006, 0.024, 0.003],
          { last: 0 },
        );
      }
    }
    // Abstract rows made of distinct pixels avoid text or imported decals.
    // Each row stays inside the same relative border even on narrow units.
    for (let i = 0; i < p.lines; i++) {
      const y = h * 0.761 + height * (0.38 - (0.76 * (i + 0.5)) / p.lines),
        fraction = 0.28 + 0.11 * ((3 * i + 2) % 4);
      w.piece(
        `display.glyph.${String(i)}`,
        "lamp",
        [width * (fraction / 2 - 0.4), y, face + 0.006],
        [width * fraction, height * 0.044, 0.006],
        { last: 1 },
      );
      w.piece(
        `display.glyph.marker${String(i)}`,
        "stripe",
        [width * 0.34, y, face + 0.006],
        [width * 0.11, height * 0.048, 0.006],
        { last: 0 },
      );
    }
    w.port("screen", [0, h * 0.761, face + 0.008], "touchpoint");
    // The keypad, reader, change return and ticket outlet are separate
    // constructions. Removing a pad does not move either pick-up point.
    const pad = s * b * 0.206;
    if (p.rows) {
      w.piece(
        "payment.console.pad",
        "display",
        [pad, h * 0.524, face + 0.002],
        [b * 0.296, h * 0.153, 0.024],
        { bevel: 0.006, solid: false },
      );
      for (let i = 0; i < p.rows; i++)
        for (let j = 0; j < p.columns; j++) {
          const x = pad + b * 0.275 * ((j + 0.5) / p.columns - 0.5),
            y = h * (0.524 + 0.136 * (0.5 - (i + 0.5) / p.rows));
          w.piece(
            `keys${String(i)}.key.${String(j)}`,
            i === p.rows - 1 && j === p.columns - 1 ? "lamp" : "alloy",
            [x, y, face + 0.019],
            [(b * 0.202) / p.columns, (h * 0.099) / p.rows, 0.011],
            { last: 1, bevel: w.close ? 0.002 : 0 },
          );
          if (w.ultra) {
            // A moulded key well surrounds the button; use a tactile line
            // only on the home key, not a printed decal at every cell.
            w.piece(
              `keys${String(i)}.seal.${String(j)}`,
              "rubber",
              [x, y, face + 0.015],
              [(b * 0.236) / p.columns, (h * 0.12) / p.rows, 0.004],
              { last: 0 },
            );
            if (
              i === Math.floor(p.rows / 2) &&
              j === Math.floor(p.columns / 2) &&
              (i !== p.rows - 1 || j !== p.columns - 1)
            )
              w.piece(
                `keys${String(i)}.bar.index`,
                "steel",
                [x, y, face + 0.025],
                [Math.min(0.022, (b * 0.106) / p.columns), 0.003, 0.002],
                { last: 0 },
              );
          }
        }
    }
    if (p.card) {
      w.piece(
        "payment.reader.rim",
        "steel",
        [-pad, h * 0.55, face + 0.008],
        [b * 0.3, h * 0.065, 0.034],
        { bevel: 0.008, solid: false },
      );
      w.piece(
        "payment.slot.card",
        "rubber",
        [-pad, h * 0.55, face + 0.026],
        [b * 0.23, 0.012, 0.012],
        { solid: false },
      );
      if (w.close)
        for (const t of [-1, 1]) {
          w.piece(
            `payment.rail.slot${String(t + 1)}`,
            "alloy",
            [-pad, h * 0.55 + t * 0.012, face + 0.027],
            [b * 0.237, 0.009, 0.01],
            { last: 0, bevel: 0.003 },
          );
        }
      w.port("card", [-pad, h * 0.55, face + 0.032], "touchpoint");
    }
    if (p.returns) {
      w.piece(
        "payment.tray.change",
        "rubber",
        [-pad, h * 0.457, face + 0.012],
        [b * 0.29, h * 0.056, 0.031],
        { bevel: 0.01, solid: false },
      );
      w.piece(
        "payment.rail.lip",
        "steel",
        [-pad, h * 0.435, face + 0.035],
        [b * 0.29, 0.028, 0.028],
        { last: 1 },
      );
    }
    w.piece("outlet.slot.paper", "rubber", [0, h * 0.35, face], [b * 0.7, h * 0.093, 0.032], {
      bevel: 0.011,
      solid: false,
    });
    w.piece("outlet.tray.return", "steel", [0, h * 0.302, face + 0.043], [b * 0.72, 0.022, 0.12], {
      bevel: 0.008,
    });
    w.piece(
      "outlet.stripe.pickup",
      "stripe",
      [0, h * 0.312, face + 0.095],
      [b * 0.72, 0.028, 0.016],
      { solid: false },
    );
    w.port("pickup", [0, h * 0.33, face + 0.103], "touchpoint");
    for (const side of [-1, 1]) {
      const group = side === -1 ? "west" : "east";
      for (let i = 0; i < p.vents; i++)
        w.piece(
          `${group}.vent.${String(i)}`,
          "rubber",
          [side * (b / 2 + 0.001), h * (0.24 + 0.016 * i), 0],
          [0.007, h * 0.007, d * 0.46],
          { last: 0 },
        );
      if (w.ultra)
        for (let i = 0; i < p.vents; i++) {
          w.piece(
            `${group}.rail.slit${String(i)}`,
            "alloy",
            [side * (b / 2 + 0.005), h * (0.243 + 0.016 * i), 0],
            [0.011, h * 0.0028, d * 0.47],
            { last: 0, rotation: turn(2, side * 0.34) },
          );
        }
      for (const j of [-1, 1])
        w.piece(
          `${group}.bolt.${String(j + 1)}`,
          "alloy",
          [side * (b / 2 + 0.003), h * 0.87, j * d * 0.18],
          [0.017, 0.017, 0.008],
          { rotation: turn(1, Math.PI / 2), last: 0 },
          "pin",
        );
    }
  };
}
export default fixture({
  id: "ticket-machine",
  name: "Ticket dispenser",
  category: "Passenger",
  description: "Free-standing kiosk with change tray, screen, key rows and independent reader.",
  kg: 216,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new TicketMachine().draw,
  preview(p, stock, level) {
    // Pigment on the panel and outlet remains visible without power.
    // Only the lit display strokes and the confirm key share this circuit.
    const lamps = Array.from({ length: p.lines }, (_, i) => "display.glyph." + String(i));
    if (p.rows) lamps.push("keys" + String(p.rows - 1) + ".key." + String(p.columns - 1));
    return practicals(
      p,
      stock,
      level,
      lamps.map((lens) => ({
        lens,
        label: "Console power",
        offset: [0, 0, 0.018],
      })),
      0.56,
      1,
    );
  },
  presets: [
    ["Blue concourse", "Large enamel display and full keypad.", {}],
    [
      "Tap and print",
      "Small touch-only cabinet with a short receipt tray.",
      {
        width: 0.52,
        height: 1.46,
        depth: 0.32,
        visor: 0,
        rows: 0,
        returns: false,
        card: false,
        steel: 0xecebe3,
        alloy: 0x275a68,
        lines: 2,
      },
    ],
    [
      "District fare",
      "Weathered case, mechanical buttons on the left.",
      {
        steel: 0x7d291a,
        alloy: 0xa88a49,
        wear: 0.76,
        emission: 0.1,
        right: false,
        columns: 4,
        lines: 1,
        visor: 0.19,
        aspect: 0.14,
      },
    ],
    [
      "Night terminal",
      "Deep rain shield and wide luminous panel.",
      {
        width: 0.95,
        height: 2.06,
        depth: 0.56,
        visor: 0.26,
        lines: 7,
        columns: 5,
        rows: 3,
        panel: 0.86,
        steel: 0x232332,
        alloy: 0x424166,
        lamp: 0x73ddff,
        emission: 1.7,
      },
    ],
  ],
});
