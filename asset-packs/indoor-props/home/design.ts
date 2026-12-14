import { withinBudget } from "../detailing";
import {
  checkedGalleryValues,
  type GalleryBuilder,
  type GalleryField,
  type GalleryGeometryQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { Forge, type Level } from "./forge";
import type { SurfaceSettings } from "./materials";

/** Each leaf joins exactly one numeric schema to a typed recipe. There is
 * intentionally no preset ID input to a recipe: saved and hand-edited settings
 * are first-class and never trigger a style-specific branch. */
type Control = readonly [base: number, min: number, max: number, help: string, unit?: string];
type Controls = Readonly<Record<string, Control>>;
type Dimensions<F extends Controls> = SurfaceSettings & { readonly [K in keyof F]: number };
type Example<F extends Controls> = readonly [
  name: string,
  description: string,
  edit: Partial<Dimensions<F>>,
];
interface Recipe<F extends Controls> {
  readonly id: string;
  readonly category: "kitchen" | "tableware" | "housekeeping" | "bath" | "decor" | "soft-goods";
  readonly name: string;
  readonly description: string;
  readonly tags: readonly string[];
  readonly palette: readonly [body: number, accent: number, trim: number];
  readonly controls: F;
  readonly defaultName: string;
  readonly examples: readonly [Example<F>, Example<F>, ...Example<F>[]];
  readonly draw: (f: Forge, p: Dimensions<F>) => void;
}
export interface Article extends GalleryBuilder {
  readonly folder: string;
  readonly render: (v: GalleryValues, lod: Level) => ReturnType<Forge["output"]>;
}
const title = (key: string) =>
  key
    .replace(/([A-Z])/gu, " $1")
    .replace(/-/gu, " ")
    .replace(/^./u, (c) => c.toUpperCase());
const colour = (rgb: number, channel: string): Control => [
  rgb,
  0,
  0xffffff,
  "Packed sRGB8 for " + channel + "; independent of the physical substrate.",
];
export function design<const F extends Controls>(recipe: Recipe<F>): Article {
  const common: Record<keyof SurfaceSettings, Control> = {
    scale: [100, 50, 180, "Uniform size relative to the dimensions below.", "%"],
    depth: [
      100,
      65,
      140,
      "Additional stretch along local Z; also affects fittings and inlays.",
      "%",
    ],
    body: colour(recipe.palette[0], "the main material"),
    accent: colour(recipe.palette[1], "secondary parts"),
    trim: colour(recipe.palette[2], "edge and detail parts"),
    polish: [50, 0, 100, "Reduce microsurface roughness without changing the substrate.", "%"],
    wear: [4, 0, 100, "Add weathering and increase microsurface roughness.", "%"],
    detail: [0, 0, 2, "0 close, 1 medium, 2 far. Changes actual tessellation."],
  };
  const fields: GalleryField[] = [];
  const base: Record<string, number> = {};
  const add = (controls: Controls, group: string) => {
    for (const [key, [value, min, max, help, unit]] of Object.entries(controls)) {
      if (Object.hasOwn(base, key) || max <= min) throw Error("Invalid control " + key);
      base[key] = value;
      fields.push({
        key,
        label: title(key),
        help,
        group,
        kind: "range",
        min,
        max,
        step: 1,
        ...(key === "detail" ? { geometryLod: true as const } : {}),
        ...(unit ? { unit } : {}),
        ...(max === 0xffffff ? { display: "color" as const } : {}),
      });
    }
  };
  add(recipe.controls, "Form and fittings");
  add(common, "Presentation");
  const presets = [
    { name: recipe.defaultName, description: recipe.description, values: base },
    ...recipe.examples.map(([name, description, edit]) => ({
      name,
      description,
      values: { ...base, ...edit },
    })),
  ];
  function forge(
    values: GalleryValues,
    level: Level | undefined,
    live: boolean,
    quality: GalleryGeometryQuality = "standard",
  ) {
    const admitted = checkedGalleryValues({ fields }, values);
    // Every field is generated above as an integral range. No string or option
    // can pass that admission boundary, including when values arrive from JSON.
    const settings = admitted as Dimensions<F>;
    const lod = level ?? settings.detail;
    if (lod !== 0 && lod !== 1 && lod !== 2) throw Error("Unsupported homeware LOD");
    const f = new Forge(lod, settings, live, lod === 0 ? quality : "standard");
    recipe.draw(f, settings);
    return f;
  }
  function inspect(v: GalleryValues, quality: GalleryGeometryQuality) {
    return withinBudget(quality, (tier) => {
      const f = forge(v, undefined, true, tier);
      if (!f.fitsBudget()) return undefined;
      const { model } = f.output();
      return f.live?.present(model) ?? model;
    });
  }
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    category: title(recipe.category),
    folder: recipe.category,
    tags: ["interior", recipe.category, ...recipe.tags],
    fields,
    presets,
    // World/native preparation still sees the exact historical stock.
    // A live Gallery projection can add a liner or hidden underside without
    // invalidating a recipe pin or generating the other two LODs.
    render: (v, level) => forge(v, level, false).output(),
    build: (v) => inspect(v, "standard"),
    buildGeometry: (v, context) => inspect(v, context.geometryQuality),
  };
}
