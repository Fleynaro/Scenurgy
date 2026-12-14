import { assembleOnce } from "../worker-assembly";
import type { Assembly, Result } from "./vehicle.worker";
/** @param request - Selected native road-vehicle fields. @param signal -
 * Reopening the garage immediately releases the single-use assembly worker. */
export async function assemble(request: Assembly, signal: AbortSignal) {
  const data = await assembleOnce<Result>(
    () => new Worker(new URL("./vehicle.worker.ts", import.meta.url), { type: "module" }),
    {
      values: request.values,
      ...(request.boarding && { boarding: true }),
      geometryQuality: request.geometryQuality,
      ...(request.model !== undefined && { model: request.model }),
      ...(request.passengers !== undefined && { passengers: request.passengers }),
    } satisfies Assembly,
    signal,
    "vehicle and passengers",
  );
  if ("error" in data) throw Error(data.error);
  return data.vehicle;
}
