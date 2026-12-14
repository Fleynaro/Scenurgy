import type { GalleryBuildContext, GalleryBuilder, GalleryValues } from "@scenurgy/asset-sdk";
import {
  buildGalleryProvider,
  galleryArticulation,
  type GalleryFinish,
} from "@scenurgy/asset-sdk/gallery-provider";
import { levels } from "../../shared/carrier-gallery";
import { platedAlloy } from "../../shared/plated-alloy";
import { linkLambda } from "./builder";
import { frame } from "./surfaces";
import { paint, lambdaSymbols, type Finish } from "./identity";
import {
  decodeLambdaParameters,
  lambdaDefaults,
  lambdaFields,
  type LambdaControls,
} from "./parameters";

/** @param p - Paint and lighting settings. @returns Object-space weathering
 * and intrinsic finishes. No sky gradients or ambient light in the base colour. */
export function lambdaFinishes(p: LambdaControls) {
  const wear = p.wear / 100,
    gloss = p.polish / 100;
  const enamel = (rgb: number) => ({
    rgb,
    metallic: 0.19,
    roughness: 0.63 - 0.32 * gloss,
    weathering: wear * 0.63,
    weatheringScale: 18,
    clearFinish: gloss * 0.48,
  });
  const lamp = { metallic: 0.03, roughness: 0.29 };
  const stocks: Record<Finish, GalleryFinish> = {
    grey: enamel(p.grey),
    primer: enamel(p.primer),
    ivory: enamel(p.ivory),
    gold: enamel(p.gold),
    sand: enamel(p.sand),
    metal: { ...platedAlloy(0xbeb5a9, gloss, wear * 0.5), weatheringScale: 20 },
    dark: { ...platedAlloy(0x716b67, gloss, wear * 0.5), weatheringScale: 20, metallic: 0.55 },
    shadow: { rgb: 0x1d2024, roughness: 0.57, metallic: 0.18 },
    glass: {
      rgb: p.glassColor,
      opacity: p.opacity / 100,
      roughness: 0.104,
      metallic: 0.135,
      clearFinish: 0.92,
    },
    seat: { rgb: p.seatColor, roughness: 0.88 },
    drive: { ...lamp, rgb: p.exhaust ? p.glowColor : 0x262029, emission: p.exhaust * 0.037 },
    red: { ...lamp, rgb: 0xff3323, emission: p.instruments * 0.016 },
    amber: { ...lamp, rgb: 0xffbd43, emission: p.instruments * 0.02 },
    ice: { ...lamp, rgb: 0xc3ecff, emission: p.lights * 0.019 },
  };
  return Object.fromEntries(Object.entries(stocks).map(([k, v]) => [paint(k as Finish), v]));
}
/** @returns Independent vocabulary for local display and ABI validation. */
export async function lambdaInspectionManifest() {
  const { starWarsManifest } = await import("../../../worker-assets");
  return {
    ...starWarsManifest,
    version: "1.18.0-lambda.2",
    symbols: [...starWarsManifest.symbols, ...lambdaSymbols],
  };
}
/** @param name - Caption. @param description - Intent. @param patch - Composable control values.
 * @returns Editable assignments; the generator never switches on a preset. */
const preset = (name: string, description: string, patch: Partial<LambdaControls>) => ({
  name,
  description,
  values: { ...lambdaDefaults, ...patch, lod: "near" },
});
export const lambdaGallery = {
  id: "lambda",
  name: "Lambda-class T-4a Shuttle",
  category: "Vehicles",
  featured: true,
  description:
    "Tall dorsal fin, folding side wings, a forward stair, flight deck and passenger cabin.",
  tags: ["Star Wars", "Lambda", "T-4a", "Imperial Shuttle", "Starship"],
  fields: [
    ...lambdaFields,
    {
      key: "lod",
      kind: "select",
      label: "Geometry detail",
      group: "Representation",
      options: levels,
    },
  ],
  presets: [
    preset("T-4a · Flight", "Ventral wings deployed, feet and stair stowed.", {}),
    preset("Receiving party", "Triple fins above the landing deck, front stair extended.", {
      gear: true,
      fold: 100,
      ramp: 100,
      exhaust: 0,
    }),
    preset("Departure", "Transition pose, partly retracted stair and rotating wings.", {
      fold: 52,
      ramp: 41,
      exhaust: 39,
    }),
    preset("Diplomatic service", "Polished panels and light seating with a wide central aisle.", {
      gear: true,
      fold: 100,
      ramp: 100,
      passengers: 4,
      spacing: 2.36,
      auxiliary: 1,
      seatColor: 0x763738,
      sand: 0xcfbca0,
      grey: 0x99aabd,
      polish: 78,
      wear: 7,
      exhaust: 0,
    }),
    preset("Fleet logistics", "Empty bay, shorter dorsal, worn pale paint and utility plates.", {
      passengers: 0,
      racks: 5,
      wear: 86,
      finHeight: 13.9,
      wingLength: 11.8,
      primer: 0x645e54,
      ivory: 0xc2baa8,
      grey: 0xb3a99a,
      auxiliary: 0,
    }),
    preset("Long-range silhouette", "Long swept fins and no internal fittings.", {
      interior: false,
      nose: 3.55,
      finHeight: 18,
      finSweep: 6.6,
      wingLength: 14.5,
      panels: false,
      glowColor: 0xbef7ff,
    }),
  ],
  build: buildLambda,
  buildGeometry(values, { geometryQuality }) {
    return buildLambda(values, { geometryQuality });
  },
} satisfies GalleryBuilder;

/** The selected detail changes only the Projected Near surfaces, never the construction recipe. */
async function buildLambda(values: GalleryValues, context?: GalleryBuildContext) {
  const { lod = "near", ...controls } = values,
    p = decodeLambdaParameters(controls);
  const d = frame(p);
  const motion = galleryArticulation([
    {
      id: "wing-fold",
      label: "Fold both wings",
      initial: p.fold / 100,
      durationTicks: 156,
      motions: ([-1, 1] as const).map((side) => ({
        root: side < 0 ? "port.arm" : "starboard.arm",
        kind: "hinge",
        pivot: d.pivot(side),
        axis: [0, 0, -side],
        radians: ((p.cant - (180 - p.spread)) * Math.PI) / 180,
      })),
    },
  ]);
  return motion.publish(
    await buildGalleryProvider(
      await lambdaInspectionManifest(),
      linkLambda,
      p,
      levels.findIndex((l) => l.value === lod),
      31,
      lambdaFinishes(p),
      { min: [-25, -16, -14], max: [25, 25, 14] },
      "standard",
      (construction) => {
        motion.capture(construction);
      },
      context?.geometryQuality,
    ),
  );
}
