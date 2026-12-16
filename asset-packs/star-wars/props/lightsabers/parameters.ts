import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

// Keep the visual vocabulary orthogonal: no character name or era enters
// construction. All lengths, including colour-independent shell dimensions,
// refer to this fictional art asset, not to fabrication or effects hardware.
const choices = {
  assembly: ["Assembly", "Form", "single", "double", "half-a", "half-b"],
  crown: [
    "Emitter silhouette",
    "Emitter",
    "slant",
    "hood",
    "thin-neck",
    "split",
    "flutes",
    "rings",
    "dish",
    "bulb",
  ],
  sleeve: [
    "Grip cut",
    "Handle",
    "rails",
    "grooves",
    "windows",
    "bubbles",
    "inlaid",
    "smooth",
    "scroll",
  ],
  end: ["Pommel", "Handle", "knurl", "cone", "sphere", "teeth", "claws", "button", "taper"],
  panel: ["Controls", "Switches", "clamp", "box", "buttons", "disc", "flush", "bare"],
  coupling: ["Joint face", "Junction", "copper", "ceramic", "midnight"],
  tip: ["Tip style", "Light", "rounded", "needle", "flat"],
} as const;
type Range = readonly [number, number, number, number, string, string];
const colour = (label: string, rgb: number, group = "Metals"): Range => [
  0,
  0xffffff,
  1,
  rgb,
  label,
  group,
];
const ranges = {
  length: [145, 380, 1, 280, "Hilt length (mm)", "Form"],
  diameter: [28, 52, 1, 37, "Body diameter (mm)", "Form"],
  balance: [80, 125, 1, 100, "Second hilt length (%)", "Junction"],
  offset: [0, 180, 1, 0, "Second hilt rotation (°)", "Junction"],
  gap: [0, 140, 1, 0, "Exploded spacing (mm)", "Junction"],
  keys: [3, 10, 1, 6, "Joint decorations", "Junction"],
  flare: [80, 150, 1, 110, "Emitter width (%)", "Emitter"],
  bevel: [10, 60, 1, 40, "Shroud slope (%)", "Emitter"],
  fins: [3, 12, 1, 8, "Flutes", "Emitter"],
  steps: [2, 8, 1, 4, "Emitter ridges", "Emitter"],
  neck: [32, 82, 1, 53, "Neck radius (%)", "Emitter"],
  gripAt: [4, 55, 1, 11, "Grip origin (%)", "Handle"],
  gripSpan: [10, 55, 1, 32, "Grip span (%)", "Handle"],
  ribs: [3, 16, 1, 7, "Grip divisions", "Handle"],
  relief: [4, 28, 1, 17, "Grip relief (%)", "Handle"],
  rotation: [0, 359, 1, 15, "Grip rotation (°)", "Handle"],
  cap: [75, 125, 1, 98, "Pommel diameter (%)", "Handle"],
  switchAt: [16, 76, 1, 50, "Control position (%)", "Switches"],
  clock: [-180, 180, 1, 10, "Control clocking (°)", "Switches"],
  buttons: [1, 4, 1, 2, "Button pairs", "Switches"],
  engraving: [0, 8, 1, 3, "Clamp accents", "Switches"],
  bladeLength: [20, 150, 1, 92, "A length (cm)", "Light"],
  secondLength: [20, 150, 1, 92, "B length (cm)", "Light"],
  bladeWidth: [8, 28, 1, 20, "Luminous diameter (mm)", "Light"],
  colour: colour("Blade A", 0x268aff, "Light"),
  secondColour: colour("Blade B", 0xf82737, "Light"),
  white: [0, 100, 1, 90, "White core (%)", "Light"],
  glow: [0, 100, 1, 74, "Bloom spread (%)", "Light"],
  speed: [5, 50, 1, 16, "Extension (ticks)", "Light"],
  body: colour("Main alloy", 0xbac1c7),
  trim: colour("Polished rings", 0xefefed),
  accent: colour("Inlay", 0xb18b51),
  grip: colour("Grip", 0x1e2127),
  dark: colour("Insulator", 0x101316),
  jewel: colour("Button", 0xa62520),
  polish: [0, 100, 1, 77, "Polish (%)", "Metals"],
  wear: [0, 100, 1, 9, "Surface wear (%)", "Metals"],
  lod: [0, 2, 1, 0, "Geometry detail", "Inspection"],
} as const satisfies Readonly<Record<string, Range>>;
const flags = {
  light: ["Include luminous blades", "Light", true],
  link: ["Match blade colour and length", "Light", true],
  blackTop: ["Dark shroud", "Emitter", false],
  goldNeck: ["Copper neck", "Emitter", false],
  goldBands: ["Accent ridges", "Emitter", false],
  secondary: ["Auxiliary stud", "Switches", true],
  studs: ["Pommel studs", "Handle", false],
} as const;

export type LightsaberRecipe = {
  readonly [K in keyof typeof choices]: Exclude<
    (typeof choices)[K][number],
    (typeof choices)[K][0 | 1]
  >;
} & { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
};

export const fields: GalleryField[] = [
  ...Object.entries(choices).map<GalleryField>(([key, [label, group, ...selection]]) => ({
    key,
    kind: "select",
    group,
    label,
    options: selection.map((value) => ({
      value,
      label: value.charAt(0).toUpperCase() + value.slice(1).replace("-", " "),
    })),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [label, group]]) => ({
    key,
    kind: "toggle",
    group,
    label,
  })),
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    group,
    label,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
].map<GalleryField>((field) => {
  if (field.key === "balance" || field.key === "offset")
    return { ...field, visibleWhen: [{ assembly: ["double", "half-b"] }] };
  if (field.group === "Junction") {
    return {
      ...field,
      visibleWhen: [
        { assembly: field.key !== "gap" ? ["double", "half-a", "half-b"] : ["double"] },
      ],
    };
  }
  if (field.key === "secondColour" || field.key === "secondLength")
    return { ...field, visibleWhen: [{ assembly: ["double", "half-b"], link: [false] }] };
  if (field.key === "link") return { ...field, visibleWhen: [{ assembly: ["double", "half-b"] }] };
  if (field.key === "end" || field.key === "cap" || field.key === "studs")
    return { ...field, visibleWhen: [{ assembly: ["single"] }] };
  return field;
});
const defaults = Object.fromEntries<string | number | boolean>([
  ...Object.entries(choices).map(([k, a]) => [k, a[2]] as const),
  ...Object.entries(flags).map(([k, a]) => [k, a[2]] as const),
  ...Object.entries(ranges).map(([k, a]) => [k, a[3]] as const),
]);
/** @param patch - Editable art controls. Unknown keys and invalid steps reject.
 * @returns A complete typed selection in Gallery order; no preset dependency. */
export function decode(patch: Partial<LightsaberRecipe> = {}): LightsaberRecipe {
  return checkedGalleryValues({ fields }, { ...defaults, ...patch }) as LightsaberRecipe;
}
export const lightsaberDefaults = decode();
