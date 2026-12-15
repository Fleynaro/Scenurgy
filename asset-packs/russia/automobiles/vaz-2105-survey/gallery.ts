import type {
  GalleryPreset,
  GalleryBuilder,
  GalleryValues,
  GalleryBuildContext,
} from "@scenurgy/asset-sdk";
import { editable, vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeVaz2105Survey, surveyFields, type SurveyParameters } from "./parameters";

/** @param name - Example. @param description - Visible changes.
 * @param seed - Plate number. @param values - Differences from factory.
 * @returns Fully editable assignment for either garage or Models. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<SurveyParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeVaz2105Survey(values), seed, lod: "near" } };
}
const survey = vehicleCard({
  id: "vaz-2105-survey",
  name: "VAZ-2105 · Survey",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Separate measured saloon with six hinged panels, detailed service bays and live rear drive. Adapted from matthew0451’s VAZ-2105, CC BY-NC 4.0. Non-commercial use only.",
  tags: [
    "Russia",
    "ВАЗ-2105",
    "Жигули",
    "Пятёрка",
    "Lada",
    "Sedan",
    "Car",
    "Automobiles",
    "Survey",
  ],
  fields: [
    ...surveyFields,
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
    preset("Слоновая кость", "Ivory enamel, dark vinyl and silver wheels.", 2105, {}),
    preset("Балтика", "Indigo with a cream roof, textile interior and a boot mat.", 1985, {
      paint: 0x253b59,
      secondary: 0xf2eddb,
      livery: "roof",
      cloth: true,
      upholstery: 0xb0a18f,
      bootMat: true,
      rimFinish: "white",
      engineCover: "black",
    }),
    preset("Ралли", "Red with graphite trim, contrast bonnet and a tower brace.", 1991, {
      paint: 0xa91c1a,
      secondary: 0x232528,
      contrastBonnet: true,
      ride: -10,
      offset: 8,
      tyreWidth: 195,
      diameter: 585,
      brakes: "sport",
      caliperColor: 0xb61916,
      rimFinish: "graphite",
      trim: "black",
      strutBrace: true,
      acceleration: 4.3,
      grip: 1.12,
    }),
    preset("Дачная", "Worn green enamel, tall springs, one mirror and tools.", 1982, {
      paint: 0x52735f,
      weathering: 0.55,
      ride: 20,
      tyreWidth: 165,
      mirrorPair: false,
      headrests: false,
      upholstery: 0x74412a,
      toolkit: true,
      bootMat: true,
    }),
    preset(
      "Гранат",
      "Burgundy metallic with dark roof, warm running lamps and bronze wheels.",
      1995,
      {
        paint: 0x69182c,
        finish: "metallic",
        livery: "blackout",
        powered: true,
        tint: 44,
        rimFinish: "bronze",
        engineCover: "painted",
        batteryColour: 0x952a1f,
        toolkit: true,
      },
    ),
  ],
  async buildGeometry(values, context) {
    const { seed, lod, ...settings } = values;
    const level = ["near", "mid", "far"].indexOf(String(lod));
    if (
      typeof seed !== "number" ||
      !Number.isInteger(seed) ||
      seed < 1 ||
      seed > 99999 ||
      level < 0
    )
      throw RangeError("Invalid VAZ Survey seed or LOD");
    return (await import("./preview")).previewSurvey(
      decodeVaz2105Survey(settings),
      seed,
      level,
      context.geometryQuality,
    );
  },
});

/** @param base - This provider with the shared fracture and electrical API.
 * @returns A card with high-reflectance chambers under a passive neutral
 * cover. Only the bulb stock glows. Electrical power and colour temperature
 * never recolour the actual exterior glass, including when powered off. */
function optics(base: GalleryBuilder): GalleryBuilder {
  const buildGeometry = async (values: GalleryValues, context: GalleryBuildContext) => {
    const model = await (base.buildGeometry?.(values, context) ?? base.build(values));
    if (!model.emissionControls) return model;
    const emissionControls = model.emissionControls.map((c) => {
      const bank = c.path?.[1];
      if (bank === "instruments") return c;
      const coldReflectance =
        bank === "reverse" ? 0.88 : bank === "headlights" ? 0.59 : bank === "rear" ? 0.43 : 0.57;
      return { ...c, coldReflectance };
    });
    return { ...model, emissionControls };
  };
  return {
    ...base,
    buildGeometry,
    build: (values) => buildGeometry(values, { geometryQuality: "standard" }),
  };
}
export default optics(editable("automobiles", [survey])[0]!);
