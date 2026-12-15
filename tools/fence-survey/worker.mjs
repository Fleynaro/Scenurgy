import { parentPort } from "node:worker_threads";
// Bridge the worker messaging API only. The same worker runs the generator,
// full admission scan, transferable clone and channel preparation.
globalThis.self = {
  addEventListener(event, fn) {
    if (event !== "message") throw Error("Unexpected " + event);
    parentPort.on("message", (data) => fn({ data }));
  },
  postMessage(value, transfer = []) {
    parentPort.postMessage(value, transfer);
  },
};
await import("../../apps/client/generation/generation.worker.ts");
