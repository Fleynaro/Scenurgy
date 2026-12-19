import type {
  GalleryBuilder,
  GalleryGeometryQuality,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { circusFields, decodeCircus } from "./parameters";

function preset(name: string, description: string, p: GalleryValues): GalleryPreset {
  return { name, description, values: { interior: false, ...decodeCircus(p), lod: "near" } };
}
export default [
  {
    id: "circus",
    name: "Permanent circus · Цирк",
    category: "Buildings",
    tags: ["Circus", "Civic", "Leisure", "Цирк"],
    description:
      "Oval public performance building with a ring-shaped wall, adjustable roof and distinct street entrance.",
    fields: circusFields,
    previousSettings: [
      {
        fields: circusFields.filter((f) => f.key !== "interior"),
        additions: { interior: false },
        alsoDestructible: true,
      },
    ],
    presets: [
      preset("Neighbourhood circus", "Warm cladding and weathered teal roof.", {}),
      preset("Civic rotunda", "A larger pale concrete rotunda with a dark low dome.", {
        width: 41,
        depth: 36,
        eaves: 9.75,
        rise: 5.5,
        dome: 0.92,
        lantern: 0.2,
        doors: 6.8,
        wallColour: 0xc3bfae,
        roofColour: 0x536169,
        accentColour: 0x984f42,
      }),
      preset("Travelling hall", "Compact painted permanent hall with a steeper pavilion roof.", {
        width: 22,
        depth: 21,
        eaves: 5.75,
        rise: 8,
        dome: 0.12,
        lantern: 0.12,
        wallColour: 0x9f867d,
        roofColour: 0x7e3735,
        accentColour: 0xd7b87a,
      }),
    ],
    async build(values, damage = false, quality?: GalleryGeometryQuality) {
      const { lod, ...pins } = values;
      const native = lod === "near" ? 0 : lod === "mid" ? 1 : lod === "far" ? 2 : undefined;
      if (native === undefined) throw new RangeError("Invalid circus LOD");
      return (await import("./index")).buildCircus(decodeCircus(pins), native, damage, quality);
    },
  },
] satisfies readonly GalleryBuilder[];
