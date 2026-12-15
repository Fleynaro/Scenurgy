import { parentPort } from "node:worker_threads";
let begin;
globalThis.self = {
  addEventListener(event, fn) {
    if (event !== "message") throw Error("Unexpected event");
    parentPort.on("message", (data) => {
      begin = performance.now();
      fn({ data });
    });
  },
  postMessage(value, transfer = []) {
    parentPort.postMessage({ value, begin, posted: performance.now() }, transfer);
  },
};
await import("../../apps/client/generation/generation.worker.ts");
