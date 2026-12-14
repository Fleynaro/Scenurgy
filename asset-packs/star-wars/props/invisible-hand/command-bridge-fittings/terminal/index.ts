import { block, slab } from "../../../shared/profiles";
import { fitting } from "../model";
import { display } from "../display";
import { offset, panel } from "../forms";

/** The floor terminal can flank the rail or stand alone at the nose. Multiple
 * occurrences need no shared bank, lighting asset or scene-specific algorithm. */
export const bridgeTerminal = fitting(
  "bridge-terminal",
  "Bridge operator terminal",
  "Three canted display ears, twin lights, cut steel pillar and service slots.",
  {
    width: [0.85, 0.52, 1.85, 0.01, "Display spread (m)"],
    height: [1.37, 0.8, 1.85, 0.01, "Top of display (m)"],
    depth: [0.84, 0.42, 1.2, 0.01, "Pedestal depth (m)"],
    wings: [true, "Outer monitors"],
    toe: [0.17, 0.08, 0.28, 0.01, "Foot shoulder / height"],
    waist: [0.57, 0.42, 0.75, 0.01, "Pillar span / width"],
    fan: [0.21, 0, 0.4, 0.01, "Wing fold / depth"],
    pitch: [0.12, 0, 0.3, 0.01, "Display recline / depth"],
    head: [0.23, 0.16, 0.34, 0.01, "Display height / body"],
    slots: [5, 0, 10, 1, "Lower service slats"],
    lamps: [true, "Warm vertical lenses"],
    buttons: [4, 0, 9, 1, "Control row length"],
    lines: [3, 0, 8, 1, "Traces on each display"],
    dial: [true, "Central dial"],
  },
  ["frame", "edge", "skin", "gap", "face", "signal", "amber"],
  [
    ["Bridge operator", "Paired indicator slots and three yellow-green panels.", {}],
    [
      "Open workshop",
      "Single tall central monitor with a freestanding slat grille.",
      {
        wings: false,
        waist: 0.73,
        head: 0.33,
        height: 1.66,
        width: 0.73,
        frame: 0x7d6e5d,
        signal: 0xffb454,
        face: 0x482e17,
        lines: 7,
      },
    ],
    [
      "Low pedestal",
      "Broader, blue-lit stations with folded wings and no service lamps.",
      {
        width: 1.52,
        height: 1.04,
        depth: 0.61,
        slots: 2,
        fan: 0.35,
        lamps: false,
        buttons: 8,
        face: 0x0f3349,
        signal: 0x42d9fc,
        dial: false,
      },
    ],
  ],
  (d, p) => {
    const base = p.toe,
      h = 1 - p.head,
      r = p.waist / 2;
    // The split bevel leaves enough uninterrupted lower plate for the vent.
    d.add(
      "base",
      "foot",
      "frame",
      block(0, base * 0.31, 0, p.waist + 0.127, base * 0.62, 0.96, 0.43),
      { solid: true, foot: [0, 0, 35] },
    );
    d.add(
      "pillar",
      "pylon",
      "skin",
      slab(
        [
          [-r, base * 0.41],
          [r, base * 0.41],
          [r, h - 0.092],
          [r * 0.71, h + 0.025],
          [-r * 0.71, h + 0.025],
          [-r, h - 0.092],
        ],
        -0.284,
        0.225,
      ),
      { solid: true },
    );
    d.add(
      "waist",
      "plate",
      "frame",
      offset(0, h * 0.566, 0.246)(panel(p.waist * 0.76, h * 0.71, 0.067, 0.13)),
      { last: 1 },
    );
    d.add("recess", "grille", "gap", block(0, base + 0.075, 0.266, r * 0.86, 0.213, 0.098));
    for (let i = 0; i < p.slots; i++) {
      d.add(
        "vent" + String(i),
        "slat",
        "edge",
        block(
          0,
          base - 0.018 + (0.186 * (i + 0.5)) / p.slots,
          0.318,
          0.69 * r,
          0.083 / p.slots,
          0.021,
        ),
        { last: 0 },
      );
    }
    for (const side of [-1, 1]) {
      const k = side < 0 ? "left" : "right",
        x = side * r * 0.697;
      d.group(k, "consoleBay", [x, h / 2, 0]);
      d.add(
        k + ".shoe",
        "brace",
        "edge",
        slab(
          [
            [x - 0.092, base * 0.32],
            [x + 0.092, base * 0.32],
            [x + 0.066, base],
            [x - 0.041, base * 1.34],
          ],
          0.111,
          0.461,
        ),
        { solid: true },
      );
      if (p.lamps) {
        d.add(
          k + ".liner",
          "strip",
          "gap",
          block(x, h * 0.597, 0.298, 0.316 * r, h * 0.559, 0.061),
          { last: 1 },
        );
        d.add(
          k + ".lamp",
          "light",
          "amber",
          offset(x, h * 0.597, 0.28)(panel(0.19 * r, h * 0.485, 0.124, 0.26)),
        );
      }
    }
    // The crossbeam physically seats the low edges of all fitted displays.
    d.add(
      "bar",
      "support",
      "frame",
      block(0, h + 0.021, -0.036, p.wings ? 0.886 : 0.56, 0.105, 0.265, 0.2),
      { solid: true },
    );
    d.add(
      "keyboard",
      "plate",
      "gap",
      block(0, h - 0.05, 0.23, p.waist * 0.792, 0.054, 0.272, 0.18),
      { solid: true },
    );
    for (let i = 0; i < p.buttons; i++)
      d.add(
        "key" + String(i),
        "key",
        i % 3 ? "edge" : "signal",
        block(
          p.waist * 0.69 * ((i + 0.5) / p.buttons - 0.5),
          h - 0.017,
          0.276,
          (0.428 * p.waist) / p.buttons,
          0.025,
          0.111,
        ),
        { last: 0 },
      );
    for (const side of p.wings ? [-1, 0, 1] : [0]) {
      // Each side monitor folds around its inner edge, not its centre. The
      // negative pitch directs the field up at an observer standing at +Z.
      const wing = side !== 0;
      display(d, {
        key: side < 0 ? "port" : side > 0 ? "starboard" : "centre",
        pivot: [side * 0.362, h + p.head * (wing ? 0.388 : 0.5), -0.061 + (wing ? p.fan * 0.5 : 0)],
        size: [wing ? 0.27 : p.wings ? 0.436 : 0.689, p.head * (wing ? 0.817 : 1), 0.139],
        tilt: -p.pitch,
        sweep: side * p.fan,
        lines: p.lines,
        dial: !wing && p.dial,
        bevel: 0.17,
      });
    }
  },
);
