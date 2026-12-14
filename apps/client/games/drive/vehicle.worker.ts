import { buildDriveVehicle, type DriveVehicle } from "./vehicle";
import type { DriveRequest } from "../launch";

export type Assembly = Pick<DriveRequest, "values" | "geometryQuality">;
export type Result = { vehicle: DriveVehicle } | { error: string };

/** One-shot producer: after delivery no draw, shared atlas or armature
 * needs to remain readable here. Transfer each backing store once even
 * when several occupants share vertex data. Never walk the typed arrays. */
function transfer(value: unknown) {
  const seen = new Set<object>(),
    stores = new Set<ArrayBuffer>();
  function collect(v: unknown) {
    if (!v || typeof v !== "object" || seen.has(v)) return;
    seen.add(v);
    if (ArrayBuffer.isView(v)) {
      if (v.buffer instanceof ArrayBuffer) stores.add(v.buffer);
    } else if (v instanceof ArrayBuffer) stores.add(v);
    else if (v instanceof Map || v instanceof Set) for (const entry of v) collect(entry);
    else for (const entry of Object.values(v)) collect(entry);
  }
  collect(value);
  return [...stores];
}

const scope = self as unknown as DedicatedWorkerGlobalScope;
scope.onmessage = async ({ data }: MessageEvent<Assembly>) => {
  try {
    const vehicle = await buildDriveVehicle(data.values, data.geometryQuality);
    scope.postMessage({ vehicle } satisfies Result, transfer(vehicle));
  } catch (e) {
    scope.postMessage({
      error: e instanceof Error ? e.message : "Vehicle build failed.",
    } satisfies Result);
  }
};
