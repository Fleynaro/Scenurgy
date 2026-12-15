import { parentPort } from "node:worker_threads";
// Retain only the first proven dependency per owned page. No hints are
// dispatched and no messages are added to the timing-critical loop.
let seen = new Map(),
  begin,
  crop;
globalThis.seenOwner = (source, { x, z }) => {
  if (crop) return;
  const key = x + ":" + z;
  if (!seen.has(key)) seen.set(key, { key, source, at: performance.now() });
};
globalThis.self = {
  addEventListener(event, fn) {
    if (event !== "message") throw Error("Unexpected event");
    parentPort.on("message", (data) => {
      begin = performance.now();
      seen.clear();
      crop = !!data.input?.crop;
      fn({ data });
    });
  },
  postMessage(value, transfer = []) {
    const posted = performance.now();
    parentPort.postMessage({ value, seen: [...seen.values()], begin, posted }, transfer);
  },
};
await import("../../apps/client/generation/generation.worker.ts");
