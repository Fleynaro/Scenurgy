import type { GalleryPreset } from "@scenurgy/asset-sdk";
import { vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeVaz2105, vazFields, type VazParameters } from "./parameters";

/** @param name - Example caption only. @param description - Construction notes.
 * @param seed - Registration serial. @param values - Partial deviations from stock.
 * @returns A complete assignment with independent editable controls. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<VazParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeVaz2105(values), seed, lod: "near" } };
}
// These are editable equipment values, not an edition flag in the builder.
// Keep the two photographs independent: the roof rack and covers can be
// removed without changing a lamp, a piece of glass or the instrument panel.
const chromeSaloon: Partial<VazParameters> = {
  headlamps: "twinRound",
  grilleRows: 11,
  grilleUprights: 19,
  grilleFinish: "bright",
  grilleFrame: true,
  tailLenses: "inset",
  bumperSection: "rolled",
  bumperGuards: true,
  doorBrightwork: true,
  waistStrip: "polished",
  quarterBars: true,
  cowlVents: true,
  gaugeLayout: "five",
  dashInlay: "walnut",
  ventShape: "round",
  steeringSpokes: "bar",
  upholstery: 0x303436,
  cloth: true,
  acceleration: 3.2,
  bootLining: "carpet",
  massKg: 1045,
  maxSpeed: 42,
};
export default vehicleCard({
  // Same row-major Babylon captures for the garage and Models.
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 5,
    aspect: 384 / 216,
  },
  id: "vaz-2105",
  name: "VAZ-2104 / 2105 / 2106 / 2107 · Жигули",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Rear-drive four-door classic with front-hinged bonnet, analogue cockpit, inspectable boot and tunable running gear.",
  tags: [
    "Russia",
    "ВАЗ-2104",
    "VAZ-2104",
    "ВАЗ-2105",
    "ВАЗ-2107",
    "VAZ-2107",
    "Семёрка",
    "ВАЗ-2106",
    "VAZ-2106",
    "Шестёрка",
    "Жигули",
    "Lada",
    "Пятёрка",
    "Sedan",
    "Car",
    "Automobiles",
  ],
  fields: [
    ...vazFields,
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
      "Ruby · заводская",
      "Factory red with cognac vinyl, silver stampings and a round air cleaner.",
      2105,
      {},
    ),
    preset(
      "Ochre · ранняя",
      "Single door mirror, light wheels, two-spoke wheel and dark vinyl.",
      1981,
      {
        paint: 0xdb9624,
        upholstery: 0x4c3733,
        mirrorPair: false,
        steeringSpokes: "two",
        rimFinish: "white",
        headrests: false,
      },
    ),
    preset(
      "Club · чёрный / оранжевый",
      "Orange bonnet, roof and split wheels with flares and a lowered chin.",
      2197,
      {
        paint: 0x16171d,
        secondary: 0xeb6217,
        livery: "roof",
        contrastBonnet: true,
        trim: "black",
        bumperTrim: "black",
        rimStyle: "split",
        rimInches: 15,
        rimFinish: "contrast",
        spokes: 5,
        tyreWidth: 195,
        track: 98,
        flares: "bolted",
        ride: -45,
        splitter: true,
        sideSkirts: "carbon",
        steeringSpokes: "sport",
        bolsters: 92,
        upholstery: 0x343538,
        cloth: true,
        brakes: "sport",
        caliperColor: 0xe74c0b,
        intake: "sport",
        strutBrace: true,
        acceleration: 5.4,
        maxSpeed: 52,
        grip: 1.12,
        braking: 9.1,
      },
    ),
    preset("Birch · дачная", "Light green family saloon, roof basket and tool roll.", 1994, {
      paint: 0x7f9e71,
      roofGear: "rack",
      toolkit: true,
      weathering: 0.62,
      ride: 15,
      upholstery: 0x4c5051,
      cloth: true,
    }),
    preset(
      "Polar · ралли",
      "Snow white with stripes, supplementary lamps and rough-road tyres.",
      805,
      {
        paint: 0xf3efe5,
        livery: "stripes",
        secondary: 0x274798,
        fogLights: true,
        tread: "trail",
        ride: 35,
        mudFlaps: true,
        grip: 1.07,
        acceleration: 3.9,
        exhaust: "twin",
      },
    ),
    preset(
      "Graphite · туринг",
      "Low stance, alloy wheels, rear wing and a free-flow intake.",
      2025,
      {
        paint: 0x384259,
        finish: "metallic",
        intake: "box",
        spoiler: "wing",
        rimStyle: "star",
        rimInches: 16,
        steeringSpokes: "sport",
        ride: -30,
        tyreWidth: 205,
        mirrors: "sport",
        exhaust: "dual",
        upholstery: 0x37383b,
        bootMat: true,
        braking: 9.4,
        maxSpeed: 56,
        acceleration: 5.6,
      },
    ),
    preset(
      "VAZ-2106 · шампань",
      "Bright lattice, four round projectors, luggage basket and cream wheel covers.",
      2106,
      {
        ...chromeSaloon,
        paint: 0xb9a792,
        roofGear: "rack",
        capSize: 73,
        rimFinish: "white",
        spokes: 5,
        mirrorPair: false,
      },
    ),
    preset(
      "VAZ-2106 · баклажан",
      "Plum enamel, pressed steel rims, low chrome waistline and unladen roof.",
      1987,
      {
        ...chromeSaloon,
        paint: 0x4a2348,
        rimFinish: "alloy",
        spokes: 9,
        tint: 33,
        bumperGuards: false,
      },
    ),
    preset(
      "VAZ-2107 · белая",
      "Crowned bonnet with inset chrome grille, two-level tail lights and checked cloth seating.",
      2107,
      {
        paint: 0xeceae5,
        grilleRise: 54,
        grilleRows: 10,
        grilleUprights: 11,
        grilleFinish: "bright",
        grilleFrame: true,
        tailLenses: "stacked",
        bumperSection: "rubStrip",
        windowTrim: "black",
        sideSkirts: "carbon",
        seatPattern: "check",
        cloth: true,
        steeringSpokes: "padded",
        gaugeLayout: "rectangular",
        doorCards: "ribbed",
        upholstery: 0x504f55,
        bootLining: "carpet",
        spokes: 9,
        rimFinish: "white",
        massKg: 1040,
        acceleration: 3.1,
        maxSpeed: 42,
      },
    ),
    preset(
      "VAZ-2104 · универсал",
      "Long roof, raised tailgate, covered cargo bay and vertical rear lights.",
      2104,
      {
        bodyStyle: "wagon",
        tailLenses: "vertical",
        paint: 0xa12f2f,
        upholstery: 0x383437,
        cloth: true,
        bootLining: "carpet",
        rimFinish: "white",
        massKg: 1040,
        acceleration: 2.5,
        maxSpeed: 39,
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
    return (await import("./preview")).previewVaz(
      decodeVaz2105(source),
      seed,
      level,
      context.geometryQuality,
    );
  },
});
