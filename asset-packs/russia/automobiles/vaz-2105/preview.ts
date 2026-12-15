import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { roadPalette, equipCar } from "../live";
import { platform } from "./assembly";
import { linkVaz2105, vazSymbols } from "./index";
import type { VazParameters } from "./parameters";
export const vazPalette = (p: VazParameters) => roadPalette(p, platform(p, 0));

/** @param p - Complete parameters. @param seed - Registration.
 * @param level - Distance schedule. @param quality - Independent curve budget.
 * @returns A verified SDK projection and data-only live drive parameters. */
export async function previewVaz(
  p: VazParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const frame = platform(p, seed);
  const model = await buildGalleryProvider(
    { namespace: "russia", version: "1.0.0", ...{ symbols: vazSymbols } },
    linkVaz2105,
    p,
    level,
    seed,
    roadPalette(p, frame),
    undefined,
    "assembly",
    undefined,
    quality,
  );
  return equipCar(model, frame, p, 2.0725);
}
