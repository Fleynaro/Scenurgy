import type { Assembly } from "../construction/assembly";
import { range, stockChoice, tint, toggle, type Values } from "../construction/inputs";
import { blank, Lettering, mast, support, type Blank } from "../construction/roadside";
import { register } from "../construction/provider";
import type { Stock } from "../construction/surface";
import { bus, crossing, legend, overtaking } from "./markings";

const controls = {
  symbol: stockChoice(
    "Road indication",
    "crosswalk",
    "yield",
    "priority",
    "stop",
    "parking",
    "bus-stop",
    "speed",
    "no-entry",
  ),
  limit: range("Speed numeral", 50, 10, 130, 10, "km/h"),
  ...support,
  gauge: range("Folded blank depth", 0.022, 0.01, 0.05, 0.002, "m"),
  margin: range("Border width ratio", 0.032, 0.02, 0.05, 0.001),
  brackets: toggle("Rear struts", true),
  conspicuous: toggle("Crossing safety edge", true),
  paint: tint("White film", 0xf3f5f4),
  ink: tint("Pictogram", 0x101621),
  warning: tint("Regulation red", 0xc61927),
  blue: tint("Direction blue", 0x0952b2),
  priority: tint("Priority / high-visibility edge", 0xffce20),
};
const currentControls = {
  ...controls,
  symbol: stockChoice(
    "Road indication",
    "crosswalk",
    "yield",
    "priority",
    "stop",
    "parking",
    "bus-stop",
    "speed",
    "no-entry",
    "no-overtaking",
  ),
  crossingBack: stockChoice("Crossing backing", "legacy", "plain", "fluorescent"),
  crossingMirror: toggle("Opposite crossing pictogram", false),
  priorityKeyline: toggle("Inner outline on priority diamond", false),
};
type PreviousSign = Values<typeof controls>;
type Sign = PreviousSign | Values<typeof currentControls>;
/** @param w - Mount survey. @param p - Fully editable indication.
 * Traffic approaches along -Z. The white, coloured and black films lie
 * successively on the folded aluminium blank, not on its rear hardware. */
function compose(w: Assembly, p: Sign) {
  const { symbol, size: d, clearance, radius: r, gauge } = p;
  const crossingBack = "crossingBack" in p ? p.crossingBack : "legacy";
  const portrait = symbol === "crosswalk" && crossingBack === "fluorescent";
  const local = symbol === "crosswalk" && crossingBack !== "legacy";
  const h =
    d *
    (symbol === "bus-stop" ? 1.36 : symbol === "yield" ? Math.sqrt(3) / 2 : portrait ? 1.13 : 1);
  const y = clearance + h / 2,
    z = r + 0.022 + gauge / 2;
  mast(w, p, y + h * 0.29);
  w.datum("face", [0, y, z + gauge / 2]);
  w.box("mount", "brace", "clamp", "trim", [0, y, r + 0.008], [r * 1.46, 0.072, 0.028]);
  if (p.brackets)
    for (const i of [-1, 1]) {
      const id = i < 0 ? "bottom" : "top",
        centre = y + i * h * 0.21;
      const width =
        d * (symbol === "yield" && i === -1 ? 0.23 : symbol === "priority" ? 0.45 : 0.61);
      w.box("mount", "rail", id, "trim", [0, centre, r + 0.011], [width, 0.035, 0.022], {
        last: 1,
      });
      w.rod(
        "mount",
        "collar",
        id,
        "trim",
        [0, centre - 0.026, 0],
        [0, centre + 0.026, 0],
        r * 1.17,
        { last: 0 },
        !p.square,
      );
      if (p.fasteners)
        for (const side of [-1, 1]) {
          const x = width * side * 0.38;
          w.rod(
            "mount",
            "fastener",
            id + "." + String(side),
            "metal",
            [x, centre, r + 0.004],
            [x, centre, r - 0.013],
            0.009,
            { last: 0, fine: true },
          );
        }
    }
  const shape =
    symbol === "yield"
      ? blank.pointDown
      : symbol === "priority"
        ? blank.diamond
        : symbol === "stop"
          ? blank.octagon
          : symbol === "speed" || symbol === "no-entry" || symbol === "no-overtaking"
            ? undefined
            : blank.rectangle;
  const face = z + gauge / 2;
  // Each backing remains at Far. A circular backing uses the broad
  // 32/16/8 ring so that it never collapses to a four-cornered lozenge.
  const board = (
    id: string,
    mat: Stock,
    scale: number,
    depth: number,
    thick: number,
    profile: Blank | undefined = shape,
    offset = 0,
  ) => {
    const wdt = d * scale,
      ht = h * scale;
    const options = { solid: id === "blank" };
    const cy = y + h * offset;
    if (profile)
      w.plate("panel", "shield", id, mat, [0, cy, depth], [wdt, ht, thick], profile, options);
    else
      w.rod(
        "panel",
        "shield",
        id,
        mat,
        [0, cy, depth - thick / 2],
        [0, cy, depth + thick / 2],
        wdt / 2,
        { ...options, broad: true },
      );
  };
  board("blank", "metal", 1, z, gauge);
  let layer = 0;
  const film = (id: string, mat: Stock, scale: number, profile?: Blank, offset = 0) => {
    board(id, mat, scale, face + 0.0015 + 0.003 * layer++, 0.003, profile, offset);
  };
  const pen = (extra = 0, scale = 1, last: 1 | 2 = 1) =>
    new Lettering(w, "art", [0, y, face + 0.003 * layer + 0.001 + extra], d * scale, last);
  const inset = 1 - 2 * p.margin;
  switch (symbol) {
    case "crosswalk": {
      const mirror = "crossingMirror" in p && p.crossingMirror;
      if (!local) {
        film("edge", p.conspicuous ? "priority" : "paint", 0.999);
        film("field", "blue", inset);
        film("triangle", "paint", 0.726, blank.pointUp);
        crossing(pen(), mirror);
        break;
      }
      film("safety-backing", portrait ? "priority" : "paint", 0.999);
      const scale = portrait ? 0.776 : 1;
      const tile = (id: string, mat: Stock, factor: number, shape: Blank) => {
        const side = d * scale * factor;
        w.plate(
          "panel",
          "shield",
          id,
          mat,
          [0, y, face + 0.0015 + 0.003 * layer++],
          [side, side, 0.003],
          shape,
          { solid: false },
        );
      };
      // The blue square is independent of its optional portrait frame.
      // Extra safety film is not a light source and does not affect support.
      tile("crosswalk-panel", "paint", 0.995, blank.rectangle);
      tile("field", "blue", 0.932, blank.rectangle);
      tile("triangle", "paint", 0.744, blank.pointUp);
      crossing(pen(0, scale, 2), mirror);
      break;
    }
    case "yield":
      film("red", "warning", 0.999);
      // Inset towards the centroid, not the triangle's bounding-box centre.
      film("centre", "paint", 1 - 7 * p.margin, shape, (7 * p.margin) / 6);
      break;
    case "priority":
      film("outline", "ink", 0.999);
      film("edge", "paint", inset);
      if ("priorityKeyline" in p && p.priorityKeyline) film("inner-line", "ink", inset - 0.148);
      film("centre", "priority", inset - 0.18);
      break;
    case "stop":
      film("edge", "paint", 0.999);
      film("octagon", "warning", inset);
      legend(pen(), "STOP", "paint", 0.835, 0.225);
      break;
    case "parking":
      film("edge", "paint", 0.999);
      film("field", "blue", inset);
      legend(pen(), "P", "paint", 0.59, 0.57);
      break;
    case "bus-stop":
      film("edge", "paint", 0.999);
      film("field", "blue", inset);
      w.plate(
        "panel",
        "shield",
        "inlay",
        "paint",
        [0, y, face + 0.0075],
        [d * 0.79, d * 0.84, 0.003],
        blank.rectangle,
        { solid: false },
      );
      layer++;
      bus(pen(), pen(0.002));
      break;
    case "no-overtaking":
      film("edge", "paint", 0.999);
      film("red", "warning", inset);
      film("field", "paint", 1 - 4.1 * p.margin);
      overtaking(pen(0, 1, 2));
      break;
    case "speed":
      film("red", "warning", 0.999);
      film("field", "paint", 1 - 4.1 * p.margin);
      legend(pen(), String(p.limit), "ink", p.limit < 100 ? 0.5 : 0.62, p.limit < 100 ? 0.34 : 0.3);
      break;
    case "no-entry":
      film("edge", "paint", 0.999);
      film("red", "warning", inset);
      w.plate(
        "art",
        "glyph",
        "bar",
        "paint",
        [0, y, face + 0.007],
        [d * 0.68, d * 0.167, 0.002],
        blank.rectangle,
        { solid: false },
      );
      break;
  }
}
const listing = {
  id: "traffic-sign",
  name: "Road signs",
  category: "Traffic",
  kg: 22,
  contact: { kind: "breakaway", speed: 5.5 },
  description:
    "Die-cut panels, independent symbols, stroke lettering, mounting hardware and support stock.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Pedestrian crossing", "Framed zebra and walker.", {}],
    [
      "Yield",
      "Inverted triangular give-way panel.",
      { symbol: "yield", size: 0.76, clearance: 1.95 },
    ],
    ["Priority", "Diamond with contrasting border.", { symbol: "priority", size: 0.74 }],
    ["Stop", "Octagonal STOP plate.", { symbol: "stop", radius: 0.044 }],
    ["Parking", "Parking bay marker.", { symbol: "parking", square: true, size: 0.62 }],
    ["Bus stop", "Portrait enamel panel.", { symbol: "bus-stop", clearance: 2.3 }],
    ["Speed 50", "Editable speed legend.", { symbol: "speed", limit: 50, clearance: 1.8 }],
    [
      "No entry",
      "Ballasted shoe and red disc.",
      { symbol: "no-entry", mount: "portable", size: 0.6, clearance: 1.15 },
    ],
  ],
} as const;
export default register({ controls, compose }, listing);
/** Current edition opts into added controls. Retained versions bind the
 * preceding operation schema and all eight original preset recipes. */
export const currentTrafficSign = register(
  { controls: currentControls, compose },
  {
    ...listing,
    presets: [
      ...listing.presets,
      [
        "Crossing · yellow-green backing",
        "Blue square on a portrait safety backing.",
        {
          crossingBack: "fluorescent",
          priority: 0xd6e83a,
          blue: 0x124ea3,
          size: 0.74,
        },
      ],
      [
        "Crossing · opposite face",
        "Mirrored figure on the other crossing face.",
        {
          crossingBack: "plain",
          crossingMirror: true,
          blue: 0x124ea3,
        },
      ],
      [
        "Priority · double keyline",
        "Two outline inlays and a yellow centre.",
        {
          symbol: "priority",
          priorityKeyline: true,
          priority: 0xf2c618,
          size: 0.74,
        },
      ],
      [
        "No overtaking",
        "Red and black paired car pictograms; an editable board only.",
        {
          symbol: "no-overtaking",
          size: 0.68,
        },
      ],
    ],
  },
);
