import type { GalleryField } from "@scenurgy/asset-sdk";
import { profiles, type Profile } from "@scenurgy/levels-pack";

/** Lower limit, upper limit, UI increment, default, label, editor group.
 * Independent metre controls: the reference is an editable recipe, not a
 * mode. The 32 m native transfer limit also caps the most expensive span. */
const ranges = {
  bays: [1, 6, 1, 4, "Bays per wall", "Stations"],
  pitch: [3.1, 4.2, 0.05, 3.1, "Centre spacing (m)", "Stations"],
  margin: [0.6, 2, 0.05, 1, "End landing (m)", "Stations"],
  width: [8, 11, 0.1, 8.4, "Inside width (m)", "Shell"],
  height: [3.95, 5.4, 0.05, 4.2, "Crown height (m)", "Shell"],
  aisle: [2.3, 4.2, 0.05, 3.5, "Clear walkway (m)", "Deck"],
  lift: [0, 0.16, 0.01, 0.1, "Bay rise (m)", "Deck"],
  tread: [0.215, 0.3, 0.005, 0.245, "Step run (m)", "Deck"],
  planks: [2, 9, 1, 4, "Planks per bay", "Deck"],
  marks: [0, 4, 1, 2, "Caution ticks per side", "Deck"],
  grating: [0, 30, 1, 21, "Grate strips per flank", "Deck"],
  diameter: [1.2, 1.6, 0.01, 1.55, "Clear pod diameter (m)", "Stations"],
  vents: [0, 8, 1, 6, "Vent blades", "Stations"],
  arms: [1, 3, 1, 2, "Overhead struts", "Stations"],
  arch: [0.55, 1.5, 0.01, 1.18, "Roof shoulder depth (m)", "Shell"],
  rib: [0.12, 0.29, 0.01, 0.22, "Transom thickness (m)", "Shell"],
  mouthWidth: [2, 4.2, 0.05, 3.5, "Seam width (m)", "Passage"],
  mouthHeight: [2.3, 3.7, 0.05, 3.3, "Seam height (m)", "Passage"],
  wall: [0, 0xffffff, 1, 0x718299, "Lining", "Finish"],
  frame: [0, 0xffffff, 1, 0x3e5167, "Supports", "Finish"],
  steel: [0, 0xffffff, 1, 0xa3b1bb, "Bright metal", "Finish"],
  floor: [0, 0xffffff, 1, 0x617b8b, "Plank tint", "Finish"],
  guide: [0, 0xffffff, 1, 0xe7d33e, "Deck paint", "Finish"],
  lamp: [0, 0xffffff, 1, 0xc5e3fd, "Overhead light", "Finish"],
  indicator: [0, 0xffffff, 1, 0xffb44f, "Pilot lights", "Finish"],
  signal: [0, 0xffffff, 1, 0xadff27, "Ready signal", "Lighting"],
  lampPeriod: [1, 4, 1, 2, "Bays per light group", "Lighting"],
  panelSpan: [0.25, 0.68, 0.01, 0.49, "Diffuser / half crown", "Lighting"],
  panelReach: [0.45, 0.85, 0.01, 0.77, "Diffuser / bay length", "Lighting"],
  wash: [0, 1, 0.01, 0.93, "Baked lamp falloff", "Lighting"],
  gain: [0, 3, 0.01, 1.32, "Light gain", "Finish"],
  roughness: [0.2, 0.94, 0.01, 0.57, "Coating roughness", "Finish"],
  wear: [0, 1, 0.01, 0.36, "Surface wear", "Finish"],
  lod: [0, 2, 1, 0, "Detail level", "View"],
} as const;
const flags = {
  sealed: [true, "Close far pressure gate", "Passage"],
  cutaway: [false, "Survey without roof and starboard lining", "View"],
} as const;
export type EscapeDetail = 0 | 1 | 2;
export type EscapeControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
} & { readonly profile: Profile };
export type EscapeEdits = Partial<EscapeControls>;
export const escapeGalleryDefaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, r]) => [k, r[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, r]) => [k, r[0]])),
  profile: "chamfer",
} as EscapeControls;
export const escapeGalleryFields: readonly GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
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
    label,
    group,
  })),
  {
    key: "profile",
    label: "Profile",
    group: "Passage",
    kind: "select",
    options: profiles.map((value) => ({ label: value, value })),
  },
];
/** @param input - Sparse public recipe. @returns Validated values without
 * rounding a supplied neighbouring room's independently measured opening. */
export function escapeControls(input: EscapeEdits = {}): EscapeControls {
  const c = { ...escapeGalleryDefaults, ...input };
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
        throw RangeError("Invalid gallery dimension " + k);
    } else if (
      Object.hasOwn(flags, k)
        ? typeof v !== "boolean"
        : k !== "profile" || !profiles.some((x) => x === v)
    )
      throw RangeError("Unknown escape gallery control or value: " + k);
  }
  return c;
}

/** Hard caps for a six-station-per-side assembly before optional pods. */
export const escapeGalleryBudget = {
  maxTriangles: 60000,
  maxDraws: 11,
  maxBytes: 10 * 1024 * 1024,
  maxRecords: 12000,
};
