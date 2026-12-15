import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import { equipCar, roadPalette } from "../live";
import { localSymbol, stockSymbols } from "../provider";
import { platform, bumperDepth } from "./assembly";
import { linkVaz2114, samaraIISymbols } from "./index";
import type { SamaraIIParameters } from "./parameters";

/** @param p - Validated Samara II assignment. @param seed - Registration.
 * @param level - Representation to build. @param quality - Independent geometry budget.
 * @returns One live chassis, equipped around the same axles as the rendered tyres. */
export async function previewSamaraII(
  p: SamaraIIParameters,
  seed: number,
  level: number,
  quality: GalleryGeometryQuality,
) {
  const car = platform(p, seed),
    palette = roadPalette(p, car),
    vinyl = localSymbol("finish-dash");
  palette[vinyl] = {
    ...palette[vinyl],
    rgb: p.dashboard,
    roughness: 0.69,
    metallic: 0.01,
    stock: "polymer",
  };
  // A white housing still flashes amber. Keep the turn circuit attached
  // to its live stock; adjust only the unpowered lens reflectance.
  if (p.clearSignals && !p.powered) {
    const glass = localSymbol("finish-amber");
    palette[glass] = {
      ...palette[glass],
      rgb: 0xd2d9dc,
      roughness: 0.201,
      metallic: 0.39,
      stock: "polymer",
    };
  }
  const model = await buildGalleryProvider(
    {
      namespace: "russia",
      version: "1.0.0",
      ...{ symbols: [...samaraIISymbols, ...stockSymbols] },
    },
    linkVaz2114,
    p,
    level,
    seed,
    palette,
    undefined,
    "assembly",
    undefined,
    quality,
  );
  const live = equipCar(model, car, p, car.d.nose + bumperDepth);
  return {
    ...live,
    chassis: {
      ...live.chassis,
      wheels: live.chassis.wheels.map((w) => ({ ...w, driveShare: w.z === car.d.front ? 0.5 : 0 })),
    },
  };
}
