import { galleryEmitterBanks, type AssetConstruction } from "@scenurgy/asset-sdk";
import { pivots } from "../construction/motion";
import {
  colour,
  symbol,
  count,
  dial,
  finishes,
  metres,
  option,
  type Inputs,
} from "../construction/controls";
import { across, type Fixture, pitch, up } from "../construction/fixture";
import { register } from "../construction/provider";

const fields = {
  width: metres("Case width", 1.15, 0.44, 2.7),
  depth: metres("Case depth", 0.48, 0.25, 1.3),
  height: metres("Shell height", 1.31, 0.64, 2.35),
  plinth: metres("Concrete plinth", 0.14, 0, 0.42),
  bays: count("Doors", 2, 1, 4),
  border: dial("Door border / bay", 0.045, 0.025, 0.09, 0.005),
  hood: dial("Rain visor projection / depth", 0.14, 0, 0.42),
  slope: dial("Roof lip taper", 0.91, 0.75, 1),
  slots: count("Slats per grille", 6, 0, 11),
  vents: count("Grilles per door", 2, 0, 2),
  opening: dial("Intake width / door", 0.77, 0.43, 0.93),
  shutter: dial("Slat inclination", 25, 0, 48, 1, "°"),
  grab: option("Raised handle"),
  hinge: count("Visible hinge blocks", 3, 0, 5),
  indicators: count("Indicator lenses", 2, 0, 4),
  stripe: option("Painted service stripe"),
  stone: colour("Plinth", 0x908e86),
  signal: colour("Indicator colour", 0x80ebc0),
  emission: dial("Lens self-light", 0.7, 0, 3, 0.05, "×", "Finish"),
  ...finishes(0x768b80, 0xd6d8c2),
};
/** A closed equipment shell: only external surfaces, no interior or components. */
class ServiceCabinetBuilder {
  readonly fields = fields;
  /** @param p - Bay dimensions. @param stock - Checked panel centres.
   * The protective door lies in front of a sealed backing. Vent banks are
   * siblings in construction, so address those roots explicitly. A hidden
   * hinge block never changes its real pivot line on the far partition. */
  preview(p: Inputs<typeof fields>, stock: AssetConstruction, level: number) {
    const at = pivots(stock);
    const pitch = p.width / p.bays,
      width = pitch * (1 - 2 * p.border);
    const skin = Math.min(0.021, pitch * 0.045, p.depth * 0.06);
    // Indicator lenses belong to their own bay. They can dim independently
    // of door travel; an omitted far-LOD insert must not leave a live switch.
    const visible = new Set<string>(stock.lods[level]?.exactParts);
    const emissionControls = p.signal
      ? Array.from({ length: p.bays }, (_, i) => {
          const key = "bay." + String(i);
          return galleryEmitterBanks({
            path: [key],
            label: "Indicator brightness",
            parts: Array.from(
              { length: p.indicators },
              (_, j) => key + ".lamp." + String(j),
            ).filter((id) => visible.has(id)),
            material: symbol("finish.signal"),
            emission: p.emission,
            standbyEmission: 0.7,
          });
        }).flat()
      : [];
    return {
      emissionControls,
      joints: Array.from({ length: p.bays }, (_, i) => {
        const key = "bay." + String(i);
        const [x, y] = at(key + ".door.panel");
        const pivot = [x - 0.49 * width, y, p.depth / 2 + skin] as const;
        const vents = Array.from(
          { length: p.vents },
          (_, bank) => "group." + key + ".vent." + String(bank),
        );
        return {
          id: "open",
          path: [key],
          label: "Bay " + String(i + 1) + " cover",
          initial: 0,
          durationTicks: 71,
          fixed: [
            key + ".seal.reveal",
            ...Array.from({ length: p.hinge }, (_, j) => key + ".hinge." + String(j)),
          ],
          motions: ["group." + key, ...vents].map((root) => ({
            root,
            kind: "hinge" as const,
            pivot,
            axis: [0, 1, 0] as const,
            radians: -Math.PI * 0.47,
          })),
        };
      }),
    };
  }

  /** @param f - Isolated housing. @param p - Envelope and fitting settings. */
  compose(f: Fixture, p: Inputs<typeof fields>) {
    const { width: w, depth: d, height: h, plinth: b } = p,
      z = d / 2,
      step = w / p.bays;
    const skin = Math.min(0.021, step * 0.045, d * 0.06);
    f.foot("base");
    f.datum("front", [0, b + h * 0.52, z + skin]);
    if (b > 0) f.piece("body", "base", "plinth", "stone", up(b / 2), [w * 1.06, b, d * 1.1]);
    f.piece("body", "case", "shell", "body", up(b + h / 2), [w, h, d]);
    const lip = d * p.hood;
    f.piece(
      "body",
      "visor",
      "rain",
      "inset",
      [0, b + h + skin, lip * 0.26],
      [w + lip * 0.52, 2 * skin, d + lip * 1.48],
      { taper: p.slope },
    );
    f.piece("body", "sill", "trim", "trim", [0, b + h * 0.045, z], [w * 0.97, h * 0.024, skin], {
      through: 1,
    });
    for (let i = 0; i < p.bays; i++) {
      const id = "bay." + String(i),
        x = across(i, p.bays) * w,
        y = b + h * 0.52;
      const leaf = step * (1 - 2 * p.border),
        front = z + skin;
      // Shallow edge shadow and reveal. Height stays proportional to the
      // enclosure; widths and handles scale with each independent bay.
      f.piece(
        id,
        "seal",
        "reveal",
        "rubber",
        [x, y, z + 0.13 * skin],
        [step * (1 - p.border), h * 0.89, skin * 0.26],
        { through: 1 },
      );
      f.piece(id, "door", "panel", "body", [x, y, z + 0.6 * skin], [leaf, h * 0.873, 0.8 * skin]);
      for (let j = 0; j < p.hinge; j++)
        f.piece(
          id,
          "hinge",
          j,
          "trim",
          [x - 0.49 * leaf, y + across(j, p.hinge) * h * 0.78, front],
          [leaf * 0.06, h * 0.061, skin],
          { through: 1 },
        );
      if (p.grab) {
        const sx = x + 0.33 * leaf;
        for (const q of [-1, 1])
          f.piece(
            id,
            "lug",
            String(q),
            "inset",
            [sx, y + q * h * 0.057, front + skin * 0.72],
            [leaf * 0.086, h * 0.02, skin * 1.5],
            { through: 1 },
          );
        f.piece(
          id,
          "handle",
          "grip",
          "trim",
          [sx, y, front + skin * 1.52],
          [leaf * 0.066, 0.126 * h, skin * 0.58],
          { through: 1 },
        );
      }
      if (p.stripe)
        f.piece(
          id,
          "band",
          "stripe",
          "trim",
          [x, y + 0.135 * h, front + skin * 0.06],
          [leaf * 0.97, h * 0.021, skin * 0.12],
          { solid: false },
        );
      if (p.indicators) {
        f.piece(
          id,
          "panel",
          "lamps",
          "inset",
          [x - 0.126 * leaf, y, front + 0.3 * skin],
          [leaf * 0.47, 0.078 * h, 0.6 * skin],
          { through: 1 },
        );
        for (let j = 0; j < p.indicators; j++) {
          const radius = Math.min(h * 0.016, (leaf * 0.14) / p.indicators);
          f.turned(
            id,
            "lamp",
            j,
            "signal",
            [x + leaf * (across(j, p.indicators) * 0.39 - 0.126), y, front + 0.7 * skin],
            radius,
            skin * 0.26,
            { shape: "fine", turn: pitch(Math.PI / 2), through: 1 },
          );
        }
      }
      if (p.slots)
        for (let j = 0; j < p.vents; j++) {
          const bank = id + ".vent." + String(j),
            mid = y + (j === 0 ? -0.28 : 0.28) * h;
          const wide = leaf * p.opening,
            pitchY = (h * 0.16) / p.slots;
          f.piece(
            bank,
            "panel",
            "back",
            "inset",
            [x, mid, front + skin * 0.1],
            [wide, h * 0.19, skin * 0.2],
            { solid: false },
          );
          for (let k = 0; k < p.slots; k++) {
            const reach = Math.min(skin * 1.2, pitchY * 0.62);
            f.piece(
              bank,
              "louver",
              k,
              "trim",
              [x, mid + across(k, p.slots) * h * 0.16, front + 0.2 * skin + reach * 0.39],
              [wide * 0.94, pitchY * 0.29, reach],
              { turn: pitch((p.shutter * Math.PI) / 180), through: 1 },
            );
          }
        }
    }
  }
}
export default register(new ServiceCabinetBuilder(), {
  id: "service-cabinet",
  name: "Service cabinet",
  category: "Service stock",
  kg: 108,
  description: "Closed weatherproof exterior with separately modelled leaves, vents and hardware.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  examples: [
    ["Verge cabinet", "Twin service leaves and a rain lip.", {}],
    [
      "Weathered kiosk",
      "Tall, weathered enclosure with simple single door.",
      {
        width: 0.66,
        height: 1.49,
        bays: 1,
        vents: 1,
        slots: 8,
        indicators: 0,
        stripe: false,
        wear: 0.96,
        body: 0x7d5946,
        trim: 0x9e866b,
      },
    ],
    [
      "Depot bank",
      "Four bright, independently labelled service bays.",
      {
        width: 2.33,
        depth: 0.74,
        height: 1.75,
        bays: 4,
        body: 0x576e81,
        trim: 0xe3b049,
        indicators: 3,
        slots: 7,
        hood: 0.21,
      },
    ],
    [
      "Relay vault",
      "Clean polished casing and cool indicator strips.",
      {
        width: 1.45,
        height: 0.87,
        bays: 3,
        vents: 0,
        plinth: 0,
        hood: 0,
        hinge: 0,
        indicators: 4,
        grab: false,
        body: 0xe4e8ef,
        trim: 0x467d99,
        inset: 0x2a3c57,
        signal: 0x91ddff,
        emission: 1.65,
        wear: 0.02,
        gloss: 0.84,
      },
    ],
  ],
});
