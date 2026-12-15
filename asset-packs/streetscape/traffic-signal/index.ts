import { galleryEmitterBanks, type GalleryModel } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import { key } from "../construction/frame";
import { range, stockChoice, tint, toggle, type Values } from "../construction/inputs";
import { register } from "../construction/provider";
import { blank, Lettering, mast, support } from "../construction/roadside";
import { trafficSignalState } from "./state";

const controls = {
  phase: stockChoice("Initial indication", "red", "red-amber", "green", "amber", "off"),
  direction: stockChoice("Lane indication", "all", "left", "right", "straight"),
  ...support,
  aperture: range("Lens / module diameter", 0.32, 0.25, 0.35, 0.005),
  visor: range("Sun hood projection", 0.125, 0.04, 0.22, 0.005, "m"),
  separate: toggle("Split service doors", true),
  edging: toggle("Contrasting face frame", true),
  emission: range("Rated lens output", 2.1, 0, 4, 0.05, "×", "Finish"),
  ink: tint("Housing", 0x151d23),
  paint: tint("Reflective border", 0xdce3db),
  red: tint("Stop lens", 0xff2317),
  amber: tint("Caution lens", 0xffaf03),
  green: tint("Go lens", 0x1df67c),
};
type Settings = Values<typeof controls>;
const channels = ["red", "amber", "green"] as const;
const lens = (channel: string) => "head." + channel + ".diffuser.lens";

/** @param p - Same rated lamp stock used by static materialization.
 * @returns Independent live banks. No host timer, scene light or rebuild
 * per lamp; every level contains the very same three lens owners. */
function practicals(p: Settings): Pick<GalleryModel, "emissionControls"> {
  const state = trafficSignalState(p.phase);
  const emissionControls = channels.flatMap((name) => {
    if (!p[name]) return [];
    const material = key("finish." + name),
      rating = p.emission || 2.1;
    return galleryEmitterBanks({
      path: ["head", name],
      label: name.charAt(0).toUpperCase() + name.slice(1) + " lens",
      material,
      parts: [lens(name)],
      emission: p.emission * state[name],
      standbyEmission: rating,
    }).map((control) => ({
      ...control,
      durationTicks: 4,
      coldReflectance: 0.035,
      ratings: [{ material, emission: rating, rgb: p[name] }],
    }));
  });
  return emissionControls.length ? { emissionControls } : {};
}

/** @param w - Survey, right handed +Z towards approaching traffic.
 * @param p - Parameters. Head, post and service covers share the central
 * plane; shields reach forward beyond the lenses without capping them. */
function compose(w: Assembly, p: Settings) {
  const d = p.size,
    width = d * 0.55,
    height = d * 1.36,
    bottom = p.clearance,
    y = bottom + height / 2,
    depth = 0.16 * d,
    front = depth / 2;
  mast(w, p, bottom);
  w.datum("face", [0, y, front]);
  w.box("body", "shield", "case", "ink", [0, y, 0], [width, height, depth]);
  w.rod(
    "body",
    "collar",
    "socket",
    "trim",
    [0, bottom - 0.065, 0],
    [0, bottom + 0.006, 0],
    p.radius * 1.45,
    { taper: 1.24, last: 1 },
  );
  if (p.edging) {
    w.plate(
      "body",
      "rim",
      "outer",
      "paint",
      [0, y, front + 0.002],
      [width * 0.978, height * 0.99, 0.004],
      blank.rectangle,
      { solid: false },
    );
    w.plate(
      "body",
      "shield",
      "inset",
      "ink",
      [0, y, front + 0.006],
      [width * 0.901, height * 0.959, 0.004],
      blank.rectangle,
      { solid: false },
    );
  }
  const datum = front + (p.edging ? 0.008 : 0);
  for (const [i, name] of channels.entries()) {
    const id = "head." + name,
      cy = y + (1 - i) * 0.416 * d,
      r = (d * p.aperture) / 2;
    const z = datum + 0.022;
    w.datum(id, [0, cy, z]);
    if (p.separate) {
      w.box(
        id,
        "back",
        "service",
        "trim",
        [0, cy, -front - 0.012],
        [width * 0.86, d * 0.396, 0.024],
        { last: 1 },
      );
      w.box(
        id,
        "hinge",
        "pintle",
        "metal",
        [-width * 0.399, cy, -front - 0.025],
        [0.015, 0.139, 0.017],
        { last: 0 },
      );
      if (p.fasteners)
        for (const side of [-1, 1]) {
          const x = width * 0.332,
            yy = cy + side * d * 0.157;
          w.rod(
            id,
            "fastener",
            "bolt." + String(side),
            "metal",
            [x, yy, -front - 0.024],
            [x, yy, -front - 0.032],
            0.007,
            { fine: true, last: 0 },
          );
        }
    }
    w.rod(id, "rim", "bezel", "trim", [0, cy, datum], [0, cy, z - 0.011], r * 1.125, {
      last: 1,
      broad: true,
    });
    w.rod(id, "diffuser", "lens", name, [0, cy, datum + 0.001], [0, cy, z], r, {
      broad: true,
      taper: 0.97,
      solid: false,
    });
    // Half-round weather shield. The arc is structural geometry instead
    // of a painted shadow, and is removed completely at distance.
    const n = 10;
    const hood = (j: number) => {
      const a = (Math.PI * j) / n;
      return [
        r * 1.096 * Math.cos(a),
        cy + r * 1.096 * Math.sin(a),
        z - 0.012 + p.visor / 2,
      ] as const;
    };
    for (let j = 0; j < n; j++)
      w.rod(
        id,
        "hood",
        String(j),
        "ink",
        hood(j),
        hood(j + 1),
        [0.005, p.visor / 2],
        { last: 1 },
        false,
      );
    if (p.direction !== "all") {
      const pen = new Lettering(w, id, [0, cy, z + 0.001], r);
      if (p.direction === "straight") {
        pen.line("shank", "ink", 0.21, [0, -0.6], [0, 0.5]);
        pen.line("arrow", "ink", 0.21, [-0.45, 0.09], [0, 0.57], [0.45, 0.09]);
      } else {
        const s = p.direction === "right" ? 1 : -1;
        pen.line("shank", "ink", 0.21, [-s * 0.57, 0], [s * 0.48, 0]);
        pen.line("arrow", "ink", 0.21, [s * 0.09, 0.45], [s * 0.57, 0], [s * 0.09, -0.45]);
      }
    }
  }
}
export default register(
  { controls, compose, practicals },
  {
    id: "traffic-signal",
    name: "Traffic signals",
    category: "Traffic",
    kg: 49,
    contact: { kind: "breakaway", speed: 8 },
    description:
      "Three live signal lenses, lane markings, weather hoods and service modules on an independent post.",
    sheet: new URL("./examples.jpg", import.meta.url).href,
    presets: [
      ["Main road", "Stop indication on a framed head.", {}],
      [
        "Open lane",
        "Green, single service cover.",
        { phase: "green", separate: false, edging: false, size: 0.74 },
      ],
      [
        "Work zone",
        "Amber on a removable base.",
        { phase: "amber", clearance: 1.4, mount: "portable", size: 0.63, visor: 0.085 },
      ],
      [
        "Left lane",
        "Combined stop and prepare indication.",
        { phase: "red-amber", square: true, direction: "left", size: 0.78 },
      ],
    ],
  },
);
