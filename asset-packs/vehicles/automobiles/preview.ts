import {
  linkAssetProvider,
  type GalleryGeometryQuality,
  type GalleryValues,
} from "@scenurgy/asset-sdk";
import { buildGalleryProvider } from "@scenurgy/asset-sdk/gallery-provider";
import { decodeAutomobileRecipe, AutomobileBuilder } from "./builder";
import { automobilesManifest } from "./catalog";
import { palette } from "./materials";
import { design, key, operation, parameters } from "./parameters";
import { carRunningGear } from "./running-gear";
import { carMechanisms } from "./service-bays";
import { serviceDefaults, serviceSettings } from "./service-settings";
import { Car } from "./mesh";
import { defaultCabinDetail, interiorTypes, readCabinDetail } from "./cabin-interior";

/** Distinct preview-only semantic vocabulary. Do not add these to the signed
 * v1 World catalog: that lock and every old construction remain untouched. */
export const serviceTypes = [
  "BonnetSurround",
  "BootSurround",
  "EngineBay",
  "PanelHinge",
  "CargoWell",
  "EngineBlock",
  "ElectricDriveUnit",
  "PowerInverter",
  "EngineCover",
  "EngineManifold",
  "VehicleRadiator",
  "VehicleBattery",
  "CoolantReservoir",
  "PowerHarness",
  "CoolantLine",
  "CargoLiner",
  "CargoTieDown",
  "ReverseLamp",
] as const;

/** Resolve a private, baked-closed render recipe once, then publish immutable
 * hinge metadata separately. Preview fields are pinned in this ephemeral
 * catalog hash, not expressed as parameters of the installed World provider. */
export async function buildAutomobilePreview(
  source: GalleryValues,
  level: number,
  seed: number,
  geometryQuality?: GalleryGeometryQuality,
) {
  const preview = { service: serviceSettings(source), cabin: readCabinDetail(source) };
  const p = parameters(
    Object.fromEntries(
      Object.entries(source).filter(
        ([k]) => !Object.hasOwn(serviceDefaults, k) && !Object.hasOwn(defaultCabinDetail, k),
      ),
    ),
  );
  const manifest = {
    ...automobilesManifest,
    symbols: [
      ...automobilesManifest.symbols,
      ...[...serviceTypes, ...interiorTypes].map((label) => ({
        id: key(label),
        kind: "type",
        label,
      })),
    ],
    preview,
  };
  const model = await buildGalleryProvider(
    manifest,
    (pin) =>
      linkAssetProvider({
        pin,
        id: operation,
        params: parameters,
        prepared: decodeAutomobileRecipe,
        create: () => new AutomobileBuilder(pin.digest, preview),
      }),
    { ...p, design },
    level,
    seed,
    palette(p),
    undefined,
    undefined,
    undefined,
    geometryQuality,
  );
  const car = new Car(p, seed, true);
  return carRunningGear({ ...model, mechanisms: carMechanisms(car, model.meshes) }, car);
}
