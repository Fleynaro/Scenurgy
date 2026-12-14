import { paintDefaults, paintFields } from "./head/paint-options";
import type { GalleryField } from "@scenurgy/asset-sdk";
import { ContractFault, parseSymbol } from "@scenurgy/contracts";
import { bodyDefaults, bodyFields } from "./body/parameters";
import { headDefaults, headFields } from "./head/parameters";

/** @param local - Human vocabulary term. @returns Its catalog identity. */
export const key = (local: string) => parseSymbol("characters:" + local, "/characters");
export const operation = key("human");
export const outputType = key("Human");

/** The same neutral shape supplies omitted fields to both worker and gallery.
 * No body control implies a wardrobe, hairstyle, pigmentation or expression. */
export const defaults = {
  height: 1.76,
  femininity: 0.24,
  fat: 0.25,
  muscle: 0.36,
  headSize: 0.5,
  skinColor: 0xc48b6d,
  // The broad colour field survives simplification. Fine grain is a
  // separate near material parameter and does not alter the face chart.
  skinDetail: 0.38,
  complexion: 0.52,
  asymmetry: 0.36,
  browArch: 0.47,
  lidFold: 0.53,
  ...bodyDefaults,
  ...headDefaults,
  ...paintDefaults,
};
/** All dimensions and colours resolved, even when a layer is hidden. */
export type Human = Readonly<typeof defaults>;

/** The original wire shape already means a 21 mm brow half-span.
 * Omit only this neutral extension to preserve signed appearance bytes.
 * Both public editors and all drawing code still use complete values. */
export type PortraitPins<T extends Human> = Omit<T, "browSpan"> & { readonly browSpan?: number };

/** @param p - Validated human or species controls.
 * @returns Canonical appearance pins; no other key may be dropped. */
export function portraitPins<T extends Human>(p: T): PortraitPins<T> {
  const { browSpan, ...original } = p;
  return browSpan === 0.5 ? original : { ...original, browSpan };
}

/** @param p - Stored pins, before validation of individual keys.
 * @param schema - Complete controls for the chosen provider.
 * @returns Whether every original key is present. A new optional key
 * cannot stand in for a missing original one, even at equal key count. */
export function completePortrait(p: object, schema: Human): boolean {
  return Object.keys(schema).every((key) => key === "browSpan" || Object.hasOwn(p, key));
}

/** @param p - Resolved stature and head slider.
 * @returns Crown-to-chin distance in metres. The adult figure spans roughly
 * 6.9–8.1 heads. Hair volume and footwear never feed back into the rig. */
export function headHeight(p: Pick<Human, "height" | "headSize">): number {
  return p.height * (0.123 + 0.022 * p.headSize);
}

const group = "Build";
/** @param name - Recipe key. @param label - Slider caption. @param help - Effect.
 * @returns Normalized slider metadata. */
function slider(name: keyof Human, label: string, help: string): GalleryField {
  return { group, key: name, label, help, kind: "range", min: 0, max: 1, step: 0.01 };
}

/** Domain shared by sparse provider assignments and the complete editor. */
export const fields: readonly GalleryField[] = [
  {
    group,
    key: "height",
    label: "Height",
    kind: "range",
    unit: "m",
    min: 1.45,
    max: 2.1,
    step: 0.01,
  },
  slider("fat", "Body fat", "Soft tissue volume independent of muscle."),
  slider("muscle", "Muscle", "Muscular development independent of body fat."),
  slider(
    "femininity",
    "Body shape",
    "Blend from masculine to feminine anatomy. Clothing is independent.",
  ),
  slider("headSize", "Head size", "Crown to chin, relative to total height."),
  {
    group,
    key: "skinColor",
    label: "Skin colour",
    kind: "range",
    min: 0,
    max: 0xffffff,
    step: 1,
    display: "color",
  },
  {
    ...slider("skinDetail", "Skin detail", "Strength of close-range skin grain."),
    group: "Complexion",
  },
  { ...slider("complexion", "Skin flush", "Warm cheek and nose variation."), group: "Complexion" },
  {
    ...slider(
      "asymmetry",
      "Facial asymmetry",
      "Small left/right deviations of the nose, cheeks and lips.",
    ),
    group: "Head shape",
  },
  {
    ...slider("browArch", "Brow arch", "Lift the outer third of the brow."),
    group: "Eyes & brows",
  },
  {
    ...slider("lidFold", "Lid fold", "Definition of the upper lid crease."),
    group: "Eyes & brows",
  },
  ...bodyFields,
  ...headFields,
  ...paintFields,
];

const schema = new Map(fields.map((field) => [field.key, field]));
/** @param input - Sparse first request or a fully populated saved assignment.
 * @returns Fresh validated controls. Unknown keys are faults, including live
 * expressions accidentally submitted as permanent shape parameters. Floats
 * are continuous in the provider even between the editor's hundredths. */
export function parameters(input: unknown): Human {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new ContractFault(
      "InvalidAsset",
      "/characters/parameters",
      "Expected a human parameter record",
    );
  const result = { ...defaults };
  for (const name of Object.keys(input)) {
    const field = schema.get(name);
    const value: unknown = Reflect.get(input, name);
    if (
      !field ||
      !(field.kind === "range"
        ? typeof value === "number" &&
          Number.isFinite(value) &&
          value >= field.min &&
          value <= field.max &&
          (field.step !== 1 || Number.isInteger(value))
        : field.kind === "select"
          ? field.options.some(({ value: option }) => value === option)
          : typeof value === "boolean")
    )
      throw new ContractFault(
        "InvalidAsset",
        "/characters/parameters/" + name,
        "Unknown human control or value outside its domain",
      );
    Reflect.set(result, name, value);
  }
  return result;
}
