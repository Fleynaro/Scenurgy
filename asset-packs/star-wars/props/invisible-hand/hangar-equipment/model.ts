import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Controls, PropModel } from "../../shared/contract";
import { type EquipmentKind, type Finish, symbol, substances } from "./identity";
import { EquipmentStock } from "./stock";

/** Numeric declarations: initial value, inclusive minimum, inclusive
 * maximum, resolution, human label. Checkboxes omit the interval. Every
 * field is a scalar so room authors may override just one subcomponent. */
type Rule = readonly [number, number, number, number, string] | readonly [boolean, string];
type Schema = Readonly<Record<string, Rule>>;
type Values<T extends Schema> = {
  readonly [K in keyof T]: T[K] extends readonly [boolean, string] ? boolean : number;
};
type Example = readonly [name: string, description: string, patch: Controls];
export interface EquipmentModel extends PropModel {
  readonly kind: EquipmentKind;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly defaults: Controls;
  readonly examples: readonly Example[];
  readonly design: (p: Controls) => EquipmentStock;
}

/** The blade, arm or drum decides its own profile and options. This narrow
 * bridge only owns the SDK scalar validation and material response common
 * to these rigid parts. It has no knowledge of a room, seed or placement. */
export function model<const T extends Schema>(
  kind: EquipmentKind,
  name: string,
  description: string,
  rules: T,
  paint: Partial<Record<Finish, number>>,
  examples: readonly Example[],
  emit: (d: EquipmentStock, p: Values<T>) => void,
): EquipmentModel {
  const fields: GalleryField[] = [],
    defaults: Record<string, number | boolean> = {};
  const add = (key: string, rule: Rule, group: string) => {
    defaults[key] = rule[0];
    if (rule.length === 2) fields.push({ key, kind: "toggle", label: rule[1], group });
    else {
      const [, min, max, step, label] = rule;
      fields.push({ key, kind: "range", label, min, max, step, group });
    }
  };
  add("scale", [1, 0.25, 1.75, 0.01, "Uniform scale"], "Installation");
  for (const [key, rule] of Object.entries(rules)) add(key, rule, "Construction");
  for (const [key, rgb] of Object.entries(paint)) {
    defaults[key] = rgb;
    fields.push({
      key,
      kind: "range",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
      label: key + " colour",
      group: "Finishes",
    });
  }
  add("polish", [0.53, 0, 1, 0.01, "Metal polish"], "Finishes");
  add("wear", [0.49, 0, 1, 0.01, "Surface wear"], "Finishes");
  if (paint.signal !== undefined) add("emission", [0.46, 0, 2, 0.01, "Indicator glow"], "Finishes");
  return {
    kind,
    name,
    description,
    fields,
    defaults,
    examples,
    settings(raw, fresh = false) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw))
        throw TypeError("Expected hangar equipment controls");
      // Only a new request inherits defaults. An incomplete archived recipe
      // must fail, never acquire settings from a newer editor.
      return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
    },
    design(p) {
      const d = new EquipmentStock(kind, Number(p.scale));
      emit(d, p as Values<T>);
      return d;
    },
    finishes(p) {
      const result: Record<string, GalleryFinish> = {};
      for (const key of Object.keys(paint) as Finish[]) {
        const metal = substances[key] === "alloy",
          lens = key === "signal";
        result[symbol("finish." + key)] = {
          rgb: Number(p[key]),
          metallic: metal ? (key === "edge" ? 0.67 : 0.39) : 0,
          roughness: metal ? 0.8 - 0.54 * Number(p.polish) : lens ? 0.27 : 0.73,
          weathering: lens ? 0 : Number(p.wear) * (metal ? 1 : 0.35),
          weatheringScale: 1.7 / Number(p.scale),
          clearFinish: metal ? 0.57 * Number(p.polish) : 0,
          ...(lens ? { emission: Number(p.emission) } : {}),
        };
      }
      return result;
    },
  };
}
