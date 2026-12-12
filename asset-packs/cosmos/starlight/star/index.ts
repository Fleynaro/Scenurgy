import type { GalleryBuilder, GalleryModel, GalleryValues } from "@scenurgy/asset-sdk";
import {
  GRAVITATIONAL_CONSTANT,
  SOLAR_MASS_KG,
  SOLAR_RADIUS_M,
  blackbodyLuminositySolar,
  wienPeakMetres,
} from "../../physics";
import { controls } from "../controls";
import { rotation } from "../light";
import { photosphere } from "./photosphere";
import { prominences } from "./prominences";

/** Physical quantities describe the reference sphere. They deliberately do not
 * force a main-sequence mass/radius law onto white dwarfs or evolved stars. */
const star = controls({
  massSolar: ["Reference star", "Mass", 0.08, 150, 0.001, 1, "M☉"],
  radiusSolar: [
    "Reference star",
    "Photosphere radius",
    0.001,
    2000,
    0.001,
    1,
    "R☉",
    "Physical reference; equator is one radius in the viewer.",
  ],
  effectiveTemperatureK: ["Reference star", "Effective temperature", 1600, 60000, 1, 5772, "K"],
  inclinationDeg: ["Spin", "Axis tilt", -180, 180, 0.1, 7.3, "°"],
  azimuthDeg: ["Spin", "Position angle", -180, 180, 0.1, 0, "°"],
  flattening: [
    "Spin",
    "Polar flattening",
    0,
    0.35,
    0.001,
    0,
    undefined,
    "One minus the polar to equatorial radius ratio.",
  ],
  gravityDarkening: [
    "Spin",
    "Equatorial cooling",
    0,
    0.25,
    0.001,
    0,
    undefined,
    "Artistic fractional temperature contrast, independent of oblateness.",
  ],
  segments: ["Representation", "Equatorial segments", 64, 240, 8, 192],
  granulation: ["Convection", "Granule contrast", 0, 1, 0.01, 0.82],
  granulationScale: ["Convection", "Granule frequency", 2, 64, 1, 40, "cycles / radius"],
  supergranulation: ["Convection", "Large cell contrast", 0, 1, 0.01, 0.39],
  spotCoverage: [
    "Magnetism",
    "Nominal spot coverage",
    0,
    0.8,
    0.001,
    0.018,
    undefined,
    "Seeded Gaussian regions overlap; the painted area is measured separately.",
  ],
  spotTemperatureRatio: ["Magnetism", "Umbra temperature ratio", 0.35, 1, 0.01, 0.61],
  magneticComplexity: ["Magnetism", "Magnetic complexity", 0, 1, 0.01, 0.77],
  faculaBrightness: ["Magnetism", "Bright faculae", 0, 1, 0.01, 0.48],
  prominenceCount: ["Loops", "Flux arches", 0, 96, 1, 26],
  prominenceHeight: ["Loops", "Maximum loop height", 0.01, 0.65, 0.001, 0.108, "radii"],
  prominenceSpanDeg: ["Loops", "Footpoint separation", 1, 40, 0.1, 8, "°"],
  filamentRadius: ["Loops", "Filament width radius", 0.0005, 0.006, 0.0001, 0.0021, "radii"],
  coronaExtent: ["Corona", "Halo extent", 0.01, 0.45, 0.01, 0.13, "radii"],
  coronaBrightness: ["Corona", "Halo strength", 0, 1, 0.01, 0.43],
  limbDarkening: [
    "Optics",
    "Translucent limb",
    0,
    1,
    0.01,
    0.68,
    undefined,
    "A radial optical-depth approximation, not a camera-facing texture.",
  ],
  solarFilter: [
    "Optics",
    "Amber solar filter",
    0,
    1,
    0.01,
    0.98,
    undefined,
    "Zero for relative blackbody colour; one for false-colour solar imagery.",
  ],
  exposure: ["Optics", "Exposure", -3, 2, 0.1, 0, "EV"],
});
/** All numeric dials are admitted before calling any geometry kernel. */
export type StellarRecipe = ReturnType<typeof star.admit>;

/** A single active star at the origin. Scaling in planetary compositions is
 * a caller decision, never a mutation of the star's solar-unit data. */
export class StarBuilder implements GalleryBuilder {
  /** Stable system-composer key. */ readonly id = "star";
  /** Inspector name. */ readonly name = "Star";
  /** Search summary. */ readonly description =
    "Thermal photosphere, magnetic spots, convective cells, prominences and a translucent corona.";
  /** Catalog grouping. */ readonly category = "Space";
  /** Search words. */ readonly tags = [
    "Sun",
    "star",
    "dwarf",
    "giant",
    "photosphere",
    "corona",
    "plasma",
  ];
  /** Build high-resolution plasma only on demand. */ readonly heavy = true;
  /** Exposed physical, magnetic and display parameters. */ readonly fields = star.fields;
  /** Independent, complete examples ordered for use by the system builder. */
  readonly presets = [
    star.preset(
      "Sun",
      "Solar mass and temperature in an amber observation filter. Set the filter to zero for unfiltered light.",
    ),
    star.preset("Red giant", "Evolved cool giant with broad convective cells.", {
      seed: 5532,
      massSolar: 1.6,
      radiusSolar: 65,
      effectiveTemperatureK: 3450,
      solarFilter: 0.56,
      granulationScale: 5,
      supergranulation: 0.94,
      spotCoverage: 0.06,
      coronaExtent: 0.2,
      prominenceCount: 13,
      prominenceSpanDeg: 17,
      inclinationDeg: -25,
    }),
    star.preset("Blue star", "Hot, rapidly rotating star with a cooler equator.", {
      seed: 109,
      massSolar: 19,
      radiusSolar: 8.2,
      effectiveTemperatureK: 32700,
      solarFilter: 0,
      gravityDarkening: 0.16,
      flattening: 0.138,
      granulation: 0.27,
      supergranulation: 0.23,
      spotCoverage: 0.003,
      prominenceCount: 8,
      coronaBrightness: 0.74,
      inclinationDeg: 36,
    }),
    star.preset("Red dwarf", "Small active star with extensive cool regions and tall loops.", {
      seed: 8989,
      massSolar: 0.14,
      radiusSolar: 0.171,
      effectiveTemperatureK: 2940,
      solarFilter: 0.63,
      spotCoverage: 0.22,
      magneticComplexity: 0.97,
      prominenceCount: 61,
      prominenceHeight: 0.29,
      prominenceSpanDeg: 14,
      filamentRadius: 0.0031,
      coronaExtent: 0.26,
      exposure: 0.3,
    }),
    star.preset("White dwarf", "Compact hot stellar remnant with a quiet photosphere.", {
      seed: 804,
      massSolar: 0.64,
      radiusSolar: 0.012,
      effectiveTemperatureK: 18300,
      solarFilter: 0,
      spotCoverage: 0,
      granulation: 0.06,
      supergranulation: 0.05,
      magneticComplexity: 0,
      faculaBrightness: 0,
      prominenceCount: 0,
      coronaBrightness: 0.18,
      coronaExtent: 0.06,
    }),
    star.preset("Magnetic maximum", "High contrast narrow-band view of a complex active region.", {
      seed: 381,
      spotCoverage: 0.108,
      magneticComplexity: 1,
      prominenceCount: 82,
      prominenceHeight: 0.21,
      prominenceSpanDeg: 19,
      filamentRadius: 0.0037,
      faculaBrightness: 1,
      solarFilter: 1,
    }),
  ];
  /** @param values - Complete, schema-validated settings. @returns Display geometry and
   * separately derived reference quantities. Gravity is GM/R² directly because the
   * planetary gravity helper intentionally excludes giant radii above 10^10 m. */
  build(values: GalleryValues): GalleryModel {
    const v = star.admit(values);
    const axis = rotation(v.inclinationDeg, v.azimuthDeg);
    const { meshes, regions, solidRadius } = photosphere(v, axis);
    const loops = prominences(v, axis, solidRadius);
    if (loops) meshes.push(loops);
    const radiusM = SOLAR_RADIUS_M * v.radiusSolar;
    return {
      presentation: "space",
      meshes,
      facts: {
        lod: v.lod,
        primaryRadius: 1,
        radiusSolar: v.radiusSolar,
        radiusM,
        massSolar: v.massSolar,
        effectiveTemperatureK: v.effectiveTemperatureK,
        luminositySolar: blackbodyLuminositySolar(v.radiusSolar, v.effectiveTemperatureK),
        peakWavelengthNm: wienPeakMetres(v.effectiveTemperatureK) * 1e9,
        surfaceGravityMS2:
          (GRAVITATIONAL_CONSTANT * SOLAR_MASS_KG * v.massSolar) / (radiusM * radiusM),
        activeTriangleFraction: regions,
        visibleArches: loops?.surfaces?.length ?? 0,
        collision: "none · optical plasma",
        scale: "1 display unit per equatorial radius",
      },
    };
  }
}
