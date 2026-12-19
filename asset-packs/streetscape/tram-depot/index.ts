import { addServiceCampus, serviceControls } from "./campus";
import type { AssetConstruction, GalleryValues } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import { count, finish, lamp, range, tint, toggle, type Values } from "../construction/inputs";
import { blank } from "../construction/roadside";
import { markingCircuits, register } from "../construction/provider";

const controls = {
  width: range("Lot width", 26, 18, 44, 0.5, "m"),
  depth: range("Shed depth", 34, 22, 76, 0.5, "m"),
  foundation: range("Embed below apron datum", 0, 0, 0.2, 0.01, "m"),
  clearance: range("Door clearance", 5.9, 5.4, 7, 0.1, "m"),
  apron: range("Forecourt depth", 4.8, 2.4, 9, 0.1, "m"),
  sidings: count("Additional service bays", 2, 0, 2),
  spacing: range("Running track spacing", 3.08, 3, 3.6, 0.01, "m"),
  gauge: range("Track gauge", 1.435, 1, 1.6, 0.001, "m"),
  pitch: range("Ridge rise per metre", 0.27, 0, 0.36, 0.01),
  sheds: count("Roof monitors", 3, 1, 4),
  ribs: count("Workshop spans", 5, 3, 8),
  glazing: range("Glazed band height", 1.65, 0.75, 2.4, 0.05, "m"),
  insignia: toggle("Enamel transit mark", true),
  glazingRows: count("Workshop window courses", 2, 0, 2),
  louvres: toggle("Gable vent blades", true),
  stops: toggle("Buffer beams", true),
  stripe: toggle("Apron lines", true),
  overhead: toggle("Overhead line", true),
  ...finish,
  ...lamp,
  stone: tint("Wall masonry", 0x99604d),
  joint: tint("Paved apron", 0x878883),
  priority: tint("Striping", 0xe2a539),
  paint: tint("Door reveals", 0xe8e4d8),
  ink: tint("Shaded glazing", 0x304955),
  metal: tint("Roof sheeting", 0x41525b),
  trim: tint("Rails", 0x827c71),
};
type Depot = Values<typeof controls>;

/** @param w - Local survey. @param p - Site dials, in metres.
 * @param x - Track axis. @param k - Durable socket address.
 * The road drawing meets the running tracks at local −Z. Dead-end bays
 * sit wholly behind the doors; they must never advertise an external link. */
function road(w: Assembly, p: Depot, x: number, k: string, connected: boolean) {
  const end = p.depth / 2 - 0.86,
    start = -p.depth / 2 + (connected ? 0 : p.apron + 1.15);
  const z = (start + end) / 2,
    length = end - start,
    prefix = "road." + k;
  w.datum((connected ? "arrival." : "service.") + k, [x, 0.033, start]);
  w.datum("end." + k, [x, 0.033, end]);
  for (const s of [-1, 1]) {
    const m = String(s);
    // Longitudinal extrusion keeps both 78 mm rail tips square at
    // the join; a box sweep otherwise rounds away 6 mm per side at Mid.
    w.plate(
      prefix,
      "rail",
      m,
      "trim",
      [x + (s * p.gauge) / 2, 0.023, z],
      [0.078, 0.02, length],
      blank.rectangle,
      {
        solid: false,
      },
    );
    w.box(prefix, "liner", m, "lining", [x + (s * p.gauge) / 2, 0.019, z], [0.154, 0.007, length], {
      last: 1,
      solid: false,
    });
    if (p.stripe)
      w.box(prefix, "band", m, "priority", [x + s * 1.414, 0.02, z], [0.082, 0.005, length], {
        last: 1,
        solid: false,
      });
  }
  if (p.stops) {
    w.box(prefix, "base", "end", "metal", [x, 0.38, end - 0.31], [1.87, 0.76, 0.25]);
    w.box(prefix, "band", "stop", "priority", [x, 0.78, end - 0.31], [2.12, 0.27, 0.38], {
      last: 1,
    });
  }
  if (connected && p.overhead) {
    // A taller roof does not raise the wire suspended over the street.
    // Survey against the exact conductor section, including its last
    // cross-section, as for the rail heads. The upper carrier can end
    // outside short gates; never draw it through a low lintel.
    const cable = (id: string, h: number, thickness: number, last: 0 | 1) => {
      w.plate(
        prefix,
        "cable",
        id,
        "metal",
        [x, h, z],
        [thickness, thickness, length],
        blank.rectangle,
        { last, solid: false },
      );
    };
    cable("collector", 5.0975, 0.035, 1);
    if (p.clearance > 5.45) cable("messenger", 5.4235, 0.027, 0);
    w.datum("wire." + k, [x, 5.0975, start]);
  }
}

/** @param w - Static hall. @param p - Roof grid and finishes.
 * @param y - Wall head. Each pair of opposing pitches shares a ridge.
 * Triangular end panels close the real attic; flat roofs avoid a collapsed
 * section and use their own parapet, not a taller hidden bounding box. */
function roof(w: Assembly, p: Depot, y: number) {
  const span = (p.width - 0.18) / p.sheds,
    start = -p.depth / 2 + p.apron - 0.4;
  const end = p.depth / 2 - 0.05,
    rise = (p.pitch * span) / 2;
  for (let j = 0; j < p.sheds; j++) {
    const name = "monitor." + String(j),
      x = span * (j - (p.sheds - 1) / 2);
    for (const s of [-1, 1]) {
      w.box(
        name,
        "roof",
        String(s),
        "metal",
        [x + (s * span) / 4, y + 0.121 + rise / 2, (start + end) / 2],
        [span / 2, 0.242, end - start],
        { grade: -s * p.pitch },
      );
      if (rise > 0.1) {
        // Clockwise vertices about an interior point; not a zero-area apex.
        w.plate(
          name,
          "shield",
          String(s),
          "stone",
          [x, y + rise * 0.38, s === 1 ? end - 0.26 : start + 0.4],
          [span - 0.03, rise * 1.24, 0.14],
          [
            [-1, -0.63],
            [0, 1],
            [1, -0.63],
          ],
        );
      }
    }
    // Leave enough masonry over the lintel. A tiny gable may carry no
    // fan at all, rather than a vent projecting above a flat strip roof.
    if (p.louvres && rise > 0.62) {
      const width = Math.min(2.1, span * 0.31),
        height = Math.min(0.79, rise * 0.44);
      w.box(
        name,
        "pane",
        "vent",
        "ink",
        [x, y + rise * 0.31, start + 0.316],
        [width, height, 0.06],
        { last: 1 },
      );
      for (const i of [-1, 0, 1])
        w.box(
          name,
          "rib",
          "vent." + String(i),
          "trim",
          [x, y + rise * 0.31 + i * height * 0.25, start + 0.28],
          [width - 0.06, 0.04, 0.042],
          { last: 0 },
        );
    }
    w.box(
      name,
      "cap",
      "ridge",
      "paint",
      [x, y + 0.235 + rise, (start + end) / 2],
      [0.16, 0.104, end - start],
      { last: 1 },
    );
  }
}

/** @param w - Prepared side elevation. @param p - Workshop dimensions.
 * @param s - Opposing flanks. @param outer - Centre of shutter.
 * @param front - Door plane in local Z. @param panel - Shutter width.
 * Infill uses leftover span, leaving a return around the outer gutter.
 * Even the widest facade is split into short, independently framed bays.
 * The wall behind this dark back-painted glass is intentional: there is
 * no generated office on the maintenance aisle. */
function office(w: Assembly, p: Depot, s: number, outer: number, front: number, panel: number) {
  const g = "office." + String(s),
    lo = outer + panel * 0.5 + 0.28,
    high = p.width / 2 - 1.1,
    width = high - lo;
  if (width < 0.96 || !p.glazingRows) return;
  const count = Math.max(1, Math.round(width / 2.4));
  const n = width / count;
  for (let j = 0; j < p.glazingRows; j++) {
    const y = 1.78 + j * 2.32;
    const x = ((lo + high) * s) / 2;
    const group = g + "." + String(j);
    // The pane and its sill survive in Far. Subdivisions fall away first.
    w.box(group, "pane", "backing", "ink", [x, y, front - 0.207], [width, 1.26, 0.065], {
      solid: false,
    });
    w.box(
      group,
      "coping",
      "sill",
      "paint",
      [x, y - 0.655, front - 0.264],
      [width + 0.09, 0.108, 0.204],
      { solid: false },
    );
    w.box(
      group,
      "hood",
      "shade",
      "metal",
      [x, y + 0.731, front - 0.369],
      [width + 0.14, 0.094, 0.42],
      { last: 1 },
    );
    for (let i = 0; i <= count; i++) {
      const point = s * (lo + i * n);
      w.box(group, "mullion", String(i), "paint", [point, y, front - 0.244], [0.067, 1.34, 0.091], {
        last: 1,
      });
    }
    w.box(group, "rail", "vent", "trim", [x, y + 0.293, front - 0.26], [width, 0.052, 0.044], {
      last: 0,
    });
  }
}

/** @param w - Transit hall. @param p - Insignia and proportions.
 * @param front - Exterior wall plane. @param half - Half track pitch.
 * The T is an original plate graphic, not a road traffic signal.
 * Door-edge markings remain off the two running lines at all gauges. */
function signs(w: Assembly, p: Depot, front: number, half: number) {
  const g = "mark";
  const h = p.clearance;
  if (p.insignia) {
    w.box(g, "shield", "plate", "priority", [0, h + 0.83, front - 0.25], [1.12, 1.09, 0.13], {
      solid: false,
    });
    w.box(g, "glyph", "stem", "ink", [0, h + 0.752, front - 0.331], [0.17, 0.568, 0.035], {
      solid: false,
    });
    w.box(g, "glyph", "cross", "ink", [0, h + 1.082, front - 0.331], [0.76, 0.166, 0.035], {
      solid: false,
    });
  }
  if (!p.stripe) return;
  for (const s of [-1, 1]) {
    const x = s * (half + 1.57);
    w.box(
      g,
      "band",
      "panel." + String(s),
      "priority",
      [x, 1.14, front - 0.324],
      [0.213, 2.22, 0.086],
      { last: 1 },
    );
    for (let j = 0; j < 5; j++)
      w.box(
        g,
        "glyph",
        "stripe." + String(s) + "." + String(j),
        "ink",
        [x, 0.249 + j * 0.442, front - 0.379],
        [0.211, 0.189, 0.029],
        { last: 1, grade: s * 0.64 },
      );
  }
}

/** A maintenance facility, not a tram or a route. The collector wires
 * above the paired main doors align with the two external sockets. */
class TramDepot {
  readonly controls = controls;
  /** @param w - Publisher of the supports, rail datums and panel owners.
   * @param p - Exterior assignment, independent of the street direction. */
  compose(w: Assembly, p: Depot) {
    const side = p.width / 2,
      end = p.depth / 2,
      front = -end + p.apron;
    const y = p.clearance + 1.64,
      half = p.spacing / 2,
      opening = half + 1.45;
    const outer = half + 3.92;
    const bay = end - front,
      portal = "entry";
    // Maintain the installation datum at the approach, not on the soil
    // beneath it. Embed the same slab downwards into the prepared bank.
    // Recentring the entire depot would break the pair of surveyed rails.
    w.foot("centre", [0, 0, 0]);
    w.plate(
      "apron",
      "floor",
      "pad",
      "joint",
      [0, (0.018 - p.foundation) / 2, 0],
      [p.width, 0.018 + p.foundation, p.depth],
      blank.rectangle,
    );
    w.box("rear", "block", "wall", "stone", [0, y / 2, end - 0.22], [p.width - 0.68, y, 0.36]);
    w.box(
      portal,
      "band",
      "lintel",
      "stone",
      [0, p.clearance + 0.82, front],
      [p.width - 0.6, 1.64, 0.37],
    );
    w.box(
      portal,
      "coping",
      "lintel",
      "paint",
      [0, p.clearance + 0.09, front - 0.195],
      [p.width - 0.38, 0.18, 0.09],
    );
    for (const s of [-1, 1]) {
      const id = s < 0 ? "left" : "right",
        g = "workshop." + id;
      const spare = p.sidings === 2 || (s < 0 && p.sidings === 1);
      road(w, p, s * half, id, true);
      if (spare) road(w, p, s * outer, id + ".repair", false);
      // Fixed doors to dry bays, no through road. Only the two running
      // tracks below the common lintel remain unobstructed.
      const span = side - 0.34 - opening;
      w.box(
        g,
        "block",
        "wall",
        "stone",
        [s * (opening + span / 2), p.clearance / 2, front],
        [span, p.clearance, 0.37],
      );
      w.box(
        g,
        "post",
        "jamb",
        "paint",
        [s * (opening + 0.124), p.clearance / 2, front - 0.21],
        [0.248, p.clearance, 0.16],
      );
      const panel = spare ? 3.14 : 2.62,
        ht = spare ? p.clearance - 0.24 : 2.9;
      w.box(
        g,
        "shield",
        "portal",
        spare ? "metal" : "ink",
        [s * outer, ht / 2, front - 0.212],
        [panel, ht, 0.086],
      );
      w.box(
        g,
        "pane",
        "inset",
        spare ? "ink" : "metal",
        [s * outer, ht * 0.73, front - 0.266],
        [panel - 0.18, ht * 0.28, 0.048],
        { last: 1 },
      );
      for (let j = 1; j <= 4; j++)
        w.box(
          g,
          "rib",
          "door." + String(j),
          "trim",
          [s * outer, ht * j * 0.104, front - 0.271],
          [panel - 0.13, 0.041, 0.05],
          { last: 0 },
        );
      office(w, p, s, outer, front, panel);
      const x = s * (side - 0.32),
        height = y - 1.2 - p.glazing;
      w.box(
        g,
        "block",
        "foot",
        "stone",
        [x, height / 2, front + bay / 2],
        [0.29, height, bay - 0.2],
      );
      w.box(
        g,
        "pane",
        "high",
        "ink",
        [x, height + p.glazing / 2, front + bay / 2],
        [0.19, p.glazing, bay - 0.2],
      );
      w.box(g, "band", "eave", "stone", [x, y - 0.6, front + bay / 2], [0.29, 1.2, bay - 0.2]);
      for (let i = 0; i <= p.ribs; i++) {
        const z = front + 0.2 + ((bay - 0.46) * i) / p.ribs;
        w.box(g, "post", String(i), "paint", [x, y / 2, z], [0.455, y, 0.29]);
        if (i < p.ribs) {
          const zMid = z + (0.5 * (bay - 0.46)) / p.ribs;
          w.box(
            g,
            "mullion",
            String(i),
            "metal",
            [x, height + p.glazing / 2, zMid],
            [0.241, p.glazing, 0.086],
            { last: 1 },
          );
          const line = s * side * 0.44;
          w.box(
            g,
            "diffuser",
            String(i),
            "light",
            [line, p.clearance + 0.32, zMid],
            [1.62, 0.055, 0.22],
            { last: 0 },
          );
        }
      }
      w.rod(
        g,
        "post",
        "drain",
        "trim",
        [s * (side - 0.64), 0.06, front - 0.28],
        [s * (side - 0.64), y - 0.08, front - 0.28],
        0.077,
        { last: 1 },
      );
      w.box(
        g,
        "diffuser",
        "threshold",
        "light",
        [s * half, p.clearance + 0.6, front - 0.26],
        [1.17, 0.25, 0.11],
        { last: 1 },
      );
      w.box(
        g,
        "shield",
        "bay",
        "metal",
        [s * half, p.clearance + 0.68, front - 0.212],
        [1.41, 0.59, 0.064],
        { last: 1 },
      );
    }
    for (let j = 0; j < p.ribs; j++) {
      const z = front + 0.2 + (j * (bay - 0.46)) / p.ribs;
      w.box("loft", "brace", String(j), "metal", [0, y - 0.28, z], [p.width - 0.76, 0.47, 0.18], {
        last: 1,
      });
      if (p.overhead)
        w.box(
          "loft",
          "arm",
          String(j),
          "trim",
          [0, p.clearance + 0.12, z],
          [opening * 2, 0.058, 0.07],
          { last: 0 },
        );
    }
    signs(w, p, front, half);
    roof(w, p, y);
  }
  /** @param p - Light controls. @param stock - Prepared survey.
   * @param level - Distance. @returns Circuits on actual light bars only. */
  practicals(p: Depot, stock: AssetConstruction, level: number) {
    return markingCircuits(p, stock, level, "Workshop lighting");
  }
}
const definition = {
  id: "tram-depot",
  name: "Tram depot",
  category: "Transit",
  kg: 165000,
  description:
    "Two running tracks, optional service bays, glazed workshops and a pitched monitor roof.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Works hall", "Double approach with two side workshops.", {}],
    [
      "Terminus",
      "Short flat roof and no sidings.",
      {
        width: 18,
        depth: 24,
        apron: 3,
        sidings: 0,
        sheds: 1,
        pitch: 0,
        glazingRows: 1,
        insignia: false,
        stone: 0xa9b5bc,
        metal: 0x344556,
      },
    ],
    [
      "Power house",
      "Tall brick monitors with one covered service bay.",
      {
        width: 22,
        depth: 44,
        apron: 6,
        sidings: 1,
        sheds: 2,
        pitch: 0.32,
        metal: 0x396457,
        stone: 0xb67258,
      },
    ],
    [
      "Grand maintenance",
      "Four monitors, tall windows and a long concourse.",
      {
        width: 35,
        depth: 58,
        apron: 7,
        clearance: 6.5,
        sidings: 2,
        sheds: 4,
        pitch: 0.23,
        glazing: 2.1,
        stone: 0x647888,
        metal: 0x34404b,
        paint: 0xe8b94b,
      },
    ],
  ],
} as const;

/** Keep the installed versioned recipe, classic presets and classic mesh bytes
 * intact. Town generation also uses this catalogue card: its native build and
 * the extended inspector both consume the same additive campus survey. */
const hall = new TramDepot();
const classic = register(hall, definition);
const campus = register(
  {
    controls: { ...controls, ...serviceControls },
    compose(w, p) {
      hall.compose(w, p);
      addServiceCampus(w, p);
    },
    practicals(p, stock, level) {
      return hall.practicals(p, stock, level);
    },
  },
  definition,
);

export default {
  ...classic,
  native: campus.native,
  card(manifest: Parameters<typeof classic.card>[0]) {
    const baseline = classic.card(manifest);
    const extended = campus.card(manifest);
    /** @param values - Checked inspector or generation values. The pure
     * historical hall is replayed with exactly its original control set. */
    const standard = (values: GalleryValues) =>
      Object.fromEntries(
        Object.entries(values).filter(([key]) => !Object.hasOwn(serviceControls, key)),
      );
    return {
      ...extended,
      description:
        definition.description +
        " Optionally enclosed depot compound with an independent side drive, repair shop and warehouse.",
      build(values: GalleryValues) {
        return values.campus === false || values.campus === undefined
          ? baseline.build(standard(values))
          : extended.build(values);
      },
      buildGeometry(
        values: GalleryValues,
        context: Parameters<NonNullable<typeof extended.buildGeometry>>[1],
      ) {
        const bare = values.campus === false || values.campus === undefined;
        const card = bare ? baseline : extended;
        const settings = bare ? standard(values) : values;
        return card.buildGeometry?.(settings, context) ?? card.build(settings);
      },
    };
  },
};
