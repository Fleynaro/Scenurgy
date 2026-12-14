import { rotateVector } from "@scenurgy/asset-sdk";
import { practicals } from "../construction/practicals";
import {
  count,
  dial,
  finish,
  flag,
  glazing,
  lighting,
  m,
  markings,
  rubber,
  type Assignment,
} from "../construction/controls";
import { fixture } from "../construction/provider";
import { turn, type Survey } from "../construction/survey";
const schema = {
  opening: m("Doorway width", 1.8, 1.1, 3),
  height: m("Clear opening height", 2.12, 1.85, 2.75),
  wing: m("Extra screen each side", 0.26, 0.09, 1.1),
  gauge: m("Frame section", 0.062, 0.038, 0.084, 0.001),
  header: m("Motor cover height", 0.27, 0.17, 0.53),
  travel: dial("Leaf retraction", 0.18),
  kick: dial("Kick plate / height", 0.22, 0.08, 0.6),
  waist: dial("Stripe above kick plate", 0.42, 0.15, 0.81),
  stripes: count("Warning stripes", 2, 0, 4),
  guides: count("Mullions per fixed pane", 1, 0, 4),
  lamps: count("Head lamps", 3, 0, 7),
  pull: flag("Leaf pulls"),
  rubber,
  ...finish,
  ...glazing,
  ...lighting,
  ...markings,
};
/** A single sliding door pair and its own fixed return panes. Two separated
 * tracks allow full retraction without coincident panes or decals. */
class PlatformScreen {
  /** @param w - Static panel. @param p - Width, split, travel and features. */
  readonly draw = (w: Survey, p: Assignment<typeof schema>) => {
    const half = p.opening / 2,
      wing = half + p.wing,
      h = p.height,
      g = p.gauge,
      total = 2 * (half + wing),
      kick = h * p.kick;
    w.piece("top.shroud.motor", "steel", [0, h + p.header / 2, 0], [total, p.header, 0.32], {
      bevel: 0.018,
    });
    w.piece("top.rail.track", "alloy", [0, h + p.header * 0.21, 0.162], [total, 0.035, 0.013], {
      last: 1,
    });
    for (let i = 0; i < p.lamps; i++)
      w.piece(
        `top.lamp.${String(i)}`,
        "lamp",
        [-half + (p.opening * (i + 0.5)) / p.lamps, h + p.header * 0.61, 0.164],
        [(p.opening * 0.6) / p.lamps, p.header * 0.22, 0.014],
        { solid: false },
      );
    for (const side of [-1, 1]) {
      const hand = side === 1 ? "east" : "west";
      w.port(
        hand + ".end",
        [(side * total) / 2, h / 2, -0.078],
        "splice",
        turn(1, (side * Math.PI) / 2),
      );
      w.port(hand + ".base", [side * (half + wing / 2), 0, -0.078], "bearing");
      for (const moving of [false, true]) {
        const group = hand + (moving ? "Leaf" : "Return"),
          b = moving ? half : wing,
          cx = side * (moving ? half * (0.5 + p.travel) : half + wing / 2),
          z = moving ? 0.078 : -0.078,
          y0 = moving ? 0.02 : 0;
        // The visible gap is exactly travel × opening. All edge rails
        // and seals stay inside their own half-width including at zero.
        w.piece(`${group}.plate.kick`, "steel", [cx, (kick + y0) / 2, z], [b, kick - y0, 0.062], {
          bevel: 0.008,
        });
        w.piece(
          `${group}.pane.window`,
          "glass",
          [cx, (h + kick - g) / 2, z],
          [b - 2 * g, h - kick - g, 0.018],
        );
        w.piece(`${group}.rail.top`, "alloy", [cx, h - g / 2, z], [b, g, 0.072]);
        for (const edge of [-1, 1]) {
          const x = cx + (edge * (b - g)) / 2;
          w.piece(
            `${group}.post.${String(edge + 1)}`,
            moving && edge === -side ? "rubber" : "alloy",
            [x, (h - g + y0) / 2, z],
            [g, h - g - y0, 0.078],
          );
          for (const t of [-1, 1])
            w.piece(
              `${group}.bolt.${String(edge + 1)}.${String(t + 1)}`,
              "steel",
              [x, h * (0.5 + t * 0.39), z + 0.041],
              [0.017, 0.017, 0.007],
              { last: 0 },
              "pin",
            );
        }
        if (moving && p.pull) {
          const x = cx - side * (b / 2 - g / 2),
            py = 0.54 * h;
          w.piece(`${group}.handle.bar`, "alloy", [x, py, z + 0.06], [0.026, 0.38, 0.035], {
            bevel: 0.009,
            last: 1,
          });
          for (const k of [-1, 1])
            w.piece(
              `${group}.handle.${String(k + 1)}`,
              "alloy",
              [x, py + 0.176 * k, z + 0.044],
              [0.026, 0.026, 0.047],
              { last: 1 },
            );
          w.port(hand + ".handle", [x, py, z + 0.078], "touchpoint");
        }
        if (!moving)
          for (let k = 0; k < p.guides; k++)
            w.piece(
              `${group}.bar.${String(k)}`,
              "alloy",
              [cx + b * ((k + 1) / (p.guides + 1) - 0.5), (h + kick) / 2, z],
              [0.033, h - kick, 0.058],
            );
        for (let k = 0; k < p.stripes; k++) {
          const sy = kick + p.waist * (h - kick - g) + (k - (p.stripes - 1) / 2) * 0.044;
          w.piece(
            `${group}.stripe.${String(k)}`,
            "stripe",
            [cx, sy, z + 0.011],
            [b - 2 * g, 0.026, 0.004],
            { solid: false },
          );
        }
      }
    }
    w.port("door", [0, 0, 0.078], "threshold");
  };
}
export default fixture({
  id: "platform-screen",
  name: "Platform screen doors",
  category: "Passenger",
  description: "A single screen section with sliding leaves, fixed returns and measurable opening.",
  kg: 530,
  sheet: new URL("./presets.jpg", import.meta.url).href,
  schema,
  draw: new PlatformScreen().draw,
  preview(p, stock, level) {
    // Capture assembly roots, not just the glass. Seals, pull bars, stripe
    // paint and every retained bolt share a track, even when fully retracted.
    const turnY = turn(1, (p.heading * Math.PI) / 180);
    return {
      joints: [
        {
          id: "slide",
          label: "Screen doors",
          initial: p.travel,
          durationTicks: 82,
          motions: [-1, 1].map((side) => ({
            kind: "translate" as const,
            root: side < 0 ? "assembly.westLeaf" : "assembly.eastLeaf",
            delta: rotateVector([(side * p.opening) / 2, 0, 0], turnY),
          })),
        },
      ],
      ...practicals(
        p,
        stock,
        level,
        Array.from({ length: p.lamps }, (_, i) => ({
          lens: "top.lamp." + String(i),
          label: "Header light " + String(i + 1),
          offset: [0, 0, 0.019],
        })),
        0.85,
      ),
    };
  },
  presets: [
    ["Glass barrier", "Partially retracted double leaves.", {}],
    [
      "Open platform",
      "Full travel, lane clear and overhead indication.",
      { opening: 2.3, travel: 1, lamps: 5, guides: 2, stripes: 1, steel: 0x257365 },
    ],
    [
      "Closed screen",
      "Higher base panels and narrow glass returns.",
      {
        opening: 1.35,
        travel: 0,
        kick: 0.39,
        header: 0.4,
        stripes: 3,
        steel: 0x9f4227,
        wear: 0.53,
      },
    ],
    [
      "Atrium leaves",
      "Wide fixed panes and subtle sightline.",
      {
        wing: 0.97,
        height: 2.57,
        travel: 0.58,
        lamps: 1,
        guides: 0,
        kick: 0.1,
        glass: 0xb0dff0,
        pull: false,
        steel: 0xcad2db,
        stripe: 0x356379,
      },
    ],
  ],
});
