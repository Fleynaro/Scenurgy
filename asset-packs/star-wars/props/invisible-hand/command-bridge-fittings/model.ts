import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls, PropModel } from "../../shared/contract";
import { symbol, substances, type Finish, type BridgeFittingKind } from "./identity";
import { BridgeStock } from "./layout";
type Dial =
  | readonly [initial: number, minimum: number, maximum: number, step: number, label: string]
  | readonly [initial: boolean, label: string];
type Rules = Readonly<Record<string, Dial>>;
type Read<R extends Rules> = {
  readonly [K in keyof R]: R[K] extends readonly [boolean, string] ? boolean : number;
};
type Example = readonly [name: string, description: string, edits: Controls];
/** @property fields - Construction and palette controls, excluding render LOD.
 * @property examples - Three named sparse patches, never switches in a builder. */
export interface FittingModel extends PropModel {
  readonly kind: BridgeFittingKind;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly examples: readonly Example[];
}
/** Reference swatches in sRGB8. Keep the green silicon glow independent of
 * both the phosphor field and warm service lights. The dark edge seal is
 * enamel; it does not change the physical substrate of the upholstery. */
const palette = {
  frame: 0x414d56,
  edge: 0x929b9c,
  skin: 0x69757b,
  gap: 0x151a22,
  pad: 0x23282d,
  signal: 0xafff47,
  face: 0x67721a,
  amber: 0xfac880,
} satisfies Record<Finish, number>;

/** @param kind - Dedicated provider operation. @param name - Models label.
 * @param description - User-readable purpose. @param rules - Geometry dials.
 * @param finishes - Only tones actually used on this prop. @param examples -
 * Named edits, not hidden style modes. @param draw - Emits normalized stock.
 * @returns The same checked operation for workshop edits and archived replay. */
export function fitting<const R extends Rules>(
  kind: BridgeFittingKind,
  name: string,
  description: string,
  rules: R,
  finishes: readonly Finish[],
  examples: readonly Example[],
  draw: (d: BridgeStock, p: Read<R>) => void,
): FittingModel {
  const defaults: Record<string, number | boolean> = {};
  const fields: GalleryField[] = [];
  const add = (key: string, rule: Dial, group: string) => {
    defaults[key] = rule[0];
    if (rule.length === 2) fields.push({ key, kind: "toggle", label: rule[1], group });
    else {
      const [, min, max, step, label] = rule;
      fields.push({ key, kind: "range", min, max, step, label, group });
    }
  };
  add("scale", [1, 0.25, 1.75, 0.01, "Uniform scale"], "Dimensions");
  for (const [key, dial] of Object.entries(rules))
    add(
      key,
      dial,
      ["width", "height", "depth", "drop"].includes(key) ? "Dimensions" : "Construction",
    );
  for (const colour of finishes) {
    defaults[colour] = palette[colour];
    fields.push({
      key: colour,
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      label: colour + " colour",
      display: "color",
      group: "Surface finishes",
    });
  }
  add("polish", [0.59, 0, 1, 0.01, "Alloy polish"], "Surface finishes");
  add("wear", [0.26, 0, 1, 0.01, "Edge wear"], "Surface finishes");
  add("emission", [0.82, 0, 2, 0.01, "Display glow"], "Surface finishes");
  return {
    kind,
    name,
    description,
    examples,
    fields,
    settings(raw, fresh = false) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw TypeError("Expected bridge fitting controls");
      // Defaults belong to a fresh assignment only; never heal an incomplete
      // archive with a later edition's default or ignore an extra field.
      return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
    },
    design(p) {
      const scale = Number(p.scale);
      const d = new BridgeStock(
        kind,
        [Number(p.width) * scale, Number(p.drop ?? p.height) * scale, Number(p.depth) * scale],
        scale,
      );
      draw(d, p as Read<R>);
      return d;
    },
    finishes(p) {
      const rows: Record<string, GalleryFinish> = {};
      for (const k of finishes) {
        const metal = substances[k] === "alloy",
          light = substances[k] === "diffuser";
        // Diffusers retain a low-glare face. The bright legend and dim field have
        // different luminance even at the same colour; zero suppresses all emission.
        rows[symbol("finish." + k)] = {
          rgb: Number(p[k]),
          metallic: metal ? (k === "edge" ? 0.64 : 0.41) : 0,
          roughness: metal
            ? 0.82 - 0.53 * Number(p.polish)
            : light
              ? 0.26
              : k === "pad"
                ? 0.86
                : 0.57,
          weathering: light ? 0 : Number(p.wear) * (metal ? 1 : 0.32),
          weatheringScale: 1.7 / Number(p.scale),
          clearFinish: metal ? Number(p.polish) * 0.52 : 0,
          ...(light
            ? { emission: Number(p.emission) * (k === "face" ? 0.3 : k === "amber" ? 0.67 : 1) }
            : {}),
        };
      }
      return rows;
    },
  };
}
