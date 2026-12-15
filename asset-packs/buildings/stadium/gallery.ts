import type { GalleryBuilder, GalleryGeometryQuality, GalleryPreset, GalleryValues } from "@scenurgy/asset-sdk";
import { decodeStadium, stadiumFields } from "./parameters";

function preset(name: string, description: string, p: GalleryValues): GalleryPreset {
  return { name, description, values: { ...decodeStadium(p), lod: "near" } };
}
export default [{
  id: "stadium",
  name: "Outdoor stadium · Стадион",
  category: "Buildings",
  tags: ["Sports", "Athletics", "Spectators", "Стадион"],
  description: "An adjustable public match ground with open or covered stands and optional athletics strip.",
  fields: stadiumFields,
  presets: [
    preset("District athletics", "Open oval with a running track and covered side stands.", {}),
    preset("Community ground", "Small field, open concrete terrace and walkable concourse.", {
      fieldLength: 39, fieldWidth: 25, trackWidth: 0, runoff: 2, standDepth: 6,
      tiers: 1, standRise: 3, rounding: 0.22, promenade: 2.5, roofCover: 0.1,
      wallColour: 0xbab5a6, accentColour: 0x4b6379,
    }),
    preset("City match arena", "Tighter rectangular bowl with taller sheltered terraces.", {
      fieldLength: 106, fieldWidth: 72, trackWidth: 0, standDepth: 25, tiers: 4,
      standRise: 22, rounding: 0.14, promenade: 7, roofCover: 0.96,
      wallColour: 0xc1c8c4, roofColour: 0x647882, accentColour: 0x2c5d7e,
    }),
  ],
  async build(values, damage = false, quality?: GalleryGeometryQuality) {
    const { lod, ...pins } = values;
    const native = lod === "near" ? 0 : lod === "mid" ? 1 : lod === "far" ? 2 : undefined;
    if (native === undefined) throw new RangeError("Invalid stadium LOD");
    return (await import("./index")).buildStadium(decodeStadium(pins), native, damage, quality);
  },
}] satisfies readonly GalleryBuilder[];
