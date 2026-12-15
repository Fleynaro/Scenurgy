import type { AssetConstruction } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import { count, finish, lamp, range, tint, toggle, type Values } from "../construction/inputs";
import { markingCircuits, register } from "../construction/provider";
import { Lettering } from "../construction/roadside";
import { legend } from "../traffic-sign/markings";

const controls = {
  islands: count("Pump islands", 2, 1, 4),
  pitch: range("Island centres", 6, 5, 7, 0.25, "m"),
  clearance: range("Clear roof height", 4.4, 3.7, 5.2, 0.1, "m"),
  roofDepth: range("Canopy length", 8, 7, 10, 0.5, "m"),
  band: range("Fascia height", 0.72, 0.5, 1, 0.02, "m"),
  kiosk: toggle("Rear convenience store", true),
  pylon: toggle("Price totem", true),
  boardHeight: range("Totem height", 5.8, 4, 8, 0.1, "m"),
  paired: toggle("Two pumps per island", true),
  barriers: toggle("Guard hoops", true),
  markings: toggle("Guide lines", true),
  signRight: toggle("Pylon on right", true),
  ...finish,
  ...lamp,
  paint: tint("Canopy enamel", 0xf3f4ef),
  blue: tint("Lower livery", 0x134d84),
  warning: tint("Header stripe", 0xe35124),
  stone: tint("Concrete apron", 0xbbbab0),
  ink: tint("Storefront tint", 0x375265),
};
type Station = Values<typeof controls>;

/** @param w - Job-local survey. @param p - Physical dials.
 * @param x - Island centre, metres. @param index - Local occurrence number.
 * A pier owns a raised kerb, not the adjoining drive lane. The long side of
 * each dispenser faces the two lanes; both screens and hose returns follow it. */
function island(w: Assembly, p: Station, x: number, index: number) {
  const g = "island." + String(index);
  w.box(g, "base", "kerb", "stone", [x, 0.23, 1.6], [1.55, 0.22, 5.2]);
  w.box(
    g,
    "post",
    "column",
    "paint",
    [x, (p.clearance + 0.34) / 2, 1.6],
    [0.55, p.clearance - 0.34, 0.65],
  );
  w.box(g, "collar", "boot", "blue", [x, 0.82, 1.6], [0.6, 0.96, 0.7], { last: 1 });
  w.box(g, "cap", "head", "metal", [x, p.clearance - 0.14, 1.6], [0.89, 0.28, 2.5], { last: 1 });
  for (const side of [-1, 1]) {
    const end = String(side);
    if (p.markings)
      w.box(g, "band", end, "paint", [x + side * 1.03, 0.126, 1.6], [0.1, 0.012, 7.9], { last: 1 });
    if (p.barriers) {
      const guard = 1.6 + side * 2.31;
      for (const t of [-1, 1])
        w.rod(
          g,
          "post",
          end + "." + String(t),
          "warning",
          [x + t * 0.46, 0.34, guard],
          [x + t * 0.46, 0.99, guard],
          0.05,
          { last: 1 },
        );
      w.rod(g, "rail", end, "warning", [x - 0.5, 0.99, guard], [x + 0.5, 0.99, guard], 0.05, {
        last: 1,
      });
    }
    if (!p.paired && side < 0) continue;
    const z = 1.6 + side * 1.35,
      pump = g + ".pump." + end;
    w.box(pump, "block", "cabinet", "blue", [x, 0.83, z], [0.56, 0.98, 1.1]);
    w.box(pump, "hood", "upper", "paint", [x, 1.64, z], [0.53, 0.65, 1.16]);
    w.box(pump, "band", "cap", "warning", [x, 2, z], [0.62, 0.12, 1.24], { last: 1 });
    for (const face of [-1, 1]) {
      const f = String(face);
      w.datum("pump." + String(index) + "." + end + "." + f, [x + 0.35 * face, 1.14, z]);
      w.box(pump, "shield", f, "ink", [x + face * 0.28, 1.68, z], [0.034, 0.37, 0.89], { last: 1 });
      w.box(pump, "diffuser", f, "light", [x + face * 0.299, 1.74, z], [0.01, 0.15, 0.48], {
        last: 0,
      });
      // Hanging return is deliberately articulated in three strokes. At Mid
      // viewers still see pump faces, while Near adds the graspable handle.
      const u = x + 0.35 * face,
        v = z + face * 0.5;
      w.rod(
        pump,
        "cable",
        "hanger." + f,
        "ink",
        [x + 0.25 * face, 1.9, v],
        [u, 0.63, v + 0.21 * face],
        0.021,
        { last: 0 },
      );
      w.rod(
        pump,
        "cable",
        "loop." + f,
        "ink",
        [u, 0.63, v + 0.21 * face],
        [u, 0.57, v - 0.1 * face],
        0.021,
        { last: 0 },
      );
      w.rod(
        pump,
        "handle",
        f,
        "metal",
        [u, 0.57, v - 0.1 * face],
        [x + 0.28 * face, 1.4, v - 0.15 * face],
        0.028,
        { last: 0 },
      );
    }
  }
}

/** @param w - Native assembly. @param p - Admitted controls.
 * @param span - Available apron width. Vertical price slats are deliberately
 * outside the through aisles. Numerals are local polygonal stock, not fonts. */
function frontage(w: Assembly, p: Station, span: number) {
  if (p.kiosk) {
    const width = Math.min(13.2, span - 4);
    w.box("market", "block", "box", "stone", [0, 1.95, -8.2], [width, 3.66, 4.6]);
    w.box("market", "roof", "parapet", "blue", [0, 3.96, -8], [width + 0.44, 0.44, 5.33]);
    w.box("market", "band", "edge", "warning", [0, 4.21, -8], [width + 0.5, 0.1, 5.4]);
    // Opaque interior backplate, so even a non-transmitting representation
    // never advertises a visible sky through the unmodelled store.
    w.box("market", "pane", "backing", "ink", [0, 1.65, -5.87], [width - 0.65, 2.7, 0.09]);
    for (let i = -3; i <= 3; i++) {
      const x = ((width - 0.75) * i) / 6;
      w.box("market", "mullion", String(i), "metal", [x, 1.65, -5.8], [0.08, 2.72, 0.08], {
        last: 1,
      });
      w.box("market", "band", String(i), "paint", [x, 1.25, -5.745], [0.22, 0.055, 0.012], {
        last: 0,
      });
    }
    w.box("market", "hood", "awning", "paint", [0, 3.19, -5.57], [width, 0.16, 0.9], { last: 1 });
    // The shop is a non-enterable facade. A recessed-looking reveal,
    // contrasting transoms and a pair of pull bars mark a real threshold.
    w.box("market", "pane", "entrance", "ink", [0, 1.35, -5.73], [2.02, 2.46, 0.034], { last: 1 });
    for (const sign of [-1, 1]) {
      w.box("market", "stile", String(sign), "paint", [sign, 1.35, -5.69], [0.064, 2.46, 0.055], {
        last: 1,
      });
      w.box(
        "market",
        "handle",
        String(sign),
        "trim",
        [sign * 0.1, 1.16, -5.64],
        [0.048, 0.69, 0.054],
        { last: 0 },
      );
      const x = sign * (width / 4 + 0.36);
      for (const y of [0.55, 2.33])
        w.box(
          "market",
          "rail",
          String(sign) + "." + String(y * 100),
          "paint",
          [x, y, -5.724],
          [width / 2 - 1.35, 0.073, 0.056],
          { last: 1 },
        );
      for (const k of [0, 1, 2])
        w.box(
          "market",
          "shield",
          String(sign) + "." + String(k),
          k === 1 ? "warning" : "blue",
          [sign * (width / 2 - 1.01) - sign * k * 0.72, 1.54, -5.75],
          [0.64, 0.94, 0.03],
          { last: 1 },
        );
    }
    w.box("market", "band", "transom", "paint", [0, 2.56, -5.69], [2.1, 0.072, 0.059], { last: 1 });
    legend(new Lettering(w, "market.sign", [0, 3.965, -5.329], 1), "STOP", "paint", 1.74, 0.3);
    w.datum("entry", [0, 0.12, -5.62]);
    // A zebra across the clear 4.6 m between the pump kerbs and the
    // shop. Extend to one verge opposite the price pylon; a single turn
    // reaches the entrance without a footpath through a pump or column.
    if (p.markings) {
      const side = p.signRight ? -1 : 1;
      const n = Math.floor((span / 2 - 0.42) / 0.84);
      const engrave = (key: string, x: number, z: number, width: number, length: number) => {
        w.box("crossing", "band", key, "paint", [x, 0.125, z], [width, 0.01, length], {
          last: 1,
          solid: false,
        });
      };
      for (let j = 0; j < n; j++)
        engrave("stripe." + String(j), side * (0.37 + j * 0.84), -3.4, 0.41, 1.45);
      for (const sign of [-1, 1]) {
        engrave(
          "lane." + String(sign),
          side * (span / 2 - (sign === 1 ? 0.22 : 1.49)),
          3.895,
          0.1,
          14.13,
        );
        engrave("door." + String(sign), sign * 0.83, -4.71, 0.087, 1.66);
      }
      // A low kerbed landing and two warning posts define the door without
      // raising the entire forecourt or narrowing the side vehicle lanes.
      w.box("market", "base", "landing", "stone", [0, 0.17, -5.33], [width - 0.21, 0.1, 0.73], {
        last: 1,
      });
      for (const sign of [-1, 1]) {
        const x = sign * (width * 0.5 - 0.68);
        w.rod(
          "market",
          "post",
          "guard." + String(sign),
          "warning",
          [x, 0.12, -4.85],
          [x, 1, -4.85],
          0.086,
          { last: 1 },
        );
        w.rod(
          "market",
          "collar",
          "ring." + String(sign),
          "trim",
          [x, 0.73, -4.85],
          [x, 0.82, -4.85],
          0.089,
          { last: 0 },
        );
      }
    }
  }
  if (!p.pylon) return;
  const h = p.boardHeight,
    x = (span / 2 - 1.12) * (p.signRight ? 1 : -1);
  w.box("prices", "base", "shoe", "stone", [x, 0.36, 9.29], [2, 0.48, 0.94]);
  w.box("prices", "post", "blade", "blue", [x, (h + 0.56) / 2, 9.29], [1.58, h - 0.56, 0.48]);
  w.box("prices", "shield", "stripe", "warning", [x, h - 0.62, 9.29], [1.75, 1.26, 0.57]);
  const a = new Lettering(w, "prices.logo", [x, h - 0.64, 9.58], 1);
  a.line("chevron", "paint", 0.178, [-0.53, 0.22], [-0.1, -0.25], [0.54, 0.28]);
  for (const [j, n] of ["153", "167", "185"].entries()) {
    const y = h - 1.68 - j * 0.56;
    w.box("prices", "shield", String(j), "ink", [x, y, 9.55], [1.39, 0.49, 0.04], { last: 1 });
    legend(new Lettering(w, "price." + String(j), [x, y, 9.576], 1), n, "light", 0.91, 0.32);
  }
}

/** An independent site in metres, +Z streetward. The 22 m pad contains
 * 3.8 m or more of approach beyond either end of the islands. */
class FillingStation {
  readonly controls = controls;
  /** @param w - Host-owned geometry. @param p - Validated physical survey. */
  compose(w: Assembly, p: Station) {
    const span = (p.islands - 1) * p.pitch + 13,
      h = p.clearance;
    w.foot("pad", [0, 0, 0]);
    w.box("court", "floor", "slab", "stone", [0, 0.06, 0], [span, 0.12, 22]);
    for (let j = 0; j < p.islands; j++) island(w, p, (j - (p.islands - 1) / 2) * p.pitch, j);
    const roof = span - 3.6;
    w.box(
      "canopy",
      "roof",
      "soffit",
      "paint",
      [0, h + p.band / 2, 1.6],
      [roof, p.band, p.roofDepth],
    );
    w.box(
      "canopy",
      "band",
      "ribbon",
      "blue",
      [0, h + p.band * 0.54, 1.6],
      [roof + 0.09, p.band * 0.49, p.roofDepth + 0.09],
    );
    w.box(
      "canopy",
      "band",
      "edge",
      "warning",
      [0, h + p.band * 0.9, 1.6],
      [roof + 0.14, p.band * 0.15, p.roofDepth + 0.14],
    );
    for (let i = 0; i <= p.islands; i++) {
      const x = (i - p.islands / 2) * p.pitch;
      w.datum("aisle." + String(i), [x, 0.12, 10.7]);
      for (const s of [-1, 1])
        w.box(
          "canopy",
          "diffuser",
          "bay." + String(i) + "." + String(s),
          "light",
          [x, h - 0.023, 1.6 + s * 2.28],
          [0.5, 0.046, 1.12],
          { last: 1 },
        );
    }
    frontage(w, p, span);
  }
  /** @param p - Installed lighting. @param stock - Exact surveyed members.
   * @param level - Current distance. @returns Emission controls for installed lamps. */
  practicals(p: Station, stock: AssetConstruction, level: number) {
    return markingCircuits(p, stock, level, "Station lighting");
  }
}

export default register(new FillingStation(), {
  id: "filling-station",
  name: "Filling station",
  category: "Road services",
  kg: 116000,
  description: "Drive-through pump islands, split livery, lit price totem and store frontage.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Boulevard", "Two double-sided islands and a compact shop.", {}],
    [
      "Express",
      "One short island; open rear apron.",
      { islands: 1, kiosk: false, paired: false, roofDepth: 7, blue: 0x08605f, warning: 0x85bd46 },
    ],
    [
      "Travel court",
      "Three broad aisles with a tall totem.",
      {
        islands: 3,
        pitch: 6.75,
        clearance: 5,
        boardHeight: 7.1,
        blue: 0x252537,
        warning: 0xffb432,
        signRight: false,
      },
    ],
    [
      "Outskirts",
      "Long canopy on a quieter service road.",
      {
        islands: 2,
        pitch: 5.25,
        roofDepth: 10,
        band: 0.54,
        pylon: false,
        blue: 0x86252f,
        warning: 0xffffff,
        wear: 0.44,
      },
    ],
  ],
});
