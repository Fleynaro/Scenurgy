import { checkedGalleryValues, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";
import { profiles, type Profile } from "@scenurgy/levels-pack";
import { deckFields, deckDefaults, type DeckControls } from "../kit";

/** [minimum, maximum, slider increment, reference, label, inspector tab].
 * The transverse span, straight section and elliptic bow are separate:
 * increasing the number of facets never stretches furniture or ports. */
const ranges = {
  halfWidth: [14, 21, 0.25, 16, "Half width (m)", "Layout"],
  aft: [-18, -13, 0.25, -14, "Aft plane Z (m)", "Layout"],
  shoulder: [2.5, 5, 0.25, 3, "Bow spring Z (m)", "Layout"],
  bowRadius: [12.5, 17, 0.25, 14, "Bow depth (m)", "Layout"],
  bays: [5, 11, 2, 7, "Bow panes", "Layout"],
  sideBays: [2, 5, 1, 3, "Panes on each side", "Layout"],
  upperHeight: [2.3, 3, 0.05, 2.6, "Walk board Y (m)", "Layout"],
  height: [9.5, 14, 0.1, 10.6, "Clear deck height (m)", "Layout"],
  portalX: [-2.5, 2.5, 0.05, 0, "Entry lateral offset (m)", "Aft"],
  portalWidth: [3.2, 5.2, 0.1, 4.2, "Entry width (m)", "Aft"],
  portalHeight: [3, 4.4, 0.1, 3.8, "Entry height (m)", "Aft"],
  corridorLength: [5, 22, 0.25, 11, "Approach length (m)", "Aft"],
  bend: [-55, 55, 1, 0, "Approach bend (°)", "Aft"],
  outerWidth: [2.6, 6, 0.1, 4.2, "Distant aperture (m)", "Aft"],
  surround: [0.34, 1.3, 0.02, 0.86, "Entry reveal (m)", "Aft"],
  sideHatches: [0, 2, 1, 2, "Sealed access panels", "Aft"],
  conduits: [1, 8, 1, 4, "Conduits per wing", "Aft"],
  hatchLights: [0, 7, 1, 4, "Entry indicators", "Aft"],
  sill: [0.68, 1.55, 0.01, 1.04, "Pane sill (m)", "Glazing"],
  rake: [0.3, 3, 0.05, 2.45, "Glass head outset (m)", "Glazing"],
  cowl: [1.35, 3, 0.05, 2.1, "Upper cowl (m)", "Glazing"],
  stile: [0.36, 0.87, 0.01, 0.63, "Mullion width (m)", "Glazing"],
  reveal: [0.07, 0.34, 0.01, 0.21, "Frame relief (m)", "Glazing"],
  railLights: [0, 10, 1, 6, "Sill lights per pane", "Glazing"],
  cassettes: [2, 9, 1, 5, "Brow panels per pane", "Glazing"],
  glass: [0.055, 0.85, 0.005, 0.155, "Pane opacity", "Glazing"],
  strutRadius: [0.15, 0.36, 0.01, 0.24, "Shaft radius (m)", "Struts"],
  socketRadius: [0.46, 0.78, 0.01, 0.61, "Cuff radius (m)", "Struts"],
  socketHeight: [1.2, 2.25, 0.05, 1.85, "End housing (m)", "Struts"],
  flutes: [6, 14, 1, 9, "Cuff inserts", "Struts"],
  postHeight: [6, 15, 0.1, 10, "Standalone height (m)", "Struts"],
  rackWidth: [0.9, 2.6, 0.05, 1.85, "Light grille width (m)", "Overhead"],
  rackSpacing: [2, 4, 0.05, 2.85, "Grille offset (m)", "Overhead"],
  panels: [3, 11, 1, 7, "Grilles per row", "Overhead"],
  slats: [8, 34, 1, 22, "Slots per grille", "Overhead"],
  spotCount: [1, 10, 1, 6, "Spot pairs", "Overhead"],
  ceilingRibs: [3, 12, 1, 7, "Ceiling seams", "Overhead"],
  roofLights: [0, 8, 1, 3, "Amber lamps", "Overhead"],
  seed: [0, 65535, 1, 2913, "Detail seed", "Inspection"],
  starCount: [0, 4000, 100, 3200, "Backdrop stars", "Inspection"],
  lod: [0, 2, 1, 0, "Detail level", "Inspection"],
  bulkColor: [0, 0xffffff, 1, 0x365364, "Bulkhead blue", "Palette"],
  rimColor: [0, 0xffffff, 1, 0x293844, "Dark steel", "Palette"],
  plateColor: [0, 0xffffff, 1, 0x716b67, "Ceiling plates", "Palette"],
  bevelColor: [0, 0xffffff, 1, 0x979ea7, "Brushed edges", "Palette"],
  metalColor: [0, 0xffffff, 1, 0xa47c4b, "Brass insets", "Palette"],
  glassColor: [0, 0xffffff, 1, 0x526d89, "Glass tint", "Palette"],
  lampColor: [0, 0xffffff, 1, 0xffda8d, "Warm strips", "Palette"],
  slotColor: [0, 0xffffff, 1, 0x79bedc, "Grille lights", "Palette"],
  emberColor: [0, 0xffffff, 1, 0xfe5727, "Amber lights", "Palette"],
  roughness: [0.15, 0.88, 0.01, 0.44, "Plate roughness", "Palette"],
  wear: [0, 0.85, 0.01, 0.17, "Panel weathering", "Palette"],
  shading: [0, 1, 0.01, 0.84, "Deck grain depth", "Palette"],
  bounce: [0, 0.5, 0.01, 0.13, "Metal reflectance", "Palette"],
  glow: [0, 2.8, 0.05, 1.35, "Emission strength", "Palette"],
} as const;
const toggles = {
  cutaway: [true, "Inspection cut", "Inspection"],
  stars: [false, "Space backdrop", "Inspection"],
  approach: [false, "Fit outer passage", "Aft"],
  table: [true, "Tactical table", "Fittings"],
  chair: [true, "Observation seat", "Fittings"],
  beacons: [true, "Paired lamp standards", "Fittings"],
  wingConsoles: [true, "Wing consoles", "Fittings"],
  struts: [true, "Twin supports", "Fittings"],
} as const;
export type Detail = 0 | 1 | 2;
export type ShellControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof toggles]: boolean;
} & { readonly profile: Profile; readonly endProfile: Profile };
export type QuartersControls = ShellControls & {
  readonly [K in keyof DeckControls as `deck_${K & string}`]: DeckControls[K];
};
const shellFields: GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    label,
    kind: "range",
    min,
    max,
    step,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(toggles).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    kind: "toggle",
    group,
    label,
  })),
  ...["profile", "endProfile"].map<GalleryField>((key) => ({
    key,
    kind: "select",
    group: "Aft",
    label: key === "profile" ? "Entry profile" : "Distant profile",
    options: profiles.map((value) => ({ label: value, value })),
  })),
];
/** Independent providers can reuse the same names. The editor prefix keeps
 * one authoritative assignment per deck channel without coupling the code. */
const delegated = deckFields.filter((f) => f.key !== "lod");
export const quartersFields: GalleryField[] = [
  ...shellFields.filter((f) => f.key !== "postHeight"),
  ...delegated.map((f) => ({
    ...f,
    key: "deck_" + f.key,
    group: "Deck · " + (f.group ?? "Controls"),
  })),
];
const base = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(toggles).map(([k, v]) => [k, v[0]])),
  profile: "chamfer",
  endProfile: "square",
  ...Object.fromEntries(
    delegated.map((f) => ["deck_" + f.key, deckDefaults[f.key as keyof DeckControls]]),
  ),
} as QuartersControls;
/** @param input - A sparse patch. @returns An admitted shell and deck; the
 * programmatic build defaults to an uncut room. The isolated strut's height
 * is a read-only consequence of its support and crown in room mode. */
export function resolveQuarters(input: Partial<QuartersControls> = {}): QuartersControls {
  const { postHeight, ...values } = { ...base, cutaway: false, ...input };
  return {
    ...checkedGalleryValues({ fields: quartersFields }, values),
    postHeight,
  } as QuartersControls;
}
/** @param c - Complete editor values. @returns The native deck input. */
export function deckInput(c: QuartersControls) {
  return Object.fromEntries(
    delegated.map((f) => [f.key, c[("deck_" + f.key) as keyof QuartersControls]]),
  ) as Partial<DeckControls>;
}
/** @param name - Display label. @param description - Comparison note.
 * @param patch - Independent controls, never a style branch. */
function example(
  name: string,
  description: string,
  patch: Partial<QuartersControls>,
): GalleryPreset {
  const values = { ...base, ...patch };
  return {
    name,
    description,
    values: Object.fromEntries(
      quartersFields.map((f) => [f.key, values[f.key as keyof QuartersControls]]),
    ),
  };
}
export const quartersPresets = [
  example(
    "General’s Quarters",
    "Observation deck, aft gallery, central instruments and seven forward panes.",
    {},
  ),
  example("Observation watch", "Intact shell, visible starfield and open airlock approach.", {
    cutaway: false,
    stars: true,
    approach: true,
  }),
  example("Long gallery", "Wider shell, slender struts and a curved adapter to a round passage.", {
    halfWidth: 20,
    bowRadius: 16,
    shoulder: 4.25,
    aft: -17.5,
    bays: 11,
    sideBays: 5,
    height: 12.4,
    upperHeight: 2.95,
    rake: 2.45,
    stile: 0.51,
    cowl: 2.55,
    profile: "square",
    endProfile: "round",
    approach: true,
    bend: -37,
    portalWidth: 4.9,
    outerWidth: 3.3,
    portalHeight: 4.2,
    corridorLength: 17.5,
    bulkColor: 0x384045,
    strutRadius: 0.18,
    socketRadius: 0.5,
    beacons: false,
    table: false,
    wingConsoles: false,
    seed: 735,
  }),
  example(
    "Reduced station",
    "Low near-vertical bow, five panes and amber grille light with no furniture.",
    {
      halfWidth: 14.5,
      aft: -13.25,
      bowRadius: 12.5,
      bays: 5,
      sideBays: 2,
      upperHeight: 2.3,
      height: 9.5,
      rake: 0.45,
      sill: 1.27,
      stile: 0.74,
      cowl: 1.65,
      slotColor: 0xf8ac62,
      lampColor: 0x97daff,
      chair: false,
      beacons: false,
      table: false,
      wingConsoles: false,
      profile: "arch",
      struts: false,
      roofLights: 1,
      conduits: 1,
      sideHatches: 0,
      seed: 1822,
    },
  ),
];
/** Room presets exclude the independent strut's standalone height. */
export const quartersDefaults = example("", "", {}).values as Omit<QuartersControls, "postHeight">;
export { base as componentDefaults, shellFields };
