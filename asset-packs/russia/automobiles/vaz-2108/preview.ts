import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { roadPalette, equipCar } from "../live";
import { platform } from "./assembly";
import { linkVaz2108, samaraSymbols } from "./index";
import { stockSymbols } from "../provider";
import type { SamaraParameters } from "./parameters";

/** @param p - Complete parameters. @param seed - Registration.
 * @param level - Distance schedule. @param quality - Independent curve budget.
 * @returns The same four suspension ports as the pictured car. A transaxle
 * sends propulsion to the front hubs only; brakes stay on both axles. */
export async function previewSamara(
  p: SamaraParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const frame = platform(p, seed);
  const model = await buildGalleryProvider(
    { namespace: "russia", version: "1.0.0", ...{ symbols: [...samaraSymbols, ...stockSymbols] } },
    linkVaz2108,
    p,
    level,
    seed,
    roadPalette(p, frame),
    undefined,
    "assembly",
    undefined,
    quality,
  );
  const live = equipCar(model, frame, p, 2.003);
  return {
    ...live,
    chassis: {
      ...live.chassis,
      wheels: live.chassis.wheels.map((w) => ({
        ...w,
        driveShare: w.z === frame.d.front ? 0.5 : 0,
      })),
    },
  };
}
