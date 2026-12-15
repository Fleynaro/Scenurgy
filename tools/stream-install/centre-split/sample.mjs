// V8 sampling of a worker with the original dispatch/response cadence.
// Local session only; no inspector server. No benchmark wall time in this pass.
import { parentPort } from "node:worker_threads";
import { Session } from "node:inspector";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

const session = new Session();
session.connect();
const call = (name, params = {}) =>
  new Promise((resolve, reject) => {
    session.post(name, params, (error, result) => (error ? reject(error) : resolve(result)));
  });
await call("Profiler.enable");
await call("Profiler.setSamplingInterval", { interval: 500 });
let begin, epoch;
globalThis.self = {
  addEventListener(event, fn) {
    if (event !== "message") throw Error("Unexpected event");
    parentPort.on("message", async (data) => {
      if (!data.input?.crop && data.kind === "compute.run") {
        epoch = data.input.stamp.epoch;
        await call("Profiler.start");
      }
      begin = performance.now();
      fn({ data });
    });
  },
  async postMessage(value, transfer = []) {
    const posted = performance.now();
    if (epoch) {
      const { profile } = await call("Profiler.stop");
      writeFileSync(
        join(process.env.CENTRE_PROFILE_DIR, epoch + ".cpuprofile"),
        JSON.stringify(profile),
      );
      epoch = undefined;
    }
    parentPort.postMessage({ value, begin, posted }, transfer);
  },
};
await import("../../apps/client/generation/generation.worker.ts");
