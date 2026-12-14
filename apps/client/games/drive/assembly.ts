import type { Assembly, Result } from "./vehicle.worker";
import type { DriveVehicle } from "./vehicle";

/** @param request - Selected native automobile fields; never an entire map.
 * @param signal - This visit's lifetime. @returns The exact renderable rig.
 * Reopening the garage while building immediately drops the worker heap. */
export function assemble({ values, geometryQuality }: Assembly, signal: AbortSignal) {
  signal.throwIfAborted();
  return new Promise<DriveVehicle>((resolve, reject) => {
    const worker = new Worker(new URL("./vehicle.worker.ts", import.meta.url), { type: "module" });
    function close() {
      clearTimeout(limit);
      signal.removeEventListener("abort", abort);
      worker.terminate();
    }
    function abort() {
      close();
      reject(new DOMException("Vehicle assembly cancelled.", "AbortError"));
    }
    function failed() {
      close();
      reject(Error("Could not assemble the selected car and passengers."));
    }
    const limit = setTimeout(failed, 45000);
    signal.addEventListener("abort", abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<Result>) => {
      close();
      if ("error" in data) reject(Error(data.error));
      else resolve(data.vehicle);
    };
    worker.onerror = worker.onmessageerror = failed;
    try {
      worker.postMessage({ values, geometryQuality } satisfies Assembly);
    } catch (e) {
      close();
      reject(e instanceof Error ? e : new Error(String(e)));
    }
  });
}
