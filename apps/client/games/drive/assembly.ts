import { assembleOnce } from "../worker-assembly";
import type { Assembly, Result } from "./vehicle.worker";
/** @param request - Selected native automobile fields. @param signal -
 * Reopening the garage immediately releases the single-use assembly worker. */
export async function assemble({ values, geometryQuality }: Assembly, signal: AbortSignal) {
  const data = await assembleOnce<Result>(
    () => new Worker(new URL("./vehicle.worker.ts", import.meta.url), { type: "module" }),
    { values, geometryQuality } satisfies Assembly,
    signal,
    "car and passengers",
  );
  if ("error" in data) throw Error(data.error);
  return data.vehicle;
}
