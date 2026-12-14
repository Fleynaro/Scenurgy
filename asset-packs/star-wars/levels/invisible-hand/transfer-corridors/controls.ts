import { checkedGalleryValues, type GalleryField, type GalleryPreset } from "@scenurgy/asset-sdk";
import { profiles, type Profile } from "@scenurgy/levels-pack";

/** [low, high, editor step, initial value, label, group]. A step is a UI
 * increment; an independently planned Levels aperture is never quantized.
 * Dimensions are finished metres. The design is a reconstruction from the
 * supplied views, not a claim about the ship's measured dimensions. */
const domains = {
  length: [1, 32, 0.1, 10.8, "Arc length (m)", "Path"],
  turn: [-150, 150, 0.1, 0, "Turn (°)", "Path"],
  rise: [-8, 8, 0.05, 0, "Vertical change (m)", "Path"],
  width: [2, 9, 0.05, 4.2, "Mouth width (m)", "Section"],
  height: [2.3, 7, 0.05, 3.8, "Mouth height (m)", "Section"],
  endWidth: [2, 9, 0.05, 4.2, "Exit width (m)", "Section"],
  endHeight: [2.3, 7, 0.05, 3.8, "Exit height (m)", "Section"],
  pitch: [1.8, 5, 0.05, 3.6, "Target panel pitch (m)", "Bay"],
  ribSize: [0.045, 0.2, 0.005, 0.11, "Rib / bay length", "Hoop"],
  projection: [0.04, 0.3, 0.005, 0.18, "Jamb projection (m)", "Hoop"],
  arch: [0, 1, 0.01, 0.18, "Rounded haunch depth", "Hoop"],
  amber: [0, 1, 0.01, 0.22, "Pier lens diameter", "Hoop"],
  downlights: [0, 4, 1, 2, "Warm lamps per span", "Hoop"],
  canisters: [0, 6, 1, 1, "Vertical cylinders", "Racks"],
  recess: [0.22, 0.94, 0.01, 0.36, "Utility span / bay", "Racks"],
  plateTilt: [0, 0.24, 0.005, 0.15, "Lower skirting rake (m)", "Racks"],
  vents: [2, 20, 1, 8, "Vent blades", "Racks"],
  markers: [0, 6, 1, 4, "Low guide lights", "Racks"],
  ports: [0, 3, 1, 1, "Access covers per flank", "Racks"],
  grids: [1, 4, 1, 2, "Light banks across", "Lighting"],
  rows: [1, 3, 1, 2, "Light banks high", "Lighting"],
  slats: [1, 10, 1, 4, "Broad strips per bank", "Lighting"],
  fill: [0.35, 0.96, 0.01, 0.65, "Strip coverage", "Lighting"],
  bezel: [0.005, 0.18, 0.005, 0.095, "Bank border fraction", "Lighting"],
  bars: [0, 3, 1, 2, "Vertical dividers", "Lighting"],
  pipes: [0, 4, 1, 0, "Bent conduits per bay", "Ceiling"],
  pipeRadius: [0.015, 0.085, 0.005, 0.06, "Conduit radius (m)", "Ceiling"],
  grilleWidth: [0, 0.8, 0.01, 0.22, "Central air return width", "Ceiling"],
  inlays: [0, 1, 0.01, 0.8, "Roundel diameter", "Deck"],
  stroke: [0.04, 0.42, 0.01, 0.17, "Roundel band", "Deck"],
  dashes: [0, 36, 1, 23, "Safety dashes per row", "Deck"],
  rowsAcross: [0, 5, 1, 3, "Safety rows", "Deck"],
  tiles: [2, 9, 1, 4, "Interior plate count", "Deck"],
  joint: [0.002, 0.018, 0.001, 0.006, "Panel gap (m)", "Deck"],
  branchWidth: [2, 9, 0.05, 4.2, "Side route width (m)", "Branch"],
  branchHeight: [2.3, 7, 0.05, 3.8, "Side height (m)", "Branch"],
  landing: [0.6, 4, 0.1, 1.2, "Junction allowance (m)", "Branch"],
  wall: [0, 0xffffff, 1, 0x536879, "Slate panels", "Finish"],
  frame: [0, 0xffffff, 1, 0x263b51, "Rib paint", "Finish"],
  deck: [0, 0xffffff, 1, 0x485c70, "Deck steel", "Finish"],
  tile: [0, 0xffffff, 1, 0x9babb9, "Pale plates", "Finish"],
  stamp: [0, 0xffffff, 1, 0xd6cf92, "Safety paint", "Finish"],
  alloy: [0, 0xffffff, 1, 0x85929b, "Bare metal", "Finish"],
  brass: [0, 0xffffff, 1, 0x97713e, "Canister enamel", "Finish"],
  light: [0, 0xffffff, 1, 0xffe4b5, "Shoulder light", "Finish"],
  lens: [0, 0xffffff, 1, 0xffab45, "Amber light", "Finish"],
  glow: [0, 3, 0.05, 1.15, "Emitter gain", "Finish"],
  roughness: [0.15, 0.95, 0.01, 0.57, "Plate roughness", "Finish"],
  wear: [0, 1, 0.01, 0.34, "Wear", "Finish"],
  lod: [0, 2, 1, 0, "Detail level", "View"],
} as const;
const flags = {
  stairs: [false, "Treads instead of ramp", "Path"],
  reflect: [false, "Mirror panel order", "Racks"],
  cutaway: [false, "Hide crown and starboard lining", "View"],
  left: [false, "Open port branch", "Branch"],
  right: [true, "Open starboard branch", "Branch"],
} as const;
const shapes = { profile: "Entrance", endProfile: "Exit", branchProfile: "Side mouth" } as const;
export type Detail = 0 | 1 | 2;
export type TransferControls = { readonly [K in keyof typeof domains]: number } & {
  readonly [K in keyof typeof flags]: boolean;
} & { readonly [K in keyof typeof shapes]: Profile };
export type TransferPart = "corridor" | "junction" | "panel" | "rib" | "grille" | "deck";
const fields: GalleryField[] = [
  ...Object.entries(domains).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    kind: "toggle",
    group,
    label,
  })),
  ...Object.entries(shapes).map<GalleryField>(([key, name]) => ({
    key,
    kind: "select",
    label: name + " profile",
    group: key === "branchProfile" ? "Branch" : "Section",
    options: profiles.map((value) => ({ label: value, value })),
  })),
];
/** Editors and direct calls share exactly one source of defaults. */
const defaults = {
  ...Object.fromEntries(Object.entries(domains).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
  ...Object.fromEntries(Object.keys(shapes).map((k) => [k, "chamfer"])),
} as TransferControls;
/** @param input - Sparse exact edits. @returns Admitted metre-space recipe.
 * End fields omitted in code inherit the start. Gallery presets are fully
 * expanded, so editing one end of an existing adapter keeps the other fixed. */
export function transferControls(input: Partial<TransferControls> = {}): TransferControls {
  const a = { ...defaults, ...input },
    c = {
      ...a,
      endWidth: input.endWidth ?? a.width,
      endHeight: input.endHeight ?? a.height,
      endProfile: input.endProfile ?? a.profile,
    };
  for (const [k, v] of Object.entries(c)) {
    if (Object.hasOwn(domains, k)) {
      const [lo, hi, step] = domains[k as keyof typeof domains];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < lo ||
        v > hi ||
        (step === 1 && !Number.isInteger(v))
      )
        throw RangeError("Invalid transfer control " + k);
    } else if (
      Object.hasOwn(flags, k)
        ? typeof v !== "boolean"
        : !Object.hasOwn(shapes, k) || !profiles.some((s) => s === v)
    )
      throw RangeError("Unknown transfer field or value " + k);
  }
  return c;
}
/** Avoid unrelated controls on the independent tools. */
const groups = { rib: ["Hoop"], panel: ["Racks"], grille: ["Lighting"], deck: ["Deck"] } as const;
const paint = {
  rib: ["frame", "wall", "lens", "light", "glow"],
  panel: ["frame", "wall", "alloy", "brass", "lens", "glow"],
  grille: ["frame", "light", "glow"],
  deck: ["deck", "tile", "stamp"],
} as const;
/** @param kind - Public builder. @returns Only editable channels having
 * an effect on this module (a loose part always uses a single straight bay). */
export function fieldsFor(kind: TransferPart) {
  return fields.filter((f) => {
    if (kind === "corridor") return f.group !== "Branch";
    if (kind === "junction") return f.group !== "Path" || f.key === "length";
    if (
      f.key === "lod" ||
      f.key === "wear" ||
      f.key === "roughness" ||
      f.key === "pitch" ||
      f.key === "width" ||
      f.key === "profile"
    )
      return true;
    if (f.key === "height" || f.key === "ribSize") return kind !== "deck";
    return groups[kind].some((g) => g === f.group) || paint[kind].some((k) => k === f.key);
  });
}
type Edit = readonly [string, string, Partial<TransferControls>];
/** @param kind - Tool. @param settings - Descriptive snapshots, not style
 * flags. @returns Reproducible, complete sets of individual UI values. */
export function examples(kind: TransferPart, settings: readonly Edit[]): GalleryPreset[] {
  const fields = fieldsFor(kind);
  return settings.map(([name, description, edits]) => {
    const c = transferControls(edits);
    return {
      name,
      description,
      values: checkedGalleryValues(
        { fields },
        Object.fromEntries(fields.map((f) => [f.key, c[f.key as keyof TransferControls]])),
      ),
    };
  });
}
/** The ship-wide service run differs from the lift threshold in many
 * independent operations; neither emitter knows the name of the preset. */
export const serviceRun: Partial<TransferControls> = {
  width: 6.6,
  height: 4.3,
  arch: 0.93,
  amber: 0.91,
  downlights: 0,
  pitch: 3.2,
  canisters: 4,
  recess: 0.87,
  plateTilt: 0.22,
  vents: 14,
  ports: 0,
  rows: 1,
  grids: 2,
  slats: 6,
  fill: 0.83,
  bezel: 0.02,
  bars: 0,
  markers: 2,
  light: 0xc4d9ff,
  glow: 1.65,
  brass: 0x808ea3,
  pipes: 2,
  grilleWidth: 0.48,
  dashes: 0,
  inlays: 0,
  tiles: 2,
  wall: 0x48596f,
  frame: 0x203144,
  deck: 0x435266,
  tile: 0x969da9,
};
