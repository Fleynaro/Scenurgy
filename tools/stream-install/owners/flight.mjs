import { fingerprint } from "./hash.mjs";
import { Worker } from "node:worker_threads";
import { loadavg } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { readFileSync } from "node:fs";
import { strict as assert } from "node:assert";
import { VectorGateway } from "../../apps/client/generation/gateway.ts";
import { urbanExamples } from "../../apps/client/generation/urban-examples.ts";
import { pageKey, windowBounds } from "../../apps/client/generation/window.ts";
import { packetBytes } from "../../apps/client/generation/packet.ts";
const { map } = urbanExamples.find((v) => v.name === "Hillside homes");
assert.equal(map.seed, 909);
const r = (t) => Math.round(t * 100) / 100;
const rss = () => 1024 * process.resourceUsage().maxRSS;
let peakPss = 0,
  samples = 0,
  workers = 0,
  active = 0,
  peakWorkers = 0,
  events = [];
function pss() {
  const value =
    1024 * Number(/^Pss:\s+(\d+)/m.exec(readFileSync("/proc/self/smaps_rollup", "utf8"))[1]);
  samples++;
  peakPss = Math.max(value, peakPss);
  return value;
}
const interval = setInterval(pss, 150);
function connect() {
  const slot = ++workers;
  const worker = new Worker(new URL("./worker.mjs", import.meta.url));
  let record;
  return {
    send(cmd, transfer) {
      assert(cmd.input);
      const { stamp, crop } = cmd.input;
      peakWorkers = Math.max(++active, peakWorkers);
      assert(active <= 2);
      record = { id: cmd.id, slot, stamp, crop, sent: performance.now() };
      worker.postMessage(cmd, [...transfer]);
    },
    listen(receive, fail) {
      worker.on("error", (e) => {
        console.error(e);
        fail(e);
      });
      worker.on("message", ({ value, seen, begin, posted }) => {
        const at = performance.now();
        const it = record;
        active--;
        assert.equal(it.id, value.id);
        assert.deepEqual(it.stamp, value.output.stamp);
        receive(value);
        Object.assign(it, {
          at,
          seen,
          begin,
          posted,
          bytes: packetBytes(value.output),
          dependencies: value.output.result.dependencies.map(pageKey),
          instances: value.output.result.instances.length,
        });
        events.push(it);
      });
    },
    dispose() {
      void worker.terminate();
    },
  };
}
const gateway = new VectorGateway(2, connect);
const data = { seed: 909, node: process.version, initialPss: pss(), windows: [] };
try {
  for (const [x, z] of [
    [-2, 0],
    [-1, 0],
    [0, 0],
    [0, -1],
    [1, -1],
  ]) {
    events = [];
    const center = { x, z };
    const frame = await gateway.generate(
      { map, center, lod: 1, radius: 0, hour: 15, horizon: 0 },
      () => {},
    );
    const { bytes, owners, cacheHits, wallMs, epoch, revision } = frame.stats;
    assert.equal(cacheHits, 0);
    assert.equal(events.length, owners + 1);
    const c = events.find((v) => !v.crop);
    const external = events.filter((v) => v.crop).sort((a, b) => a.id - b.id);
    const keys = external.map((v) => pageKey(v.stamp.page));
    assert.deepEqual(keys, c.dependencies);
    const cover = windowBounds(center, 0);
    for (const e of events) {
      assert.equal(e.stamp.revision, revision);
      assert.equal(e.stamp.epoch, epoch);
      assert.equal(e.stamp.lod, 1);
      if (e.crop) {
        assert.deepEqual(e.crop, cover);
        assert(!e.dependencies.length);
      } else assert.deepEqual(e.stamp.page, center);
    }
    const first = new Map(c.seen.map((v) => [v.key, v]));
    const missing = keys.filter((k) => !first.has(k));
    const extra = [...first.keys()].filter((k) => !keys.includes(k));
    const claims = external.map((v) => {
      const key = pageKey(v.stamp.page);
      const n = first.get(key);
      return {
        key,
        source: n?.source,
        headStart: n ? r(c.posted - n.at) : null,
        at: n ? r(n.at - c.begin) : null,
        actualDispatch: r(v.sent - c.posted),
        slot: v.slot,
        build: r(v.posted - v.begin),
        roundTrip: r(v.at - v.sent),
        bytes: v.bytes,
        instances: v.instances,
      };
    });
    const entry = {
      center,
      cover,
      revision,
      epoch,
      instances: frame.instances.length,
      owners,
      bytes,
      cacheHits,
      wall: r(wallMs),
      central: {
        bytes: c.bytes,
        slot: c.slot,
        service: r(c.posted - c.begin),
        roundTrip: r(c.at - c.sent),
      },
      ownerTail: r(Math.max(...external.map((v) => v.at)) - c.at),
      missing,
      extra,
      claims,
      pss: pss(),
      peakRss: rss(),
      load: r(loadavg()[0]),
    };
    if (process.argv[2].includes("proof")) {
      entry.fingerprint = fingerprint({
        instances: frame.instances.map((i) => fingerprint(i)),
        sky: frame.sky,
        bytes,
      });
    }
    data.windows.push(entry);
    console.error(
      "page",
      x,
      z,
      bytes,
      entry.instances,
      "claims",
      keys.length,
      missing,
      extra,
      "wall",
      r(wallMs),
    );
  }
  await delay(400);
  Object.assign(data, { workers, peakWorkers, peakRss: rss(), warmPss: pss(), peakPss, samples });
  console.log(JSON.stringify(data, null, 2));
} finally {
  clearInterval(interval);
  gateway.dispose();
}
