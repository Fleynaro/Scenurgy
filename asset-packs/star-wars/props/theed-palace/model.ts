import {
  checkedGalleryValues,
  type GalleryField,
  type GalleryGeometryQuality,
} from "@scenurgy/asset-sdk";
import type { GalleryFinish } from "@scenurgy/asset-sdk/gallery-provider";
import type { Vec3 } from "@scenurgy/contracts";
import { type Finish, type PalaceProp, symbol } from "./identity";
import { Workshop } from "./stock";
export type Controls = Readonly<Record<string, number | boolean>>;
type Rule = readonly [number, number, number, number, string] | readonly [boolean, string];
type Rules = Readonly<Record<string, Rule>>;
type Values<T extends Rules> = {
  readonly [K in keyof T]: T[K] extends readonly [boolean, string] ? boolean : number;
};
export interface Model {
  readonly kind: PalaceProp;
  readonly name: string;
  readonly description: string;
  readonly fields: readonly GalleryField[];
  readonly defaults: Controls;
  readonly examples: readonly (readonly [string, string, Controls])[];
  /** One explicit geometry tier, independent of coating quality. */
  readonly inspect: (p: Controls, tier: GalleryGeometryQuality) => Workshop;
  readonly design: (p: Controls) => Workshop;
  /** Opt in only for standalone, near inspection. Nested rooms and coarser
   * projections keep their original transfer and vertex budgets. */
  readonly finishes: (p: Controls, close?: boolean) => Record<string, GalleryFinish>;
  readonly settings: (raw: unknown, fresh?: boolean) => Controls;
}
/** Dimension and material labels are shared; geometric controls belong to
 * their respective modeller. Each numeric tuple specifies default/min/max/
 * step and label. A two-item tuple describes an independent checkbox. */
export function model<const T extends Rules>(
  kind: PalaceProp,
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
  field("polish", [0.36, 0, 1, 0.01, "Polish"], "Coatings");
  field("wear", [0.15, 0, 1, 0.01, "Patina"], "Coatings");
  /** Never silently repair a restored recipe with new defaults. */
  function settings(raw: unknown, fresh = false) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw))
      throw TypeError("Invalid palace controls");
    return checkedGalleryValues({ fields }, fresh ? { ...defaults, ...raw } : raw) as Controls;
  }
  // An absent tier means the installed stock, not the viewer's Standard.
  function cut(p: Controls, tier?: GalleryGeometryQuality) {
    const draft = new Workshop(kind, [Number(p.width), Number(p.height), Number(p.depth)], tier);
    emit(draft, p as Values<T>);
    return draft;
  }
  return {
    kind,
    name,
    description,
    fields,
    defaults,
    examples,
    settings,
    design: (p) => cut(p),
    inspect: cut,
    finishes(p, close = false) {
      const result: Record<string, GalleryFinish> = {};
      for (const k of Object.keys(paint)) {
        const fabric = k === "cloth" || k === "seam",
          lamp = k === "glow";
        result[symbol("finish." + k)] = {
          rgb: Number(p[k]),
          roughness: fabric ? 0.89 : lamp ? 0.25 : 0.71 - 0.47 * Number(p.polish),
          metallic: k === "trim" ? 0.62 : 0,
          weathering: lamp ? 0 : Number(p.wear) * (fabric ? 0.4 : 1),
          clearFinish: fabric || lamp ? 0 : Number(p.polish),
          // Stone uses the actual metre-scale mineral stock at every LOD.
          // Polishing reduces its contrast, not the vein size. Avoid the old
          // rigid grain chart, which allocated a stream even in Eco. Velvet
          // alone needs a bind chart on the near standalone inspection.
          ...(k === "stone"
            ? {
                stock: "stone" as const,
                stockStrength: 0.57 - 0.21 * Number(p.polish),
                weatheringScale: 1,
              }
            : close && fabric
              ? { detail: { kind: "weave" as const, strength: 0.78 } }
              : {}),
          ...(lamp ? { emission: Number(p.intensity) } : {}),
        };
      }
      return result;
    },
  };
}
