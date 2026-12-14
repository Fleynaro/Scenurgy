import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { type Finish, type HandProp, symbol, substances } from "./identity";
import { Workshop } from "./stock";
import type { Controls } from "../shared/contract";
export type { Controls } from "../shared/contract";
type Rule = readonly [number, number, number, number, string] | readonly [boolean, string];
type Rules = Readonly<Record<string, Rule>>;
type Values<T extends Rules> = {
  readonly [K in keyof T]: T[K] extends readonly [boolean, string] ? boolean : number;
};
export interface Model {
  readonly kind: HandProp;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly defaults: Controls;
  readonly examples: readonly (readonly [string, string, Controls])[];
  readonly design: (p: Controls) => Workshop;
  readonly finishes: (p: Controls) => Record<string, GalleryFinish>;
  readonly settings: (raw: unknown, fresh?: boolean) => Controls;
}
/** Dimension and material labels are shared; geometric controls belong to
 * their respective modeller. Each numeric tuple specifies default/min/max/
 * step and label. A two-item tuple describes an independent checkbox. */
export function model<const T extends Rules>(
  kind: HandProp,
  name: string,
  description: string,
  size: Vec3,
  paint: Partial<Record<Finish, number>>,
  rules: T,
  examples: Model["examples"],
  emit: (draft: Workshop, p: Values<T>) => void,
): Model {
  const fields: GalleryField[] = [],
    defaults: Record<string, number | boolean> = {};
  function field(key: string, rule: Rule, group: string) {
    defaults[key] = rule[0];
    if (rule.length === 2) fields.push({ key, label: rule[1], kind: "toggle", group });
    else {
      const [, min, max, step, label] = rule;
      fields.push({ key, label, kind: "range", min, max, step, group });
    }
  }
  for (const [i, key] of ["width", "height", "depth"].entries()) {
    const m = size[i] ?? 1;
    field(
      key,
      [m, Math.round(m * 60) / 100, Math.round(m * 150) / 100, 0.01, key + " (m)"],
      "Size",
    );
  }
  for (const [key, rule] of Object.entries(rules)) field(key, rule, "Construction");
  for (const [key, value] of Object.entries(paint)) {
    defaults[key] = value;
    fields.push({
      kind: "range",
      key,
      label: key + " colour",
      min: 0,
      max: 0xffffff,
      step: 1,
      display: "color",
      group: "Coatings",
    });
  }
  field("intensity", [0.84, 0, 1, 0.01, "Lens emission"], "Coatings");
  field("polish", [0.36, 0, 1, 0.01, "Polish"], "Coatings");
  field("wear", [0.15, 0, 1, 0.01, "Patina"], "Coatings");
  /** Never silently repair a restored recipe with new defaults. */
  function settings(raw: unknown, fresh = false) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw TypeError("Invalid hand controls");
    return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
  }
  return {
    kind,
    name,
    description,
    fields,
    defaults,
    examples,
    settings,
    design(p) {
      const draft = new Workshop(kind, [Number(p.width), Number(p.height), Number(p.depth)]);
      // T is the same schema that produced the checked field table above.
      emit(draft, p as Values<T>);
      return draft;
    },
    finishes(p) {
      const result: Record<string, GalleryFinish> = {};
      for (const k of Object.keys(paint)) {
        const substrate = substances[k as Finish],
          lamp = substrate === "diffuser",
          metal = substrate === "alloy";
        // The lamps glow in the material, not as a dynamic light or hazard.
        // Wear softens the finish without muting warning colours.
        result[symbol("finish." + k)] = {
          rgb: Number(p[k]),
          roughness: lamp ? 0.22 : metal ? 0.74 - 0.45 * Number(p.polish) : 0.76,
          metallic: metal ? (k === "trim" ? 0.52 : 0.31) : 0,
          weathering: lamp ? 0 : Number(p.wear) * (metal ? 1 : 0.38),
          clearFinish: metal ? Number(p.polish) : 0,
          ...(lamp ? { emission: Number(p.intensity) } : {}),
        };
      }
      return result;
    },
  };
}
