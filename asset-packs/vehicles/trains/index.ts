export { planTrain } from "./formation";
export type { Member, TrainRequest, CarSpec, Group } from "./formation";
export { fabricate } from "./fabrication";
export { Car, Pen } from "./mesh";
export { palette } from "./materials";
export { batch } from "./batch";
export { parameters, defaults, fields, key, design, operation, kinds } from "./parameters";
export type { TrainParameters, Kind } from "./parameters";
import { linkAssetProvider } from "@scenurgy/asset-sdk";
import type { InstalledProvider } from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { demand, TrainBuilder, decodeTrainRecipe } from "./builder";
import { operation } from "./parameters";
export { TrainBuilder, decodeTrainRecipe };
export type { Demand, TrainRecipe } from "./builder";
export { trainsManifest } from "./catalog";
/** @param pin - Host-verified edition. @returns A registration whose class
 * and fabrication state stay local to the worker. */
export function linkTrain(pin: PackPin, interactive = false): InstalledProvider {
  return linkAssetProvider({
    pin,
    id: operation,
    params: demand,
    prepared: decodeTrainRecipe,
    create: () => new TrainBuilder(pin.digest, interactive),
  });
}
export { buildConsist, type ResidentCar } from "./consist";
