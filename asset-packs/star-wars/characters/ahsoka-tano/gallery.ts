import type {
  GalleryBuilder,
  GalleryField,
  GalleryValues,
  GalleryGeometryQuality,
  GalleryTextureQuality,
} from "@scenurgy/asset-sdk";

/** Independent controls, including pigment expressed as packed sRGB. */
export const defaults = {
  height: 1.71,
  montrals: 1,
  lekku: 1,
  bands: 3,
  beadwork: true,
  skin: 0xd8744c,
  iris: 0x478cb7,
  ivory: 0xf1e4d7,
  stripes: 0x505c78,
  tunic: 0x722334,
  trim: 0x9a4953,
  boots: 0x4b2929,
  leggings: 0x302d34,
  lod: "near",
};
export type Settings = typeof defaults;
type Dye = "skin" | "iris" | "ivory" | "stripes" | "tunic" | "trim" | "boots" | "leggings";
/** @param key - Material parameter. @param label - Human readable colour.
 * @returns Numeric, lossless field accepted by the shared colour picker. */
const dye = (key: Dye, label: string): GalleryField => ({
  key,
  label,
  kind: "range",
  display: "color",
  min: 0,
  max: 0xffffff,
  step: 1,
  group: "Pigments",
});
export const fields = [
  {
    key: "height",
    label: "Crown height",
    kind: "range",
    min: 1.5,
    max: 1.95,
    step: 0.01,
    unit: "m",
  },
  { key: "montrals", label: "Montral rise", kind: "range", min: 0.75, max: 1.3, step: 0.01 },
  { key: "lekku", label: "Lekku reach", kind: "range", min: 0.86, max: 1.1, step: 0.01 },
  { key: "bands", label: "Arm wraps per side", kind: "range", min: 1, max: 4, step: 1 },
  { key: "beadwork", label: "Headdress and collar jewels", kind: "toggle" },
  {
    key: "lod",
    label: "Geometry detail",
    kind: "select",
    options: [
      { value: "near", label: "Near" },
      { value: "mid", label: "Mid" },
      { value: "far", label: "Far" },
    ],
  },
  dye("skin", "Skin"),
  dye("iris", "Iris"),
  dye("ivory", "Lekku ground"),
  dye("stripes", "Stripes"),
  dye("tunic", "Tunic"),
  dye("trim", "Bindings"),
  dye("boots", "Boots and guards"),
  dye("leggings", "Leggings"),
] satisfies GalleryField[];

/** @param values - Checked again inside the builder for direct callers.
 * @param geometry - Independent tessellation budget. @param quality - Pigment tier.
 * @returns A transferable, rigged instance. Defer motion and geometry until requested. */
async function build(
  values: GalleryValues,
  geometry: GalleryGeometryQuality = "standard",
  quality: GalleryTextureQuality = "standard",
) {
  const { AhsokaBuilder } = await import("./builder");
  return new AhsokaBuilder().build(values, geometry, quality);
}

export const ahsokaGallery = {
  id: "ahsoka-tano",
  name: "Ahsoka Tano",
  category: "Characters",
  rigged: true,
  description:
    "Articulated Togruta with striped lekku and montrals, ivory facial markings and a belted tunic.",
  tags: ["Ahsoka", "Tano", "Togruta", "Jedi", "Humanoid", "Асока", "Тано"],
  fields,
  geometryQuality: true,
  presets: [
    {
      name: "Default",
      description: "Wine tunic, slate and ivory stripes, three wraps.",
      values: { ...defaults },
    },
    {
      name: "Indigo",
      description: "Longer montrals, short lekku, a cool sash and simpler wraps.",
      values: {
        ...defaults,
        height: 1.79,
        montrals: 1.25,
        lekku: 0.9,
        bands: 2,
        beadwork: false,
        tunic: 0x273b61,
        trim: 0x587a90,
        stripes: 0x324164,
      },
    },
  ],
  build: (v) => build(v),
  buildGeometry: (v, c) => build(v, c.geometryQuality),
  buildInspection: (v, q, c) => build(v, c?.geometryQuality, q),
} satisfies GalleryBuilder;
