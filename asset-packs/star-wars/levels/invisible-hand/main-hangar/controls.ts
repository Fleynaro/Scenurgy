import { profiles, type Profile } from "@scenurgy/levels-pack";
import { checkedGalleryValues, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";

/** [minimum, maximum, UI step, reference, caption, group]. Distances are
 * metres, controls marked as fractions are dimensionless. These are artistic
 * measurements inferred from supplied views, not surveyed vessel dimensions.
 * The ship's airlock and a crew corridor have intentionally unrelated sizes. */
const ranges = {
  width: [46, 94, 0.25, 64, "Clear deck span (m)", "Envelope"],
  depth: [55, 124, 0.25, 78, "Fore–aft span (m)", "Envelope"],
  height: [16, 29, 0.1, 21, "Top plating height (m)", "Envelope"],
  bayAt: [0, 1, 0.01, 0.5, "Plate along side", "Sides"],
  bays: [3, 11, 1, 7, "Longitudinal wall divisions", "Sides"],
  band: [0.31, 0.44, 0.001, 0.383, "Skirting / height", "Sides"],
  ventRows: [3, 13, 1, 8, "Blades per exhaust", "Sides"],
  jamb: [0.16, 0.8, 0.01, 0.41, "Pilaster width (m)", "Sides"],
  foot: [0.16, 1.32, 0.01, 0.85, "Pilaster depth (m)", "Sides"],
  covers: [0, 4, 1, 2, "Recesses per bay", "Sides"],
  hatchEvery: [1, 5, 1, 2, "Hatch repeat interval", "Sides"],
  doorWidth: [2, 9, 0.05, 4.2, "Crew width (m)", "Access"],
  doorHeight: [2.3, 7, 0.05, 3.8, "Crew height (m)", "Access"],
  doorCount: [1, 3, 1, 1, "Openings per active side", "Access"],
  doorShift: [-0.34, 0.34, 0.01, 0, "Opening / bay offset", "Access"],
  reveal: [0.18, 1.35, 0.01, 0.72, "Door frame depth (m)", "Access"],
  aperture: [0.45, 0.965, 0.005, 0.91, "Flight mouth / width", "Flight"],
  head: [0.39, 0.76, 0.001, 0.653, "Flight mouth / height", "Flight"],
  bevel: [0.035, 0.235, 0.001, 0.115, "Clipped corner / height", "Flight"],
  leaves: [4, 18, 1, 10, "Shutter divisions", "Flight"],
  lip: [0.11, 0.87, 0.01, 0.38, "Flight gasket width (m)", "Flight"],
  opacity: [0.02, 0.62, 0.005, 0.105, "Atmosphere veil opacity", "Flight"],
  beamPairs: [1, 4, 1, 2, "Pairs of cross beams", "Roof"],
  roofPanels: [5, 20, 1, 13, "Deckhead plate rows", "Roof"],
  drop: [2.1, 5.1, 0.1, 4, "Carriage drop (m)", "Roof"],
  track: [0.14, 0.36, 0.00025, 0.21875, "Rail spread / width", "Roof"],
  girder: [1.7, 4.1, 0.1, 2.9, "Longitudinal rail width (m)", "Roof"],
  outriggers: [1, 5, 1, 3, "Fascia straps per bay", "Roof"],
  spots: [1, 6, 1, 3, "Light pairs per section", "Roof"],
  paint: [0, 0xffffff, 1, 0x798990, "Panel enamel", "Finish"],
  frame: [0, 0xffffff, 1, 0x304149, "Petrol bands", "Finish"],
  steel: [0, 0xffffff, 1, 0xa3aeb1, "Brushed alloy", "Finish"],
  soffit: [0, 0xffffff, 1, 0x3e4852, "Deckhead shade", "Finish"],
  line: [0, 0xffffff, 1, 0x62b5ff, "Aperture rim", "Finish"],
  lamp: [0, 0xffffff, 1, 0xfff4d7, "Work lights", "Finish"],
  signal: [0, 0xffffff, 1, 0xff8539, "Locator lamps", "Finish"],
  wear: [0, 1, 0.01, 0.63, "Streaks and scoring", "Finish"],
  gloss: [0, 1, 0.01, 0.52, "Metal polish", "Finish"],
  bounce: [0, 1, 0.01, 0.32, "Metal reflectance", "Finish"],
  gain: [0, 3, 0.01, 1.17, "Light intensity", "Finish"],
  seed: [0, 65535, 1, 37, "Grain seed", "Finish"],
  lod: [0, 2, 1, 0, "Detail", "View"],
} as const;
const flags = {
  sampleStarboard: [false, "Inspect starboard side", "Sides"],
  port: [true, "Open port side", "Access"],
  starboard: [true, "Open starboard side", "Access"],
  throughFlight: [false, "Second flight mouth", "Flight"],
  flightClosed: [false, "Close solid flight shutter", "Flight"],
  atmosphere: [true, "Transmissive atmosphere screen", "Flight"],
  spaceView: [true, "Star field for viewing", "Flight"],
  cutaway: [false, "Inspect through roof and starboard side", "View"],
} as const;
export type HangarLod = 0 | 1 | 2;
export type MainHangarControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
} & { readonly profile: Profile };
export const mainHangarDefaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
  profile: "chamfer",
} as MainHangarControls;
export type MainKind = "room" | "wall" | "gate" | "truss";
const all: GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    kind: "toggle",
    label,
    group,
  })),
  {
    key: "profile",
    label: "Crew profile",
    kind: "select",
    group: "Access",
    options: profiles.map((value) => ({ value, label: value })),
  },
];
/** @param kind - Independently viewable component.
 * @returns Only the controls used by that component. */
export function mainHangarFields(kind: MainKind = "room") {
  if (kind === "room") return all.filter((f) => !["bayAt", "sampleStarboard"].includes(f.key));
  return all.filter((f) => {
    if (f.key === "lod" || f.key === "height") return true;
    if (f.group === "Finish")
      return !((kind === "gate" && f.key === "signal") || (kind === "wall" && f.key === "line"));
    if (kind === "gate")
      return f.group === "Flight" || ["width", "drop", "roofPanels"].includes(f.key);
    if (kind === "wall")
      return (
        (["Sides", "Access"].includes(f.group ?? "") &&
          !["port", "starboard", "doorCount"].includes(f.key)) ||
        ["depth", "outriggers", "drop"].includes(f.key)
      );
    return (
      (f.group === "Roof" && f.key !== "outriggers") || ["width", "depth", "bays"].includes(f.key)
    );
  });
}
export type MainEdits = Partial<MainHangarControls>;
/** @param values - Exact low-level edits; finite counts and bounded
 * colours are verified before any material or mesh allocation. */
export function admitMain(values: MainEdits = {}): MainHangarControls {
  const c = { ...mainHangarDefaults, ...values };
  for (const [k, v] of Object.entries(c)) {
    if (Object.hasOwn(ranges, k)) {
      const [lo, hi, step] = ranges[k as keyof typeof ranges];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < lo ||
        v > hi ||
        (step === 1 && !Number.isInteger(v))
      )
        throw RangeError("Invalid main hangar channel " + k);
    } else if (
      Object.hasOwn(flags, k)
        ? typeof v !== "boolean"
        : k !== "profile" || !profiles.some((p) => p === v)
    )
      throw RangeError("Unknown main hangar control " + k);
  }
  return c;
}
/** Expand snapshots on the same control surface shown to the director. */
export function recipe(
  kind: MainKind,
  name: string,
  description: string,
  patch: MainEdits = {},
): GalleryPreset {
  const c = admitMain(patch),
    fields = mainHangarFields(kind);
  return {
    name,
    description,
    values: checkedGalleryValues(
      { fields },
      Object.fromEntries(fields.map((f) => [f.key, c[f.key as keyof MainHangarControls]])),
    ),
  };
}
