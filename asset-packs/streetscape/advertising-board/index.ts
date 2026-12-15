import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import {
  finish,
  lamp,
  range,
  seed,
  stockChoice,
  tint,
  toggle,
  type Values,
} from "../construction/inputs";
import { markingCircuits, register } from "../construction/provider";
import { Lettering } from "../construction/roadside";
import { sample } from "../construction/frame";

const controls = {
  width: range("Panel width", 5, 2, 10, 0.25, "m"),
  height: range("Panel height", 2.5, 1.5, 6, 0.25, "m"),
  clearance: range("Clearance", 3.4, 0.4, 9, 0.1, "m"),
  pair: toggle("Paired supports", false),
  lamps: toggle("Top light bars", true),
  artwork: stockChoice("Illustration", "summit", "coast", "skyline", "festival"),
  ...finish,
  ...lamp,
  seed,
  paint: tint("Paper", 0xe5dbc4),
  blue: tint("Backdrop", 0x143b55),
  warning: tint("Accent", 0xef6740),
};
/** Original graphic cut-outs, no content downloads or per-board GPU textures.
 * @param w - Current survey. @param p - Controls.
 * @param y - Mid-height of the painted rectangle, metres. */
function poster(w: Assembly, p: Values<typeof controls>, y: number) {
  const width = p.width * 0.91,
    h = p.height * 0.86,
    k = Math.min(width * 0.47, h);
  const ink = new Lettering(w, "poster", [0, y, 0.11], 1);
  const label = new Lettering(w, "title", [width * 0.25, y, 0.116], 1);
  const x = -width * 0.245;
  ink.disk("sun", "warning", [x, h * 0.14], k * 0.31);
  // A second plane keeps strokes from flickering over the pigmented sun.
  const motifs = new Lettering(w, "motif", [x, y, 0.114], k);
  switch (p.artwork) {
    case "summit":
      motifs.line(
        "ridge",
        "paint",
        0.072,
        [-0.44, -0.28],
        [-0.16, 0.16],
        [-0.03, 0.02],
        [0.14, 0.27],
        [0.43, -0.28],
      );
      motifs.line(
        "trail",
        "paint",
        0.04,
        [-0.12, -0.28],
        [0.03, -0.12],
        [0.07, -0.14],
        [0.16, -0.04],
      );
      break;
    case "coast":
      for (let i = 0; i < 3; i++) {
        const b = -0.06 - i * 0.105;
        motifs.line(
          "wave." + String(i),
          "paint",
          0.043,
          [-0.44, b],
          [-0.22, b + 0.063],
          [0, b],
          [0.22, b + 0.063],
          [0.44, b],
        );
      }
      break;
    case "skyline":
      for (let i = 0; i < 6; i++) {
        const ht = 0.13 + sample(p.seed, "tower." + String(i)) * 0.46;
        motifs.block("tower." + String(i), "paint", [-0.36 + i * 0.144, ht / 2 - 0.32], 0.118, ht);
      }
      break;
    case "festival":
      for (let j = 0; j < 8; j++) {
        const a = (j * Math.PI) / 4,
          c = Math.cos(a),
          s = Math.sin(a);
        motifs.line(String(j), "paint", 0.062, [0.18 * c, 0.18 * s], [0.38 * c, 0.38 * s]);
      }
      break;
  }
  // A bespoke three-letter logotype, proportionally spaced. The title is
  // always contained in the right column, including portrait placements.
  const l = width * 0.385,
    t = k * 0.285;
  label.line(
    "v",
    "paint",
    k * 0.043,
    [-l * 0.5, t * 0.65],
    [-l * 0.35, -t * 0.39],
    [-l * 0.21, t * 0.65],
  );
  label.line("i", "paint", k * 0.043, [-l * 0.061, t * 0.65], [-l * 0.061, -t * 0.39]);
  label.line(
    "a",
    "paint",
    k * 0.043,
    [l * 0.11, -t * 0.39],
    [l * 0.29, t * 0.65],
    [l * 0.47, -t * 0.39],
  );
  label.line("bar", "paint", k * 0.038, [l * 0.18, -t * 0.08], [l * 0.41, -t * 0.08]);
  label.block("strap", "warning", [0, -t * 0.91], l, k * 0.055);
}

/** Independently placed boulevard sign or roof-mounted advertising frame. */
class AdvertisingBoard {
  readonly controls = controls;
  /** @param w - Static, anchored billboard. @param p - Physical display settings. */
  compose(w: Assembly, p: Values<typeof controls>) {
    const y = p.clearance + p.height / 2;
    for (const s of p.pair ? [-1, 1] : [0]) {
      const x = s * p.width * 0.32,
        g = "mast." + String(s);
      w.foot(g, [x, 0, -0.2]);
      w.box(g, "base", "shoe", "metal", [x, 0.075, -0.2], [0.52, 0.15, 0.52]);
      w.rod(g, "post", "column", "metal", [x, 0.15, -0.2], [x, y, -0.2], p.pair ? 0.095 : 0.15);
      w.box(g, "brace", "bracket", "trim", [x, y, -0.146], [0.54, 0.31, 0.18], { last: 1 });
    }
    w.datum("face", [0, y, 0.11]);
    w.box("frame", "shield", "back", "metal", [0, y, 0], [p.width, p.height, 0.17]);
    w.box(
      "poster",
      "shield",
      "field",
      "blue",
      [0, y, 0.096],
      [p.width - 0.11, p.height - 0.11, 0.022],
      { solid: false },
    );
    for (const s of [-1, 1]) {
      w.box(
        "frame",
        "rail",
        String(s),
        "metal",
        [0, y + s * p.height * 0.27, -0.135],
        [p.width * 0.87, 0.1, 0.1],
        { last: 1 },
      );
      if (!p.lamps) continue;
      const x = s * p.width * 0.29;
      w.box(
        "lights",
        "arm",
        String(s),
        "metal",
        [x, y + p.height * 0.5 + 0.04, 0.18],
        [0.065, 0.08, 0.58],
        { last: 0 },
      );
      w.box(
        "lights",
        "diffuser",
        String(s),
        "light",
        [x, y + p.height * 0.5 + 0.025, 0.44],
        [p.width * 0.22, 0.08, 0.138],
        { last: 0 },
      );
    }
    poster(w, p, y);
  }
  /** @param p - Supply. @param stock - Prepared emitters. @param level - Displayed LOD. */
  practicals(p: Values<typeof controls>, stock: AssetConstruction, level: number) {
    return markingCircuits(p, stock, level, "Billboard luminaires");
  }
}
export default register(new AdvertisingBoard(), {
  id: "advertising-board",
  name: "Outdoor advertising",
  category: "Road services",
  kg: 590,
  description: "Framed graphic panel, graded mounting, light bars and original relief graphics.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Summit", "Civic gateway sign.", {}],
    [
      "Seaboard",
      "Two-column shore panorama.",
      { artwork: "coast", pair: true, width: 8, blue: 0x146a88, warning: 0xfeb345 },
    ],
    [
      "City",
      "Portrait skyline graphic.",
      { artwork: "skyline", width: 3.75, height: 4.5, clearance: 2, blue: 0x493b70 },
    ],
    [
      "Festival",
      "Compact pedestrian panel.",
      {
        artwork: "festival",
        lamps: false,
        width: 2.75,
        height: 1.75,
        clearance: 1.2,
        blue: 0xa62637,
        warning: 0xefa622,
      },
    ],
  ],
});
