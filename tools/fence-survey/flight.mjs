import { fingerprint } from "./hash.mjs";
import { Worker } from "node:worker_threads";
import { loadavg, freemem } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { readFileSync } from "node:fs";
import { VectorGateway } from "../../apps/client/generation/gateway.ts";
import { urbanExamples } from "../../apps/client/generation/urban-examples.ts";

const { map } = urbanExamples.find((v) => v.name === "Hillside homes");
if (map.seed !== 909) throw Error("Wrong city");
const r = (t) => Math.round(t * 100) / 100;
const ms = (x) => (x.user + x.system) / 1000;
const peak = () => process.resourceUsage().maxRSS * 1024;
function snapshot() {
  let pss;
  if (process.platform === "linux") {
    try {
      pss =
        Number(/^Pss:\s+(\d+)/m.exec(readFileSync("/proc/self/smaps_rollup", "utf8"))?.[1]) * 1024;
    } catch {
      /* RSS and high water still available without Linux PSS. */
    }
  }
  return { ...process.memoryUsage(), peak: peak(), pss };
}
let next = 0,
  events = [];
function connect() {
  const slot = next++;
  const worker = new Worker(new URL("./worker.mjs", import.meta.url));
  let record;
  return {
    send(cmd, transfer) {
      record = {
        slot,
        page: cmd.input.stamp.page,
        crop: !!cmd.input.crop,
        sent: performance.now(),
      };
      worker.postMessage(cmd, [...transfer]);
    },
    listen(receive, fail) {
      worker.on("error", (e) => {
        console.error(e);
        fail(e);
      });
      worker.on("message", (msg) => {
        const local = record;
        local.roundTrip = r(performance.now() - local.sent);
        local.instances = msg.output.result.instances.length;
        local.worker = r(msg.output.elapsedMs);
        delete local.sent;
        events.push(local);
        local.beforeDecode = peak();
        receive(msg);
        local.afterDecode = peak();
      });
    },
    dispose() {
      void worker.terminate();
    },
  };
}
const gateway = new VectorGateway(2, connect);
const result = { windows: [], initial: snapshot() };
try {
  for (const [x, z] of [
    [-2, 0],
    [-1, 0],
    [0, 0],
    [0, -1],
    [1, -1],
  ]) {
    events = [];
    const old = process.cpuUsage();
    const frame = await gateway.generate(
      { map, center: { x, z }, lod: 1, radius: 0, hour: 15, horizon: 0 },
      () => {},
    );
    const cpu = ms(process.cpuUsage(old));
    const { bytes, cacheHits, owners, wallMs, workerMs } = frame.stats;
    // No hash, buffer traversal or per-instance work on timed repetitions.
    const entry = {
      page: [x, z],
      bytes,
      instances: frame.instances.length,
      cacheHits,
      owners,
      wallMs: r(wallMs),
      cpuMs: r(cpu),
      workerMs: r(workerMs),
      peakRss: peak(),
      rss: process.memoryUsage.rss(),
      load: r(loadavg()[0]),
      free: freemem(),
      events,
    };
    // Only the separate identity run traverses the final visible stock.
    if (process.env.CHECK_MESHES === "1") {
      const counts = {};
      for (const item of frame.instances) counts[item.classId] = (counts[item.classId] ?? 0) + 1;
      entry.inventory = fingerprint({
        instances: frame.instances.map((i) => fingerprint(i)),
        sky: frame.sky,
        counts,
        bytes,
      });
      entry.counts = counts;
      entry.verifyPeak = peak();
    }
    result.windows.push(entry);
    console.error(
      "Window",
      x,
      z,
      bytes,
      "owners",
      owners,
      "wall",
      r(wallMs),
      "cpu",
      r(cpu),
      "worker",
      r(workerMs),
      "load",
      entry.load,
      "rss",
      entry.peakRss,
    );
  }
  result.warm = snapshot();
  await delay(1500);
  result.idle = snapshot();
  console.log(JSON.stringify(result, null, 2));
} finally {
  gateway.dispose();
}
