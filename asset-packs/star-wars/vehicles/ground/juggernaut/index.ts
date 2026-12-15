import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryBuildContext,
  type GalleryTextureQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { color, controls, type Level } from "../../../shared/deck-vehicle/controls";

const settings = controls({
  width: [0.92, 1.06, 0.01, 1, "Transverse scale", "Chassis"],
  stroke: [0.31, 0.59, 0.01, 0.48, "Suspension travel (m)", "Chassis"],
  maxSpeed: [9, 26, 0.5, 19, "Speed governor (m/s)", "Chassis"],
  drive: [1.3, 5, 0.1, 3.4, "Traction (m/s²)", "Chassis"],
  brake: [3, 10, 0.1, 6.8, "Braking (m/s²)", "Chassis"],
  rows: [3, 8, 1, 7, "Aft seating pairs", "Interior"],
  rack: [0, 1, 0.01, 0.8, "Locker depth", "Interior"],
  view: [0, 3, 1, 0, "Inspection · exterior / cab / saloon / entry", "Interior"],
  light: [0, 2, 0.05, 1, "Work lights", "Interior"],
  consoleGlow: [0, 2, 0.05, 1, "Instrument brightness", "Interior"],
  hull: color("Shell", 0xbabbbb),
  trim: color("Gaiters", 0x464c51),
  stripe: color("Unit stripe", 0x872f32),
  hub: color("Hub casting", 0x85888a),
  rubber: color("Tyre", 0x303136),
  lining: color("Cabin lining", 0x868b8e),
  seat: color("Upholstery", 0x363a44),
  instrument: color("Status glass", 0x459dff),
  seed: [0, 65535, 1, 611, "Panel seed", "Coatings"],
  dust: [0, 1, 0.01, 0.27, "Dust", "Coatings"],
  wear: [0, 1, 0.01, 0.49, "Edge wear", "Coatings"],
  gloss: [0, 1, 0.01, 0.35, "Clear coat", "Coatings"],
});
export type Controls = typeof settings.defaults;
const levels = ["near", "mid", "far"] as const;
const fields = [
  ...settings.fields,
  {
    kind: "select" as const,
    key: "lod",
    group: "Representation",
    label: "Geometry detail",
    options: levels.map((value) => ({ value, label: value })),
  },
];
/** Local integer selectors are discrete even for remote numeric recipes. */
export async function buildJuggernaut(
  level: Level = 0,
  patch: Partial<Controls> = {},
  quality: GalleryTextureQuality = "standard",
) {
  const p = settings.decode(patch);
  if (!levels[level] || ![p.rows, p.view, p.seed].every(Number.isInteger))
    throw RangeError("Invalid A6 recipe");
  return (await import("./builder")).assemble(p, level, quality);
}
function load(
  values: GalleryValues,
  quality: GalleryTextureQuality,
  context?: GalleryBuildContext,
) {
  const { lod, ...p } = checkedGalleryValues({ fields }, values);
  const level = lod === "far" ? 2 : lod === "mid" || context?.geometryQuality === "eco" ? 1 : 0;
  return buildJuggernaut(level, p as Partial<Controls>, quality);
}
function sample(name: string, description: string, patch: Partial<Controls> = {}) {
  return { name, description, values: { ...settings.defaults, ...patch, lod: "near" } };
}
/** Card discovery loads no polygon stock, crew, flight systems or unrelated pack builders. */
export const juggernautGallery: GalleryBuilder = {
  id: "juggernaut",
  name: "HAVw A6 Juggernaut",
  category: "Vehicles",
  description:
    "Ten-wheel transport · drive in Field, stop and use F at the side door. Adapted geometry by Anthony Schmidt (@risto296), CC BY-NC 4.0; noncommercial only.",
  tags: ["HAVw", "A6", "Juggernaut", "Star Wars", "ground", "transport", "Джаггернаут"],
  heavy: true,
  geometryQuality: true,
  fields,
  presets: [
    sample("Republic grey", "Surveyed stance, red broken belt and independent wheel travel."),
    sample("Forward cab", "Dual consoles and a raised third station.", { view: 1 }),
    sample("Passenger deck", "Inward-facing seating, overhead stowage and work lighting.", {
      view: 2,
      rows: 8,
    }),
    sample("Side access", "Use Side platform to fold out the boarding leaf.", { view: 3 }),
    sample("Dust crossing", "Ochre trim and light fittings on a weathered, narrower body.", {
      seed: 458,
      width: 0.96,
      wear: 0.82,
      dust: 0.85,
      gloss: 0.1,
      hull: 0xb0a58f,
      stripe: 0x774639,
      hub: 0x938775,
      rows: 4,
    }),
    sample("Depot blue", "Clean grey-blue enamel with a white belt and orange instruments.", {
      seed: 129,
      wear: 0.08,
      dust: 0.02,
      hull: 0x707e89,
      stripe: 0xe7e6d9,
      instrument: 0xff9a42,
      gloss: 0.7,
    }),
  ],
  build: (values) => load(values, "standard"),
  buildGeometry: (values, context) => load(values, "standard", context),
  buildInspection: load,
};

/** Collision proxies, contacts and part identities independent of a mesh build. */
export async function describeJuggernaut(patch: Partial<Controls> = {}) {
  return (await import("./construction")).construction(settings.decode(patch));
}
