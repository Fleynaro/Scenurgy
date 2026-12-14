import { galleryLightRig, type AssetConstruction, type GalleryModel } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import type { V } from "../construction/frame";
import {
  count,
  finish,
  lamp,
  range,
  stockChoice,
  tint,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";

const controls = {
  bays: count("Shelter bays", 3, 1, 6),
  pitch: range("Bay pitch", 1.3, 0.85, 2.2, 0.01, "m"),
  depth: range("Roof depth between columns", 1.55, 1, 2.9, 0.01, "m"),
  height: range("Eave height", 2.55, 2.15, 4, 0.01, "m"),
  crown: range("Barrel rise", 0.33, 0, 0.86, 0.01, "m"),
  lean: range("Rise toward the front", 0, -0.22, 0.45, 0.01, "m"),
  overhang: range("Roof end extension", 0.18, 0.06, 0.55, 0.01, "m"),
  gauge: range("Column width", 0.085, 0.055, 0.17, 0.005, "m"),
  thickness: range("Roof sheet gauge", 0.055, 0.025, 0.12, 0.005, "m"),
  frame: stockChoice("Frame stock", "metal", "wood"),
  roof: stockChoice("Roof skin", "metal", "wood", "glass"),
  glazing: stockChoice("Screen stock", "glass", "wood", "metal"),
  round: toggle("Round columns", false),
  back: toggle("Rear screens", true),
  left: toggle("Left return", true),
  right: toggle("Right return", false),
  screen: range("Screen height fraction", 0.82, 0.45, 0.9),
  mullions: count("Vertical pane divisions", 1, 0, 4),
  markers: count("Screen safety bands", 2, 0, 4),
  vacancy: range("Missing central pane fraction", 0),
  leanRail: toggle("Rear leaning rail", true),
  canopyLights: count("Under-eave light strips", 2, 0, 5),
  glass: tint("Screen tint", 0x6bacc1),
  ...finish,
  ...lamp,
  wood,
};
type Settings = Values<typeof controls>;

/** Static transit canopy; screens are individual physical, optically
 * transmissive panes rather than a tinted cube around the waiting area. */
class ShelterBuilder {
  readonly controls = controls;
  /** @param p - Checked roof settings. @param stock - Existing native strip poses.
   * @returns Under-eave lighting, with no stage override for a bare canopy. */
  practicals(p: Settings, stock: AssetConstruction): Pick<GalleryModel, "stage" | "lightControls"> {
    if (!p.canopyLights || !p.light) return {};
    const parts = new Map(stock.parts.map((part) => [String(part.id), part.pose.position]));
    const heads = Array.from({ length: p.canopyLights }, (_, i) => {
      const lens = "canopy.diffuser." + String(i);
      const centre = parts.get(lens);
      if (!centre) throw Error("Missing canopy strip");
      // Stay clear of the 47 mm diffuser even under a steeply leaning roof.
      const [x, y, z] = centre;
      return {
        id: "strip." + String(i),
        lens,
        label: "Eave strip " + String(i + 1) + " power",
        at: [x, y - 0.047 / 2 - 0.012, z] as const,
        color: p.light,
        range: 2.1 * p.height,
        intensity: 1.5 * p.height * p.height,
        emission: p.emission || 0.8,
        on: p.emission > 0,
        continuous: true,
      };
    });
    const { lights, lightControls } = galleryLightRig(heads);
    return { stage: { profile: "landscape", floor: "earth", sky: "day", lights }, lightControls };
  }
  /** @param w - Build plan. @param p - Bounded, admitted canopy data. */
  compose(w: Assembly, p: Settings) {
    const span = p.bays * p.pitch,
      d = p.depth / 2,
      h = p.height,
      g = p.gauge;
    const x = (i: number) => (i - p.bays / 2) * p.pitch;
    const roof = (u: number) => h + 4 * u * (1 - u) * p.crown + u * p.lean;
    // Every rear column carries a curved rib. At the front only two endpoint
    // legs are needed, avoiding invisible posts that seal the main entrance.
    for (let j = 0; j <= p.bays; j++) {
      const id = "support." + String(j);
      for (const side of [0, 1] as const) {
        if (side && j !== 0 && j !== p.bays) continue;
        const suffix = side ? "front" : "rear",
          z = side ? d : -d;
        const at = (y: number): V => [x(j), y, z];
        w.foot(id + "." + suffix, at(0));
        w.rod(id, "post", suffix, p.frame, at(0), at(roof(side)), g / 2, {}, p.round);
        w.rod(
          id,
          "base",
          suffix,
          p.frame,
          at(0),
          at(g * 1.6),
          g * 0.88,
          { taper: 0.78, last: 1 },
          p.round,
        );
        w.rod(
          id,
          "collar",
          suffix,
          "trim",
          at(g * 1.35),
          at(g * 1.7),
          g * 0.71,
          { last: 0 },
          p.round,
        );
      }
      // Parabolic section is divided in depth, never across glazed bays.
      // Shared endpoints make the strips meet even under a non-zero lean.
      const panels = p.crown === 0 ? 1 : 8;
      const node = (u: number, offset: number): V => [x(j), roof(u) + offset, -d + u * p.depth];
      for (let k = 0; k < panels; k++) {
        const a = k / panels,
          b = (k + 1) / panels;
        w.rod(
          id,
          "rib",
          String(k),
          p.frame,
          node(a, 0),
          node(b, 0),
          [g * 0.49, g * 0.44],
          {},
          false,
        );
        if (j !== 0) continue;
        const r = g * 0.42 + p.thickness / 2;
        // Use a sheared sheet: its vertical end faces match the adjacent
        // strip exactly; an oriented slab would instead leave a triangular slit.
        const m = (a + b) / 2,
          y = (roof(a) + roof(b)) * 0.5;
        w.box(
          "canopy",
          "roof",
          String(k),
          p.roof,
          [0, y + r, (m - 0.5) * p.depth],
          [p.depth / panels, p.thickness, span + p.overhang * 2],
          { angle: Math.PI / 2, grade: ((roof(b) - roof(a)) * panels) / p.depth },
        );
      }
      if (j < p.bays && p.back)
        this.panel(w, p, "back." + String(j), [x(j + 0.5), 0, -d], p.pitch - g, 0);
    }
    for (const side of [0, 1] as const) {
      w.box(
        "canopy",
        "rail",
        side ? "fascia" : "edge",
        p.frame,
        [0, roof(side), side ? d : -d],
        [span + p.overhang * 2, g * 1.8, g * 1.24],
      );
    }
    for (let j = 0; j < p.canopyLights; j++) {
      const t = (j + 1) / (p.canopyLights + 1);
      w.box(
        "canopy",
        "diffuser",
        String(j),
        "light",
        [0, roof(t) - g * 0.54, (t - 0.5) * p.depth],
        [span, 0.047, g * 0.83],
        { solid: false },
      );
    }
    if (p.left) this.panel(w, p, "side.left", [-span / 2, 0, 0], p.depth - g, Math.PI / 2);
    if (p.right) this.panel(w, p, "side.right", [span / 2, 0, 0], p.depth - g, -Math.PI / 2);
    if (p.leanRail) {
      // End brackets attach to the two back uprights, independent of glazing.
      const y = 0.89;
      for (const side of [-1, 1])
        w.rod(
          "rest",
          "brace",
          side < 0 ? "left" : "right",
          p.frame,
          [(side * span) / 2, y, -d],
          [(side * span) / 2, y, 0.18 - d],
          g * 0.34,
          {},
        );
      w.rod(
        "rest",
        "rail",
        "lean",
        "wood",
        [-span / 2, y, 0.18 - d],
        [span / 2, y, 0.18 - d],
        Math.max(g * 0.49, 0.046),
      );
      w.datum("rest", [0, y, 0.18 - d]);
    }
    w.datum("entrance", [0, 0, d]);
    w.datum("sign", [0, h + p.lean, d + g * 0.62]);
  }
  /** @param w - Analytic model. @param p - Panel parameters. @param id -
   * Wall address. @param centre - Floor station. @param span - Clear width.
   * @param angle - Frame tangent. Removing panes removes colliders as well;
   * the framing and handrail remain as independently visible members. */
  private panel(w: Assembly, p: Settings, id: string, centre: V, span: number, angle: number) {
    const n = p.mullions + 1,
      pitch = span / n;
    const height = (p.height + Math.min(p.lean, 0)) * p.screen,
      base = 0.11;
    const at = (u: number, y: number, v = 0): V => [
      centre[0] + u * Math.cos(angle) - v * Math.sin(angle),
      y,
      centre[2] + u * Math.sin(angle) + v * Math.cos(angle),
    ];
    const depth = p.glazing === "glass" ? 0.018 : 0.038;
    const gauge = Math.min(0.028, p.gauge * 0.41);
    for (let i = 0; i <= n; i++) {
      const u = i * pitch - span / 2;
      if (i > 0 && i < n)
        w.box(
          id,
          "mullion",
          String(i),
          p.frame,
          at(u, base + height / 2),
          [gauge, height, gauge * 1.8],
          { angle },
        );
      if (i === n || Math.abs((i + 0.5) / n - 0.5) < p.vacancy * 0.5) continue;
      const x = u + pitch / 2;
      w.box(
        id,
        "pane",
        String(i),
        p.glazing,
        at(x, base + height / 2),
        [pitch - gauge * 0.67, height, depth],
        { angle },
      );
      for (let k = 0; k < p.markers; k++) {
        const y = base + height * (0.49 + 0.063 * k);
        w.box(
          id,
          "band",
          String(i) + "." + String(k),
          "trim",
          at(x, y, depth / 2),
          [pitch - gauge, 0.028, 0.004],
          { angle, last: 1 },
        );
      }
    }
    for (const end of [0, 1])
      w.box(
        id,
        "rail",
        String(end),
        p.frame,
        at(0, base + height * end),
        [span, gauge * 1.6, gauge * 2.3],
        { angle },
      );
  }
}
export default register(new ShelterBuilder(), {
  id: "shelter",
  name: "Stops & canopies",
  category: "Transit",
  kg: 460,
  sheet: new URL("./examples.jpg", import.meta.url).href,
  description:
    "Open-front canopy with a pitched barrel, modular wind screens, fins, leaning rail and light strips.",
  presets: [
    ["City line", "Curved transit roof with side glazing and safety stripes.", {}],
    [
      "Wayside halt",
      "Painted timber, high overhang, open front and sides.",
      {
        bays: 2,
        frame: "wood",
        roof: "wood",
        glazing: "wood",
        crown: 0,
        lean: 0.22,
        left: false,
        mullions: 0,
        markers: 0,
        canopyLights: 0,
        overhang: 0.37,
        wood: 0x926446,
        wear: 0.76,
      },
    ],
    [
      "Atrium arcade",
      "Layered glass barrel and clear-span waiting area.",
      {
        bays: 4,
        round: true,
        roof: "glass",
        crown: 0.57,
        height: 2.96,
        depth: 2.04,
        gauge: 0.12,
        right: true,
        glass: 0x46979e,
        metal: 0x436776,
        trim: 0xbcdaca,
        markers: 1,
        leanRail: false,
      },
    ],
    [
      "Deserted tram stop",
      "Lost infill, dull oxidised canopy, empty light housings.",
      {
        bays: 2,
        mullions: 4,
        vacancy: 0.58,
        crown: 0.18,
        right: true,
        wear: 0.94,
        metal: 0x835645,
        trim: 0xb3a281,
        emission: 0,
        light: 0x918f88,
      },
    ],
  ],
});
