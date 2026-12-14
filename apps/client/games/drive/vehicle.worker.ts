import { transfer } from "../worker-assembly";
import { buildDriveVehicle, type DriveVehicle } from "./vehicle";
import type { DriveRequest } from "../launch";

export type Assembly = Pick<DriveRequest, "values" | "geometryQuality" | "model" | "passengers"> & {
  readonly boarding?: boolean;
};
export type Result = { vehicle: DriveVehicle } | { error: string };

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async ({ data }: MessageEvent<Assembly>) => {
  try {
    const vehicle = await buildDriveVehicle(
      data.values,
      data.geometryQuality,
      data.passengers,
      data.model,
      data.boarding,
    );
    scope.postMessage({ vehicle } satisfies Result, transfer(vehicle));
  } catch (e) {
    scope.postMessage({
      error: e instanceof Error ? e.message : "Vehicle build failed.",
    } satisfies Result);
  }
};
