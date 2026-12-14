import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { Workshop } from "./plan";
import type { ArticleModel } from "./plan";

/** Lower and upper bound, default, step, unit and the relation being controlled.
 * An empty unit marks a bounded count or dimensionless blend. */
type Axis = readonly [
  min: number,
  max: number,
  initial: number,
  step: number,
  unit: string,
  help: string,
];
type Axes = Readonly<Record<string, Axis>>;
/** Common finish controls. Dimensions themselves live in each object's own engineering vocabulary. */
const common = {
  size: [
    0.5,
    2,
    1,
    0.01,
    "×",
    "Uniform scale around the support plane. Local dimensions are in nominal millimetres.",
  ],
  paint: [0, 0xffffff, 0x305879, 1, "", "Main coating, packed sRGB8."],
  trim: [0, 0xffffff, 0xef913b, 1, "", "Independent insert or control colour, packed sRGB8."],
  metallic: [0, 1, 0.18, 0.01, "", "Metal exposure of the main coating; zero is a dielectric."],
  polish: [0, 1, 0.65, 0.01, "", "Polish main coating and trim from satin to glossy."],
  wear: [
    0,
    1,
    0.06,
    0.01,
    "",
    "Surface abrasion on the coatings, without altering the silhouette.",
  ],
  lod: [0, 2, 0, 1, "", "0 inspection, 1 room scale, 2 distant silhouette."],
} as const satisfies Axes;
type Controls<T extends Axes> = Readonly<Record<keyof T | keyof typeof common, number>>;
type Example<T extends Axes> = readonly [
  name: string,
  description: string,
  changes: Partial<Controls<T>>,
];
/** A display constraint, not permission to install an article in a World. */
type InspectionMount = "ceiling" | "wall";
/** A design recipe owns all its dimensions, named examples and the actual manufacturing procedure.
 * Example names are never passed to construction; mixing controls does not select a hidden template. */
interface Recipe<T extends Axes> {
  readonly id: string;
  readonly category: string;
  readonly mount?: InspectionMount;
  readonly name: string;
  readonly description: string;
  readonly axes: T;
  readonly examples: readonly Example<NoInfer<T>>[];
  readonly make: (g: Workshop, params: Controls<T>) => void;
}
/** Typed inspection result for callers that also need raw semantic and proxy evidence. */
export interface ArticleBuilder extends GalleryBuilder {
  readonly mount?: InspectionMount;
  build(values: GalleryValues): ArticleModel;
  /** The same native constructor with sparse controls, not a named preset. */
  buildNative(edits: GalleryValues, level: 0 | 1 | 2): ArticleModel;
}
/** Derive controls, checked recipes and public construction from a single design.
 * @param recipe Independent part graph with explicit authoring dimensions.
 * @returns A synchronous builder; it neither installs providers nor writes World state. */
export function article<const T extends Axes>(recipe: Recipe<T>): ArticleBuilder {
  const axes: Axes = { ...recipe.axes, ...common };
  const fields: GalleryField[] = Object.entries(axes).map(
    ([key, [min, max, , step, unit, help]]) => ({
      key,
      label: key
        .replace(/[A-Z]/g, (c) => " " + c.toLowerCase())
        .replace(/^./, (c) => c.toUpperCase()),
      help,
      kind: "range",
      min,
      max,
      step,
      ...(unit ? { unit } : {}),
      ...(key === "paint" || key === "trim" || key === "lightColor"
        ? { display: "color" as const }
        : {}),
      group:
        key === "size" || key === "lod"
          ? "Representation"
          : Object.hasOwn(common, key)
            ? "Finish"
            : "Construction",
    }),
  );
  const baseline = Object.fromEntries(Object.entries(axes).map(([key, axis]) => [key, axis[2]]));
  const presets = recipe.examples.map(([name, description, changes]) => ({
    name,
    description,
    values: checkedGalleryValues({ fields }, { ...baseline, ...changes }),
  }));
  function build(values: GalleryValues, interactive = false) {
    // All registered fields here are numeric ranges. SDK admission checks every key,
    // interval and increment before narrowing the public untrusted editor dictionary.
    const p = checkedGalleryValues({ fields }, values) as Controls<T>;
    const plan = new Workshop(interactive, recipe.mount);
    recipe.make(plan, p);
    return plan.realize(recipe.id, p.lod === 0 ? 0 : p.lod === 1 ? 1 : 2, p.size, p);
  }
  return {
    id: recipe.id,
    ...(recipe.mount ? { mount: recipe.mount } : {}),
    category: recipe.category,
    name: recipe.name,
    description: recipe.description,
    tags: [recipe.category, recipe.name, "Indoor"],
    fields,
    presets,
    /** Add millimetre-scale stock response only to close inspection. World
     * bindings keep their pinned construction and palette, and even here
     * the native positions, normals, optical slots and UVs stay shared. */
    build(values) {
      const model = build(values, true);
      if (values.lod !== 0) return model;
      return {
        ...model,
        meshes: model.meshes.map((draw) => {
          if (draw.material === "wood")
            return { ...draw, detail: { kind: "grain", strength: 0.47 } as const };
          if (draw.material === "fabric")
            return { ...draw, detail: { kind: "weave", strength: 0.61 } as const };
          return draw;
        }),
      };
    },
    buildNative(edits, level) {
      return build({ ...baseline, ...edits, lod: level });
    },
  };
}
