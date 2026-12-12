import type { GalleryField, GalleryPreset, GalleryValues } from "@scenurgy/asset-sdk";
import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import { profiles, type Profile } from "@scenurgy/levels-pack";

/**
 * One set of *physical* knobs for independent modules and their assembled hall.
 * Rows are [min, max, step, reference, label, group]. Distances describe finished
 * faces in metres, not arbitrary mesh scales. These are artistic estimates from
 * the supplied views, using the 76 m ship and 11 m craft as rulers.
 */
const channels = {
  span: [42, 70, 0.5, 48, "Clear span (m)", "Structure"],
  pitch: [11, 16, 0.25, 13, "Bay pitch (m)", "Structure"],
  bays: [3, 10, 1, 8, "Longitudinal bays", "Structure"],
  spring: [14, 26, 0.25, 19, "Spring line (m)", "Structure"],
  rise: [1, 12, 0.25, 5.5, "Crown above spring (m)", "Vault"],
  archPower: [1.1, 3.5, 0.05, 1.85, "Crown exponent", "Vault"],
  ribWidth: [0.4, 1.8, 0.05, 1.1, "Rib thickness (m)", "Vault"],
  ribDrop: [0.35, 2, 0.05, 1.15, "Rib depth (m)", "Vault"],
  pier: [1.5, 2.8, 0.05, 2.25, "Pier face (m)", "Vault"],
  flutes: [1, 5, 1, 2, "Metal shafts per pier", "Vault"],
  gateLeaves: [2, 12, 2, 6, "Static gate leaves", "Structure"],
  lights: [0, 5, 1, 2, "Lamps per pier", "Vault"],
  lampLength: [0.65, 2.3, 0.05, 1.6, "Lamp length (m)", "Vault"],
  recess: [6.5, 10, 0.25, 8, "Pocket depth (m)", "Berth"],
  curvature: [0.8, 3.2, 0.05, 2.05, "Recess bow (m)", "Berth"],
  tiers: [1, 4, 1, 3, "Receiver tiers", "Berth"],
  panels: [0, 4, 1, 3, "Panel pairs per tier", "Berth"],
  receiver: [0.12, 0.33, 0.01, 0.23, "Docking cup radius (m)", "Berth"],
  railWidth: [0.9, 3.5, 0.1, 2.2, "Track width (m)", "Deck"],
  panelRows: [2, 7, 1, 4, "Panel rows per bay", "Deck"],
  lanes: [1, 5, 1, 3, "Plate lanes on each side", "Deck"],
  inset: [0.025, 0.18, 0.005, 0.08, "Plate joint (m)", "Deck"],
  pinSpacing: [1, 4, 0.25, 2, "Marker spacing (m)", "Deck"],
  stairHeight: [1.2, 4.5, 0.05, 3, "Sill height (m)", "Stairs"],
  stairWidth: [0.8, 2.8, 0.05, 1.65, "Stair width (m)", "Stairs"],
  stairRun: [1.8, 6, 0.05, 3, "Stair run (m)", "Stairs"],
  steps: [6, 24, 1, 13, "Treads", "Stairs"],
  landing: [0.35, 2, 0.05, 1.25, "Top landing (m)", "Stairs"],
  portalWidth: [2.6, 6, 0.1, 4.2, "Door width (m)", "Levels"],
  portalHeight: [2.8, 5.5, 0.1, 3.8, "Door height (m)", "Levels"],
  portalX: [-12, 12, 0.25, 9, "Door centre X (m)", "Levels"],
  corridorLength: [8, 32, 0.25, 12, "Approach length (m)", "Levels"],
  bend: [-45, 45, 1, 0, "Approach bend (°)", "Levels"],
  endWidth: [2.4, 6.5, 0.1, 3.8, "Outer width (m)", "Levels"],
  endHeight: [2.6, 6.5, 0.1, 3.4, "Outer height (m)", "Levels"],
  pairs: [0, 4, 1, 3, "Opposed N-1 pairs", "Parking"],
  westRack: [0, 1, 0.01, 0.5, "West row · lower → upper pocket", "Parking"],
  eastRack: [0, 1, 0.01, 0.5, "East row · lower → upper pocket", "Parking"],
  stone: [0, 0xffffff, 1, 0xc49767, "Ashlar", "Finish"],
  alloy: [0, 0xffffff, 1, 0x65675d, "Pier alloy", "Finish"],
  floor: [0, 0xffffff, 1, 0x35363a, "Deck panels", "Finish"],
  brass: [0, 0xffffff, 1, 0xba8530, "Trim and stair frame", "Finish"],
  light: [0, 0xffffff, 1, 0xffedbc, "Lamp colour", "Finish"],
  glow: [0, 3, 0.05, 1.2, "Lamp emission", "Finish"],
  wear: [0, 1, 0.01, 0.32, "Surface age", "Finish"],
  lod: [0, 2, 1, 0, "LOD · near → far", "Inspection"],
} as const;
const toggles = {
  cutaway: [false, "Look through roof and near arcade", "Inspection"],
  approach: [true, "Join a Levels passage", "Levels"],
  flightGate: [false, "Close aircraft opening", "Structure"],
  tracks: [true, "Axial recessed track", "Deck"],
  handrails: [false, "Handrails", "Stairs"],
  royal: [true, "Naboo Royal Starship", "Parking"],
  boarding: [true, "Deploy boarding stair", "Parking"],
  bronze: [true, "Bronze hangar finish for N-1", "Parking"],
} as const;
export type Detail = 0 | 1 | 2;
export type HangarControls = { readonly [K in keyof typeof channels]: number } & {
  readonly [K in keyof typeof toggles]: boolean;
} & { readonly endProfile: Profile };
export type ModuleKind = "hall" | "vault" | "alcove" | "deck" | "stair";
/** Each tool exposes only its local dimensions. A change to arch thrust
 * must not affect an isolated staircase, or create a useless staircase knob. */
const keys: Record<Exclude<ModuleKind, "hall">, readonly (keyof HangarControls)[]> = {
  vault: [
    "span",
    "pitch",
    "spring",
    "rise",
    "archPower",
    "ribWidth",
    "ribDrop",
    "pier",
    "flutes",
    "lights",
    "lampLength",
    "stone",
    "alloy",
    "light",
    "glow",
  ],
  alcove: [
    "pitch",
    "pier",
    "spring",
    "recess",
    "curvature",
    "tiers",
    "panels",
    "receiver",
    "stone",
    "brass",
    "alloy",
    "light",
    "glow",
    "floor",
  ],
  deck: [
    "span",
    "pitch",
    "tracks",
    "railWidth",
    "panelRows",
    "lanes",
    "inset",
    "pinSpacing",
    "floor",
    "alloy",
    "brass",
    "light",
    "glow",
  ],
  stair: [
    "stairHeight",
    "stairWidth",
    "stairRun",
    "steps",
    "landing",
    "handrails",
    "brass",
    "alloy",
  ],
};
const defaults = {
  ...Object.fromEntries(Object.entries(channels).map(([key, v]) => [key, v[3]])),
  ...Object.fromEntries(Object.entries(toggles).map(([key, v]) => [key, v[0]])),
  endProfile: "chamfer",
};
const allFields: GalleryField[] = [
  ...Object.entries(channels).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    label,
    group,
    min,
    max,
    step,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(toggles).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
  {
    key: "endProfile",
    group: "Levels",
    label: "Outer passage shape",
    kind: "select",
    options: profiles.map((value) => ({ value, label: value })),
  },
];
/** @param kind - Chosen independent editor. @returns Stable serial field order. */
export function fieldsFor(kind: ModuleKind) {
  return kind === "hall"
    ? allFields
    : allFields.filter(
        (f) => f.key === "wear" || f.key === "lod" || keys[kind].some((k) => k === f.key),
      );
}
/** @param changes - Sparse bounded inputs. @returns No coercion or silent clamping. */
export function admit(changes: Partial<HangarControls> = {}): HangarControls {
  return checkedGalleryValues({ fields: allFields }, { ...defaults, ...changes }) as HangarControls;
}
type Example = readonly [string, string, Partial<HangarControls>];
/** @param kind - Installed tool. @param rows - Descriptive *deltas*, never a
 * style switch. @returns Complete snapshots individually editable by Models. */
export function examples(kind: ModuleKind, rows: readonly Example[]): GalleryPreset[] {
  const fields = fieldsFor(kind);
  return rows.map(([name, description, changes]) => {
    const c: GalleryValues = admit(changes);
    const values = checkedGalleryValues(
      { fields },
      Object.fromEntries(fields.map((f) => [f.key, c[f.key]])),
    );
    return { name, description, values };
  });
}
