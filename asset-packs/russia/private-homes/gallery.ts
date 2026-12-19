import buildings from "@scenurgy/buildings-pack/gallery";
import { decodeHouse, type House } from "@scenurgy/buildings-pack/houses/parameters";
import type { GalleryBuilder, GalleryPreset } from "@scenurgy/asset-sdk";
import { privateHousePins, type PrivateHouseContext } from "./parameters";

const native = buildings.find((b) => b.id === "houses");
if (!native) throw Error("The shared native Houses card is missing");

/** @param name - Editable Models caption. @param intent - Main visual cues.
 * @param seed - Variation address. @param context - Soft architectural axes.
 * @param pins - Authored controls that override the soft appearance.
 * @returns Complete existing Houses values rather than a style-specific construction. */
function sample(
  name: string,
  intent: string,
  seed: number,
  context: PrivateHouseContext,
  pins: Partial<House>,
): GalleryPreset {
  return {
    name,
    description: intent,
    values: {
      ...decodeHouse({ ...privateHousePins(context, seed), ...pins }),
      seed,
      lod: "near",
      cutaway: 0,
      destructible: false,
    },
  };
}

const presets = [
  sample("Brick gable · Кирпичный дом", "Muted green sheet roof, real porch and pale lintels.", 15493,
    { cost: 0.43, warmth: 0.76, wear: 0.33 }, {
      width: 11.2, depth: 10.4, floors: 2, interior: false,
      cladding: "brick", wallColour: 0xa55e47, roof: "gable", roofColour: 0x465b4b,
      pitch: 0.59, balcony: 0, porch: 0.41, dormer: 0.21,
    }),
  sample("Blue sheet roof · Силикатный кирпич", "Pale brick, compact ground plan and a modest entry.", 7221,
    { cost: 0.28, warmth: 0.28, wear: 0.53 }, {
      width: 10.8, depth: 10.2, floors: 1, interior: false,
      cladding: "brick", wallColour: 0xc7c8bd, roof: "gable", roofColour: 0x455772,
      pitch: 0.49, balcony: 0, porch: 0.32, dormer: 0.12,
    }),
  sample("Plastered hip with garage · Коттедж", "Broad hip, buff render and an independently editable side annex.", 55984,
    { cost: 0.83, warmth: 0.72, wear: 0.17 }, {
      width: 13.4, depth: 11.8, floors: 2, interior: false,
      cladding: "plaster", wallColour: 0xd5b998, roof: "hip", roofColour: 0x5e4b41,
      annex: "garage", annexSide: "right", annexWidth: 3.7, annexDepth: 0.72,
      pitch: 0.46, balcony: 0.25, porch: 0.47, dormer: 0.22,
    }),
  sample("White plaster, red pitch · Дом у склона", "Compact street end with an oxide-red roof and neat frames.", 10317,
    { cost: 0.52, warmth: 0.63, wear: 0.20 }, {
      width: 9.8, depth: 11.2, floors: 2, interior: false,
      cladding: "plaster", wallColour: 0xe0d8c7, roof: "gable", roofColour: 0x863f38,
      pitch: 0.56, balcony: 0, porch: 0.41, dormer: 0.14,
    }),
  sample("Quiet low house · Низкий частный дом", "Russet masonry and a less saturated dark hip, with repair wear.", 4391,
    { cost: 0.31, warmth: 0.48, wear: 0.77 }, {
      width: 12.2, depth: 9.7, floors: 1, interior: false,
      cladding: "brick", wallColour: 0x946954, roof: "hip", roofColour: 0x49474a,
      pitch: 0.42, balcony: 0, porch: 0.51, dormer: 0.11,
    }),
];

/** This is a presentation card for existing Buildings stock, not another
 * builder geometry implementation. The same controls, real signed shape,
 * renderer and damage admission remain in the original build function. */
const card = {
  id: "private-home",
  name: "Russian private home · Частный дом",
  category: "Residential buildings",
  description:
    "Editable modern masonry and plaster cottages. Mix gabled and hipped roofs, real entry porches, compact footprints, annexes and muted repair colours. The lot fence and driveway belong to the surroundings.",
  tags: ["Russia", "Cottage", "Brick house", "Private sector", "коттедж", "частный сектор", "кирпич"],
  heavy: true,
  fields: native.fields,
  presets,
  build: native.build,
  ...(native.geometryQuality && { geometryQuality: native.geometryQuality }),
  ...(native.buildGeometry && { buildGeometry: native.buildGeometry }),
} satisfies GalleryBuilder;

export default [card];
