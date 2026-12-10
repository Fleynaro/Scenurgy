import { ComputePool } from "./compute-pool";

/**
 * Create the client compute owner without starting a worker. The first request
 * starts a dedicated realm and subsequent jobs share it until disposal or loss.
 *
 * @returns Lazy compute pool for the owning entry point.
 */
export function createBrowserComputePool(): ComputePool {
  return new ComputePool(() => {
    const worker = new Worker(new URL("./compute.worker.ts", import.meta.url), { type: "module" });
    return {
      listen: (receive, fail) => {
        // Browser Worker replies are asynchronous tasks, never callbacks
        // reentering the pool's dispatch operation.
        worker.addEventListener("message", (event: MessageEvent<unknown>) => {
          receive(event.data);
        });
        worker.addEventListener("messageerror", fail);
        worker.addEventListener("error", fail);
      },
      send: (command, transfer) => {
        worker.postMessage(command, [...transfer]);
      },
      dispose: () => {
        worker.terminate();
      },
    };
  });
}
