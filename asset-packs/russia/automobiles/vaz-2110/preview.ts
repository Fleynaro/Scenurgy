import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { equipCar, roadPalette } from "../live";
import { stockSymbols } from "../provider";
import { platform } from "./assembly";
import { linkVaz2110, tenSymbols } from "./index";
import type { TenParameters } from "./parameters";
import { bumperDepth } from "./survey";

/** @param p - Complete native request. @param seed - Registration serial.
 * @param level - Geometry distance. @param quality - Curve budget at that distance.
 * @returns Live car, including the same seat sockets, lamp surfaces, steering
 * and collision ownership as Models. Weight motor torque, not brake effort. */
export async function previewVaz2110(
  p: TenParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const frame = platform(p, seed);
  const pack = { namespace: "russia", version: "1.0.0", symbols: [...tenSymbols, ...stockSymbols] };
  const model = await buildGalleryProvider(
    pack,
    linkVaz2110,
    p,
    level,
    seed,
    roadPalette(p, frame),
    undefined,
    "assembly",
    undefined,
    quality,
  );
  const live = equipCar(model, frame, p, frame.d.nose + bumperDepth);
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
