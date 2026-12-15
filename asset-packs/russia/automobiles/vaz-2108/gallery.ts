import type { GalleryPreset } from "@scenurgy/asset-sdk";
import { vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeVaz2108, samaraFields, type SamaraParameters } from "./parameters";

/** @param name - Example caption only. @param description - Construction notes.
 * @param seed - Registration serial. @param values - Partial deviations from stock.
 * @returns A complete assignment with independent editable controls. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<SamaraParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeVaz2108(values), seed, lod: "near" } };
}

export default vehicleCard({
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 3,
    aspect: 384 / 216,
  },
  id: "vaz-2108",
  name: "VAZ-2108 · Спутник / Samara",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Three doors, front drive, transverse engine, a high cargo sill and a glazed liftgate.",
  tags: [
    "Russia",
    "ВАЗ-2108",
    "VAZ-2108",
    "Самара",
    "Спутник",
    "Восьмёрка",
    "Самара 1",
    "Lada",
    "Samara",
    "Sputnik",
    "Hatchback",
    "Car",
    "Automobiles",
  ],
  fields: [
    ...samaraFields,
    {
      key: "seed",
      kind: "range",
      label: "Registration seed",
      min: 1,
      max: 99999,
      step: 1,
      group: "Representation",
    },
    {
      key: "lod",
      kind: "select",
      label: "Distance LOD",
      group: "Representation",
      options: [
        { value: "near", label: "Near" },
        { value: "mid", label: "Medium" },
        { value: "far", label: "Far" },
      ],
    },
  ],
  presets: [
    preset(
      "Sputnik · короткое крыло",
      "White steel hatch, early moulded nose, period wheel, low console and four slotted steel wheels.",
      2108,
      {},
    ),
    preset(
      "Cherry · вишнёвая",
      "Cherry paint, dark shoulder mouldings, twin-spoke steering and contrasting wire looms.",
      1988,
      {
        paint: 0x861d2a,
        steeringSpokes: "two",
        stripe: "black",
        ignitionLeads: "contrast",
        mudFlaps: false,
      },
    ),
    preset(
      "Workshop · сервис",
      "Silver with the shelf and removable load floor out, tool roll, square intake and twin exhaust.",
      21083,
      {
        paint: 0xc2c6c7,
        nose: "flush",
        finish: "metallic",
        parcelShelf: "none",
        spareCover: false,
        toolkit: true,
        intake: "box",
        exhaust: "twin",
      },
    ),
    preset(
      "Graphite · город",
      "Lowered wide wheels, smoked trim, removable speaker shelf and low lip.",
      1994,
      {
        paint: 0x3f4345,
        finish: "metallic",
        nose: "colour",
        bumper: "painted",
        ribs: 5,
        ride: -35,
        tyreWidth: 195,
        diameter: 580,
        offset: 12,
        rimStyle: "mesh",
        rimInches: 15,
        spoiler: "lip",
        tint: 56,
        parcelShelf: "speakers",
        roof: "sunroof",
        engineCover: "black",
      },
    ),
    preset(
      "Taiga · дачная",
      "Weekend luggage rack, warm upholstery, carpet mat and fog lamps.",
      1991,
      {
        paint: 0x416654,
        roofGear: "rack",
        ride: 20,
        tread: "trail",
        fogLights: true,
        upholstery: 0x815d46,
        bootMat: true,
        weathering: 0.45,
      },
    ),
    preset(
      "Sprint · клубная",
      "Light front-drive sprint car with contrast striping, bucket bolsters, strut bar and sport induction.",
      2001,
      {
        paint: 0xf2eee1,
        secondary: 0xa52425,
        livery: "rally",
        rimStyle: "star",
        rimFinish: "white",
        rimInches: 15,
        tyreWidth: 195,
        offset: 5,
        ride: -20,
        splitter: true,
        spoiler: "wing",
        strutBrace: true,
        ignitionLeads: "contrast",
        intake: "sport",
        steeringSpokes: "sport",
        bolsters: 80,
        gaugeLayout: "five",
        acceleration: 5,
        maxSpeed: 48,
        grip: 1.1,
        braking: 9,
      },
    ),
  ],
  async buildGeometry(values, context) {
    const { seed, lod, ...source } = values;
    const level = ["near", "mid", "far"].indexOf(String(lod));
    if (
      typeof seed !== "number" ||
      !Number.isInteger(seed) ||
      seed < 1 ||
      seed > 99999 ||
      level < 0
    )
      throw RangeError("Invalid VAZ seed or LOD");
    return (await import("./preview")).previewSamara(
      decodeVaz2108(source),
      seed,
      level,
      context.geometryQuality,
    );
  },
});
