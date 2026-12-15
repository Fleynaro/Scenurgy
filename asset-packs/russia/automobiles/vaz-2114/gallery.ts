import type { GalleryPreset } from "@scenurgy/asset-sdk";
import { vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeVaz2114, samaraIIFields, type SamaraIIParameters } from "./parameters";

/** @param name - Label only. @param description - Visible deviations.
 * @param seed - Decorative plate. @param values - Independently editable options.
 * @returns A full recipe which can be saved without the preset name. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<SamaraIIParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeVaz2114(values), seed, lod: "near" } };
}
const saloon = {
  bodyStyle: "sedan",
  bumper: "painted",
  rubStrip: "body",
  massKg: 1000,
  paint: 0xc7c8cc,
  wiper: false,
} as const;
export default vehicleCard({
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 4,
    aspect: 384 / 216,
  },
  id: "vaz-2114",
  name: "VAZ-2114 / 2115 · Самара II",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Front-drive Samara II: five-door hatch or four-door saloon with a dropped boot lid, split rear optics and a recessed bumper plate.",
  tags: [
    "Russia",
    "ВАЗ-2114",
    "ВАЗ-2115",
    "VAZ-2114",
    "VAZ-2115",
    "Lada",
    "Samara II",
    "Самара",
    "Четырнадцатая",
    "Пятнашка",
    "Hatchback",
    "Sedan",
    "Car",
    "Automobiles",
  ],
  fields: [
    ...samaraIIFields,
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
      "VAZ-2114 · шампань",
      "Five doors, two-tone bumpers, charcoal mouldings and a short tail foil.",
      2114,
      {},
    ),
    preset(
      "VAZ-2115 · серебристая",
      "Notchback, painted rub strips, high stop lamp and a low registration recess.",
      2115,
      { ...saloon, rainGuards: true, tint: 42, fogLights: true },
    ),
    preset(
      "VAZ-2114 · графит",
      "Lowered, dark glass, five-spoke rims and a body-coloured skirt.",
      2010,
      {
        paint: 0x403b39,
        bumper: "painted",
        rubStrip: "body",
        tint: 74,
        rimStyle: "star",
        rimInches: 16,
        tyreWidth: 195,
        spokes: 5,
        offset: 10,
        ride: -40,
        parcelShelf: "speakers",
        wiper: false,
      },
    ),
    preset(
      "VAZ-2115 · вишня",
      "Red saloon with contrasting trim, slim blade and clear corners.",
      2004,
      {
        ...saloon,
        paint: 0x822534,
        clearSignals: true,
        centreGarnish: "dark",
        trim: "chrome",
        rearWing: "blade",
        rimStyle: "mesh",
        rimInches: 14,
        tripComputer: true,
      },
    ),
    preset(
      "VAZ-2114 · сервис",
      "Workshop car, exposed wheel well, no parcel tray, strut brace and loom.",
      2008,
      {
        paint: 0xb8c3c2,
        parcelShelf: "none",
        toolkit: true,
        spareCover: false,
        strutBrace: true,
        ignitionLeads: "contrast",
        rearWing: "none",
        bootLining: "bare",
        engineCover: "black",
      },
    ),
    preset(
      "VAZ-2115 · дачная",
      "Roof rack, cloth seats, rubber luggage mat and raised suspension.",
      2003,
      {
        ...saloon,
        paint: 0x476455,
        ride: 25,
        roofGear: "rack",
        rubStrip: "black",
        mudFlaps: true,
        bootMat: true,
        toolkit: true,
        weathering: 0.45,
        upholstery: 0x837463,
        seatPattern: "plain",
      },
    ),
    preset(
      "VAZ-2114 · спорт",
      "Sport intake, two-tone rally paint, stiffened front end and close-ratio cornering setup.",
      2013,
      {
        paint: 0xe5ecee,
        secondary: 0xc72b1a,
        livery: "rally",
        strutBrace: true,
        ride: -30,
        offset: 10,
        tyreWidth: 205,
        spokes: 6,
        rimStyle: "split",
        rimFinish: "white",
        rimInches: 16,
        grille: "mesh",
        splitter: true,
        steeringSpokes: "sport",
        bolsters: 85,
        intake: "sport",
        rearWing: "club",
        exhaust: "twin",
        acceleration: 5.2,
        grip: 1.16,
        maxSpeed: 49,
        braking: 9.2,
      },
    ),
    preset(
      "VAZ-2115 · ночная",
      "Deep blue saloon with an open glass roof, warm fog lights and graphite wheels.",
      2011,
      {
        ...saloon,
        paint: 0x203950,
        roof: "sunroof",
        powered: true,
        fogLights: true,
        grille: "bright",
        rimStyle: "turbine",
        rimFinish: "graphite",
        temperature: "halogen",
        plate: false,
        sideSkirts: "carbon",
        exhaust: "dual",
        parcelShelf: "speakers",
      },
    ),
  ],
  async buildGeometry(values, context) {
    const { seed, lod, ...source } = values,
      level = ["near", "mid", "far"].indexOf(String(lod));
    if (
      typeof seed !== "number" ||
      !Number.isInteger(seed) ||
      seed < 1 ||
      seed > 99999 ||
      level < 0
    )
      throw RangeError("Invalid VAZ seed or LOD");
    return (await import("./preview")).previewSamaraII(
      decodeVaz2114(source),
      seed,
      level,
      context.geometryQuality,
    );
  },
});
