import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

/** [minimum, maximum, UI increment, initial value, inspector label, inspector group].
 * Metres for dimensions, packed sRGB for pigments, unitless otherwise.
 * Each room extends this table instead of interpreting a style selector. */
export type Domain = readonly [number, number, number, number, string, string];
export type Ranges = Readonly<Record<string, Domain>>;
export type Numeric<T extends Ranges> = { readonly [K in keyof T]: number };
export type HallDetail = 0 | 1 | 2;

/** Shared finish and opening controls are intentionally independent from dimensions. */
export const shared = {
  portalWidth: [1.6, 3.2, 0.05, 2.4, "Clear width (m)", "Passages"],
  portalHeight: [2.2, 3.2, 0.05, 2.8, "Clear height (m)", "Passages"],
  wall: [0, 0xffffff, 1, 0x817467, "Field stone", "Finishes"],
  stone: [0, 0xffffff, 1, 0x786150, "Column stone", "Finishes"],
  trim: [0, 0xffffff, 1, 0xd7c6ab, "Carved trim", "Finishes"],
  floor: [0, 0xffffff, 1, 0xb29b83, "Pavement", "Finishes"],
  inlay: [0, 0xffffff, 1, 0x524345, "Inlaid bands", "Finishes"],
  gold: [0, 0xffffff, 1, 0xc69655, "Metal leaf", "Finishes"],
  fabric: [0, 0xffffff, 1, 0x233664, "Textiles", "Finishes"],
  glass: [0, 0xffffff, 1, 0x223c55, "Glass tint", "Finishes"],
  opacity: [0.14, 0.94, 0.01, 0.47, "Pane opacity", "Finishes"],
  softLight: [0, 0xffffff, 1, 0xffd891, "Lantern colour", "Lighting"],
  coolLight: [0, 0xffffff, 1, 0x73dcfa, "Cold source", "Lighting"],
  emission: [0, 3, 0.05, 1.1, "Lamp strength", "Lighting"],
  polish: [0, 1, 0.01, 0.45, "Stone polish", "Finishes"],
  grain: [0, 1, 0.01, 0.28, "Mineral grain", "Finishes"],
  seed: [0, 65535, 1, 875, "Surface seed", "Finishes"],
  lod: [0, 2, 1, 0, "LOD · near / mid / far", "Inspection"],
} as const satisfies Ranges;

/** No toggle implicitly changes the other end or removes a physical upper floor. */
const flags = {
  cutaway: [true, "Peel roof and near walls", "Inspection"],
  nightSky: [true, "Stars behind glazing", "Inspection"],
  rearExit: [true, "Opposite passage", "Passages"],
} as const;
export type HallControls = Numeric<typeof shared> & {
  readonly [K in keyof typeof flags]: boolean;
} & {
  /** Finished X extent and Z extent in metres. */ readonly width: number;
  readonly depth: number;
  /** Wall or vault spring height above the lower datum. */ readonly height: number;
};

/** Single admission path for the script API, Models cards and presets.
 * Host validation checks unknown keys and scales; script calls additionally reject
 * fractional counts instead of silently rounding a requested number of bays. */
export function controls<T extends Ranges & Record<"width" | "depth" | "height", Domain>>(
  ranges: T,
  tints: Partial<Numeric<typeof shared>> = {},
) {
  type Config = HallControls & Numeric<T>;
  const table = { ...shared, ...ranges };
  const fields: GalleryField[] = [
    ...Object.entries(table).map(
      ([key, [min, max, step, , label, group]]): GalleryField => ({
        key,
        kind: "range",
        min,
        max,
        step,
        label,
        group,
        ...(max === 0xffffff ? { display: "color" } : {}),
      }),
    ),
    ...Object.entries(flags).map(
      ([key, [, label, group]]): GalleryField => ({ key, kind: "toggle", label, group }),
    ),
  ];
  const defaults = {
    ...Object.fromEntries(Object.entries(table).map(([k, v]) => [k, v[3]])),
    ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
    ...tints,
  } as Config;
  function resolve(edits: Partial<Config> = {}) {
    const requested = { ...defaults, ...edits };
    for (const [k, [lo, hi, step]] of Object.entries(table)) {
      const v: unknown = requested[k];
      if (
        typeof v !== "number" ||
        !Number.isFinite(v) ||
        v < lo ||
        v > hi ||
        (step === 1 && !Number.isInteger(v))
      )
        throw RangeError("Invalid Jedi Temple control: " + k);
    }
    return checkedGalleryValues({ fields }, requested) as Config;
  }
  return { fields, defaults, resolve };
}
