import type { GalleryPreset } from "@scenurgy/asset-sdk";
import { vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeVaz2110, tenFields, type TenParameters } from "./parameters";

/** @param name - Example caption only. @param description - Construction notes.
 * @param seed - Registration serial. @param values - Partial deviations from stock.
 * @returns A complete assignment with independent editable controls. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<TenParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeVaz2110(values), seed, lod: "near" } };
}

// A badge in the selector is never consumed by geometry. A wagon can use
// the coupe's lamps and wheels without changing its axle layout or hatch.
export default vehicleCard({
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 4,
    aspect: 384 / 216,
  },
  id: "vaz-2110",
  name: "VAZ-2110 / 2111 / 2112 · Десятое семейство",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Front-drive Lada 110 family with swept quarter lights, separate boot or roof-hinged fifth door, transverse engine and a configurable driving compartment.",
  tags: [
    "Россия",
    "Russia",
    "Lada",
    "110",
    "111",
    "112",
    "ВАЗ-2110",
    "ВАЗ-2111",
    "ВАЗ-2112",
    "VAZ-2110",
    "VAZ-2111",
    "VAZ-2112",
    "Десятка",
    "Одиннадцатая",
    "Двенашка",
    "Sedan",
    "Wagon",
    "Hatchback",
    "Car",
    "Automobiles",
  ],
  fields: [
    ...tenFields,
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
      "2110 · серебристый седан",
      "Narrow inlet and flush block lamps, black waist strips and cloth upholstery.",
      2110,
      {},
    ),
    preset(
      "2111 · универсал",
      "Long rear quarter, roof rails, fifth-door wiper, covered cargo and a tool roll.",
      2111,
      {
        bodyStyle: "wagon",
        paint: 0xe0e2e0,
        roofGear: "rails",
        rearWiper: true,
        toolkit: true,
        massKg: 1080,
        acceleration: 3.1,
        maxSpeed: 45,
      },
    ),
    preset(
      "2112 · хэтчбек",
      "Short rear overhang, sloping rear glass and wing on the moving hatch.",
      2112,
      {
        bodyStyle: "hatchback",
        paint: 0x738eac,
        spoiler: "wing",
        rearWiper: true,
        handles: "pull",
        rimStyle: "split",
        rimFinish: "alloy",
        massKg: 1060,
        maxSpeed: 49,
        acceleration: 3.8,
      },
    ),
    preset(
      "2110 · 16V",
      "Raised rear wing, polished alloys and a multi-valve engine cover.",
      21103,
      {
        paint: 0xadb4ba,
        spoiler: "wing",
        spoilerHeight: 34,
        waistStrip: "none",
        rimStyle: "star",
        spokes: 6,
        headlamps: "projector",
        fogLights: true,
        engineCover: "black",
        acceleration: 3.9,
        maxSpeed: 51,
      },
    ),
    preset(
      "2110 · проект купе",
      "Two doors, half-black canopy, sunroof, four round optics and five-spoke wheels.",
      21106,
      {
        sideDoors: "two",
        paint: 0x713461,
        livery: "roof",
        secondary: 0x19171d,
        roof: "sunroof",
        waistStrip: "none",
        headlamps: "twinRound",
        bonnetGrille: "mesh",
        hoodDetail: "vents",
        rimStyle: "star",
        spokes: 5,
        rimInches: 16,
        tyreWidth: 195,
        ride: -30,
        steeringSpokes: "sport",
        strutBrace: true,
        intake: "sport",
        acceleration: 4.5,
        brakes: "sport",
        grip: 1.05,
      },
    ),
    preset(
      "2111 · дачный",
      "Raised suspension, steel wheels, faded enamel and a spare in the load bed.",
      21114,
      {
        bodyStyle: "wagon",
        paint: 0x42655e,
        roofGear: "rack",
        waistStrip: "none",
        weathering: 0.54,
        ride: 25,
        mudFlaps: true,
        tread: "trail",
        spareWheel: true,
        parcelShelf: false,
        bootMat: true,
        toolkit: true,
        rearWiper: true,
        massKg: 1160,
        acceleration: 2.9,
        indicators: "amber",
      },
    ),
    preset(
      "2112 · GT",
      "Lowered hatch with a deep lip, contrasting dashboard and split exhaust.",
      21124,
      {
        bodyStyle: "hatchback",
        paint: 0x941d29,
        secondary: 0x383842,
        spoiler: "lip",
        headlamps: "projector",
        splitter: true,
        hoodDetail: "powerBulge",
        sideSkirts: "carbon",
        bonnetGrille: "fins",
        rimStyle: "split",
        rimFinish: "graphite",
        rimInches: 16,
        ride: -35,
        tyreWidth: 195,
        brakes: "sport",
        gaugeLayout: "white",
        steeringSpokes: "sport",
        dashInlay: "contrast",
        exhaust: "dual",
        ignitionLeads: "contrast",
        acceleration: 4.8,
      },
    ),
    preset(
      "2110 · такси",
      "Contrast trim, four doors, front fog lamps and an unlined load well.",
      42110,
      {
        paint: 0xe3ad34,
        secondary: 0x333232,
        bumperTrim: "contrast",
        weathering: 0.32,
        tint: 15,
        trim: "chrome",
        bootLining: "bare",
        bootMat: true,
        headlamps: "block",
        fogLights: true,
        upholstery: 0x33363d,
        seatPattern: "check",
        massKg: 1100,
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
    return (await import("./preview")).previewVaz2110(
      decodeVaz2110(source),
      seed,
      level,
      context.geometryQuality,
    );
  },
});
