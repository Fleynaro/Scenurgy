import type { GalleryBuilder, GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { standard, type Controls } from "./recipe";

const fields: readonly GalleryField[] = [
  {
    key: "height",
    label: "Standing height",
    group: "Build",
    kind: "range",
    min: 1.55,
    max: 2.14,
    step: 0.01,
    unit: "m",
  },
  {
    key: "crest",
    label: "Helmet crest profile",
    group: "Helmet",
    kind: "range",
    min: 0.84,
    max: 1.17,
    step: 0.01,
  },
  {
    key: "armorColor",
    label: "Shell paint",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 16777215,
    step: 1,
    display: "color",
  },
  {
    key: "unitColor",
    label: "Unit markings",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 16777215,
    step: 1,
    display: "color",
  },
  {
    key: "wear",
    label: "Field abrasion",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 1,
    step: 0.01,
  },
  {
    key: "seed",
    label: "Abrasion seed",
    group: "Finish",
    kind: "range",
    min: 0,
    max: 65535,
    step: 1,
  },
  {
    key: "lod",
    label: "Distance detail",
    group: "Build",
    kind: "select",
    options: [
      { value: "near", label: "Near" },
      { value: "mid", label: "Mid" },
      { value: "far", label: "Far" },
    ],
  },
];

/** Admit numeric controls before the worker allocates mesh or texture buffers.
 * @param values - Editable gallery values, with absent fields set to nominal defaults.
 * @returns Validated metre and palette controls. Zero wear or a black dye remains a real edit. */
export function controls(values: GalleryValues): Controls {
  const read = (key: Exclude<keyof Controls, "lod">) => {
    const field = fields.find((f) => f.key === key);
    const value = values[key] ?? standard[key];
    if (
      field?.kind !== "range" ||
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      value < field.min ||
      value > field.max ||
      (field.step === 1 && !Number.isInteger(value))
    ) {
      throw new RangeError("Invalid clone control " + key);
    }
    return value;
  };
  const lod = values.lod ?? standard.lod;
  if (lod !== "near" && lod !== "mid" && lod !== "far")
    throw new RangeError("Invalid clone distance");
  return {
    lod,
    height: read("height"),
    crest: read("crest"),
    armorColor: read("armorColor"),
    unitColor: read("unitColor"),
    wear: read("wear"),
    seed: read("seed"),
  };
}

/** The asset is part of the ordinary Star Wars Models catalog. The geometry and
 * its native motion and material assembly load only when this card is built. */
export const clonePhaseOneGallery: GalleryBuilder = {
  id: "clone-trooper-phase-i-draa",
  name: "Clone Trooper · Phase I · Draa",
  category: "Characters",
  rigged: true,
  description:
    "Phase I field armour from the 41st, with a finned helmet, smoked T visor, green cuirass and patellas. Native mesh and procedurally generated paint.",
  tags: ["Clone Trooper", "Draa", "41st", "Phase I", "Republic", "Humanoid"],
  fields,
  geometryQuality: true,
  presets: [
    {
      name: "41st · Draa",
      description: "Ivory field shell, forest-green unit markings and the reference crest.",
      values: { ...standard },
    },
    {
      name: "Clean inspection",
      description: "Unabraded shell, cooler unit pigment and a lower crest.",
      values: { ...standard, unitColor: 0x405e60, wear: 0, crest: 0.9, seed: 8 },
    },
  ],
  async build(values) {
    const { CloneTrooperPhaseOneBuilder } = await import("./builder");
    return new CloneTrooperPhaseOneBuilder().build(controls(values)).model;
  },
  async buildGeometry(values, context) {
    const { CloneTrooperPhaseOneBuilder } = await import("./builder");
    return new CloneTrooperPhaseOneBuilder().build(controls(values), context.geometryQuality).model;
  },
  async buildInspection(values, finish, context) {
    const { CloneTrooperPhaseOneBuilder } = await import("./builder");
    return new CloneTrooperPhaseOneBuilder().build(
      controls(values),
      context?.geometryQuality,
      finish,
    ).model;
  },
};
