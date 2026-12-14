import { galleryLightRig, type AssetConstruction, type GalleryModel } from "@scenurgy/asset-sdk";
import type { Assembly } from "../construction/assembly";
import { add, type V } from "../construction/frame";
import {
  count,
  finish,
  lamp,
  range,
  stockChoice,
  toggle,
  wood,
  type Values,
} from "../construction/inputs";
import { register } from "../construction/provider";

const controls = {
  height: range("Arm shoulder height", 3.55, 2.1, 12, 0.05, "m"),
  radius: range("Lower shaft radius", 0.083, 0.05, 0.2, 0.001, "m"),
  taper: range("Top / foot radius", 0.64, 0.4, 1),
  shaft: stockChoice("Shaft stock", "metal", "wood"),
  square: toggle("Square mast", false),
  base: range("Plinth / mast height", 0.17, 0.06, 0.42),
  flutes: count("Relief ribs", 8, 0, 16),
  collars: count("Neck collars", 3, 0, 5),
  arms: count("Outboard lanterns", 2, 0, 6),
  central: toggle("Additional axial lantern", true),
  reach: range("Arm reach beyond head clearance", 0.42, 0, 2.4, 0.01, "m"),
  bow: range("Arm camber", 0.27, -0.2, 0.46, 0.01, "m"),
  lift: range("Arm tip elevation", 0.16, -0.16, 0.64, 0.01, "m"),
  spread: range("Radial clocking", -10, -180, 180, 1, "°"),
  pendant: toggle("Hang outer heads below arms", false),
  braces: toggle("Arm braces", true),
  width: range("Diffuser width", 0.32, 0.14, 0.72, 0.01, "m"),
  depth: range("Diffuser length / width", 1, 0.55, 2.6, 0.05, "×"),
  chamber: range("Diffuser height", 0.47, 0.08, 0.66, 0.01, "m"),
  flare: range("Diffuser tip / foot", 1.12, 0.7, 1.45),
  round: toggle("Circular lens section", false),
  bars: count("Guard ribs", 4, 0, 12),
  hood: range("Hood thickness", 0.12, 0.025, 0.28, 0.005, "m"),
  crest: range("Roof crown", 0.08, 0, 0.24, 0.01, "m"),
  ...finish,
  wood,
  ...lamp,
};
type Settings = Values<typeof controls>;
/** Masts, arm curves and luminaires live in the same local frame. No recipe
 * allocates a real light source or assumes the presence of a power system. */
class StreetLightBuilder {
  readonly controls = controls;
  /** Keep every surveyed diffuser on a circuit, including the axial head.
   * The two practicals remain a bounded approximation of the spill. */
  practicals(p: Settings, stock: AssetConstruction): Pick<GalleryModel, "stage" | "lightControls"> {
    const heads = Array.from({ length: p.arms }, (_, i) => "lantern." + String(i));
    if (p.central || !p.arms) heads.push("apex");
    if (p.light === 0) return {};
    const actual = new Set(stock.parts.map((v) => String(v.id)));
    const lamps = heads.flatMap((id, i) => {
      const datum = stock.attachments.find((q) => q.id === "mount." + id);
      const lens = id + ".diffuser.lens";
      if (!datum || !actual.has(lens)) return [];
      const [x, y, z] = datum.pose.position;
      return [
        {
          id,
          lens,
          label: "Lantern " + String(i + 1) + " power",
          emission: p.emission || 0.8,
          on: p.emission > 0,
          continuous: true,
          at: [x, y - p.chamber / 2 - 0.06, z] as const,
          color: p.light,
          range: p.height * 2.3,
          intensity: 3.6 * p.height * p.height,
        },
      ];
    });
    if (lamps.length !== heads.length) return {};
    const { lights, lightControls } = galleryLightRig(lamps);
    return {
      stage: { profile: "landscape", floor: "earth", sky: "day", lights },
      lightControls,
    };
  }
  /** @param w - Preparation assembly. @param p - Checked settings. */
  compose(w: Assembly, p: Settings) {
    const h = p.height,
      r = p.radius,
      b = h * p.base,
      top = r * p.taper;
    const at = (y: number): V => [0, y, 0];
    w.foot("sole", at(0));
    w.datum("shoulder", at(h));
    // Cast foot comprises a flange, flared drum and a moulded shoulder.
    // Derive dimensions from stock so a narrow wood post need not use a
    // pedestal designed for a highway luminaire.
    w.rod(
      "mast",
      "base",
      "flange",
      p.shaft,
      at(0),
      at(b * 0.13),
      r * 2.42,
      { taper: 0.87 },
      !p.square,
    );
    w.rod(
      "mast",
      "base",
      "drum",
      p.shaft,
      at(b * 0.13),
      at(b * 0.87),
      r * 1.87,
      { taper: 0.77 },
      !p.square,
    );
    w.rod(
      "mast",
      "collar",
      "shoulder",
      p.shaft,
      at(b * 0.87),
      at(b),
      r * 1.69,
      { taper: 0.61 },
      !p.square,
    );
    w.rod("mast", "post", "shaft", p.shaft, at(b), at(h), r, { taper: p.taper }, !p.square);
    w.rod(
      "mast",
      "band",
      "foot",
      "trim",
      at(b * 0.79),
      at(b * 0.85),
      r * 1.59,
      { last: 1 },
      !p.square,
    );
    for (let i = 0; i < p.flutes; i++) {
      const a = (2 * Math.PI * i) / p.flutes;
      const c = Math.cos(a),
        s = Math.sin(a);
      const surface = p.square ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1;
      const rib = (y: number, d: number): V => [r * d * c * surface, b * y, r * d * s * surface];
      w.rod("mast", "rib", String(i), p.shaft, rib(0.17, 1.83), rib(0.79, 1.49), r * 0.085, {
        last: 0,
      });
    }
    for (let i = 0; i < p.collars; i++) {
      const y = h - (i + 0.6) * h * 0.024;
      w.rod(
        "mast",
        "collar",
        String(i),
        i % 2 ? "trim" : p.shaft,
        at(y),
        at(y + h * 0.009),
        top * 1.68,
        { last: 1 },
        !p.square,
      );
    }
    // Radius of a circumscribed head bounds both elliptical and rectangular
    // hoods. Use the chord between neighbours to avoid overlapping crowns,
    // including six broad heads or a tall centre lamp with two outer arms.
    const envelope = 0.62 * p.width * Math.max(1, p.flare) * Math.hypot(1, p.depth);
    const clearance = p.arms < 2 ? envelope : envelope / Math.sin(Math.PI / p.arms);
    const reach = p.reach + Math.max(clearance, p.central ? 2.05 * envelope : envelope + top);
    const gauge = Math.min(0.056, r * 0.54);
    for (let j = 0; j < p.arms; j++) {
      const id = "arm." + String(j),
        a = (p.spread * Math.PI) / 180 + (j * 2 * Math.PI) / p.arms;
      const along = (t: number): V => [
        reach * t * Math.cos(a),
        h + p.lift * t + p.bow * 4 * t * (1 - t),
        reach * t * Math.sin(a),
      ];
      // The quadratic centreline is sampled at five spans. Internal overlaps
      // cover the bevel at a joint instead of leaving a portal to the interior.
      for (let i = 0; i < 5; i++) {
        const from = along(i / 5),
          to = along((i + 1) / 5),
          d = add(to, from, -1);
        w.rod(
          id,
          "arm",
          String(i),
          "metal",
          add(from, d, i === 0 ? 0 : -0.035),
          add(to, d, i === 4 ? 0 : 0.035),
          gauge,
        );
      }
      if (p.braces)
        w.rod(
          id,
          "brace",
          "gusset",
          "metal",
          at(h - Math.min(0.52, h * 0.16)),
          along(0.52),
          gauge * 0.64,
          { last: 1 },
        );
      const t = along(1);
      // Leave space for a pendant roof between hook and optical throat.
      const dy = p.pendant ? -(p.hood + p.chamber + 0.12) : 0.14;
      w.rod(id, "collar", "stem", "metal", t, add(t, [0, p.pendant ? -0.14 : dy, 0]), gauge);
      this.head(w, p, "lantern." + String(j), add(t, [0, dy, 0]), a);
    }
    if (p.central || p.arms === 0) {
      const y = h + (p.arms > 0 ? Math.max(0.32, p.lift + 0.21) : 0.08);
      w.rod("mast", "collar", "stem", p.shaft, at(h), at(y), top * 0.91);
      this.head(w, p, "apex", at(y), 0);
    } else
      w.rod("mast", "cap", "boss", "trim", at(h), at(h + top * 1.5), top * 1.35, { taper: 0.52 });
  }
  /** @param w - Assembly. @param p - Lamp controls. @param id - Physical
   * head ID. @param o - Bottom of diffuser. @param angle - Arm azimuth.
   * A lamp always has a visible emitting surface even when emission is zero. */
  private head(w: Assembly, p: Settings, id: string, o: V, angle: number) {
    const at = (dy: number): V => add(o, [0, dy, 0]),
      r = p.width / 2,
      d = r * p.depth,
      h = p.chamber;
    const lip = Math.min(0.044, h * 0.25);
    w.datum(id, at(h / 2), angle);
    w.rod(id, "collar", "socket", "metal", at(-lip), o, [r * 1.09, d * 1.09], { angle }, p.round);
    w.rod(id, "diffuser", "lens", "light", o, at(h), [r, d], { angle, taper: p.flare }, p.round);
    w.rod(
      id,
      "hood",
      "canopy",
      "metal",
      at(h),
      at(h + p.hood),
      [r * p.flare * 1.22, d * p.flare * 1.22],
      { angle, taper: 0.43 },
      p.round,
    );
    w.rod(
      id,
      "band",
      "valance",
      "trim",
      at(h),
      at(h + p.hood * 0.21),
      [r * p.flare * 1.25, d * p.flare * 1.25],
      { angle, last: 1 },
      p.round,
    );
    if (p.crest > 0)
      w.rod(id, "finial", "crown", "trim", at(h + p.hood), at(h + p.hood + p.crest), r * 0.15, {
        taper: 0.33,
        last: 1,
      });
    for (let i = 0; i < p.bars; i++) {
      const a = (i * Math.PI * 2) / p.bars + (p.round ? 0 : Math.PI / 4),
        c = Math.cos(a),
        s = Math.sin(a);
      const k = p.round ? 1 : 0.94 / Math.max(Math.abs(c), Math.abs(s));
      const v: V = [
        k * (r * c * Math.cos(angle) - d * s * Math.sin(angle)),
        0,
        k * (r * c * Math.sin(angle) + d * s * Math.cos(angle)),
      ];
      w.rod(id, "rib", String(i), "metal", add(o, v), add(at(h), v, p.flare), r * 0.084, {
        last: 1,
      });
    }
  }
}
export default register(new StreetLightBuilder(), {
  id: "street-light",
  // Sandbox-only detachable footing. Native support leases still own the
  // installed column; recipes and geometry are identical with no game host.
  contact: { kind: "breakaway", speed: 7 },
  name: "Street & park lights",
  category: "Lighting",
  kg: 64,
  description: "Parameterized fluted mast, multi-arm crown, hanging or upright light chambers.",
  sheet: new URL("./examples.jpg", import.meta.url).href,
  presets: [
    ["Promenade triad", "Three brass-trimmed lamps and arched brackets.", {}],
    [
      "Timber lane",
      "A single caged light on a square wooden post.",
      {
        height: 2.5,
        arms: 0,
        shaft: "wood",
        square: true,
        flutes: 0,
        collars: 1,
        emission: 0.45,
        width: 0.43,
        hood: 0.25,
        light: 0xffae54,
      },
    ],
    [
      "Avenue pair",
      "Twin low-profile pendant diffusers on long arms.",
      {
        height: 6.6,
        central: false,
        pendant: true,
        braces: false,
        reach: 1.8,
        lift: 0.46,
        bow: 0.14,
        arms: 2,
        flutes: 0,
        collars: 0,
        round: true,
        flare: 1,
        depth: 2.1,
        width: 0.41,
        hood: 0.085,
        chamber: 0.09,
        crest: 0,
        bars: 0,
        metal: 0x697a83,
        trim: 0x425464,
        light: 0xdef8ff,
      },
    ],
    [
      "Orbital quay",
      "Six turquoise columns with staggered central lantern.",
      {
        arms: 6,
        central: true,
        round: true,
        depth: 0.75,
        bars: 0,
        chamber: 0.57,
        taper: 0.93,
        flare: 0.72,
        width: 0.27,
        hood: 0.055,
        crest: 0,
        light: 0x45f3fb,
        metal: 0x132436,
        trim: 0xb9effb,
        lift: 0.35,
        bow: -0.12,
        reach: 0.27,
        emission: 1.7,
      },
    ],
  ],
});
