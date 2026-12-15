import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryPreset,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { editable, vehicleCard } from "@scenurgy/vehicles-pack/editable";
import { decodeLadaNiva, nivaFields, type NivaParameters } from "./parameters";

/** @param name - Example. @param description - Coachwork and stance.
 * @param seed - Registration. @param values - Pin overrides.
 * @returns Editable, complete values; no preset name reaches the builder. */
function preset(
  name: string,
  description: string,
  seed: number,
  values: Partial<NivaParameters>,
): GalleryPreset {
  return { name, description, values: { ...decodeLadaNiva(values), seed, lod: "near" } };
}
const niva = vehicleCard({
  id: "lada-niva",
  name: "Lada Niva · Нива 4×4",
  category: "Automobiles",
  featured: true,
  geometryQuality: true,
  description:
    "Three-door 4×4 with two tailgate pressings, a front-hinged bonnet, spare wheel and transfer levers. Adapted from Greg McKechnie’s Lada Niva (CC BY 4.0).",
  tags: ["Russia", "Лада", "ВАЗ-2121", "ВАЗ-21213", "Нива", "4x4", "Car", "Automobiles", "Niva"],
  fields: [
    ...nivaFields,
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
  presetSheet: {
    url: new URL("./thumbnails.jpg", import.meta.url).href,
    columns: 3,
    aspect: 384 / 216,
  },
  presets: [
    preset("Нива 4×4 · Белая", "Low loading lip, vertical lights and silver wheels.", 21213, {
      temperature: "daylight",
    }),
    preset("ВАЗ-2121 · Тайга", "Tall pressed sill and horizontal lamps, tobacco interior.", 1978, {
      tail: "classic",
      paint: 0x536c4c,
      upholstery: 0x744a34,
      headrests: false,
      doorBrightwork: true,
      sill: "chrome",
      grilleFinish: "bright",
      mirrorPair: false,
      radio: false,
      rearWiper: false,
      demister: false,
      spokes: 8,
    }),
    preset("Экспедиция", "Olive, black basket, trail tyres, tools and fog lamps.", 8283, {
      paint: 0x59614a,
      finish: "satin",
      bumperTrim: "black",
      trim: "black",
      rimFinish: "graphite",
      ride: 40,
      tyreWidth: 205,
      tread: "trail",
      diameter: 710,
      rack: "basket",
      toolkit: true,
      fogLights: true,
      grip: 1.05,
    }),
    preset("Гранат", "Metallic red touring conversion with rails.", 179, {
      paint: 0x7b1828,
      finish: "metallic",
      rack: "rails",
      rimStyle: "star",
      rimInches: 17,
      spokes: 5,
      brakes: "sport",
      paintedMirrors: true,
      engineCover: "painted",
      intake: "sport",
      cloth: true,
      upholstery: 0x343437,
      grip: 1.14,
    }),
    preset("Север", "Blue, contrasting bonnet and auxiliary beams.", 1988, {
      tail: "classic",
      paint: 0x3e5976,
      secondary: 0xf0f0ec,
      contrastBonnet: true,
      fogLights: true,
      powered: true,
      temperature: "halogen",
      rimFinish: "white",
      weathering: 0.32,
      doorBrightwork: true,
      toolkit: true,
      intake: "box",
    }),
    preset("Город", "Black trim, painted bumpers, warm cabin.", 4097, {
      paint: 0x767873,
      finish: "metallic",
      bumperTrim: "painted",
      trim: "black",
      paintedMirrors: true,
      sill: "none",
      upholstery: 0xa17750,
      rimStyle: "split",
      rimFinish: "graphite",
      spokes: 6,
      tint: 47,
      engineCover: "black",
      mudFlaps: false,
    }),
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
      throw RangeError("Invalid Niva seed or LOD");
    return (await import("./preview")).previewNiva(
      decodeLadaNiva(settings),
      seed,
      level,
      context.geometryQuality,
    );
  },
});

/** Keep the receiver dishes visible when power is zero. This belongs to
 * the lens design: the correct cold coefficient for an open chrome dish
 * differs from a smoked headlamp. Do not retint the actual powered bulb.
 * @param card - Shared vehicle lighting and fracture output.
 * @returns The Niva-only optical calibration in both gallery entry points. */
function reflectorBowls(card: GalleryBuilder): GalleryBuilder {
  const buildGeometry = async (values: GalleryValues, context: GalleryBuildContext) => {
    const model = await (card.buildGeometry?.(values, context) ?? card.build(values));
    if (!model.emissionControls) return model;
    return {
      ...model,
      emissionControls: model.emissionControls.map((c) => {
        const bank = c.path?.[1];
        if (bank === "instruments") return c;
        const coldReflectance =
          bank === "headlights" ? 0.72 : bank === "reverse" ? 0.8 : bank === "rear" ? 0.49 : 0.61;
        return { ...c, coldReflectance };
      }),
    };
  };
  return {
    ...card,
    buildGeometry,
    build: (values) => buildGeometry(values, { geometryQuality: "standard" }),
  };
}
const [liveNiva] = editable("automobiles", [niva]);
if (!liveNiva) throw Error("Niva requires its editable vehicle card");
export default reflectorBowls(liveNiva);
