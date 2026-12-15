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
      worker.on("message", ({ value, seen, begin, posted, cpu }) => {
        const at = performance.now();
        const it = record;
        if (value.kind === "vector.street") {
          assert.equal(value.id, it.id);
          assert.deepEqual(value.stamp, it.stamp);
          assert(!it.crop && !it.hint);
          it.hint = pageKey(value.owner);
          it.reported = at;
          receive(value);
          return;
        }
        active--;
        assert.equal(it.id, value.id);
        assert.deepEqual(it.stamp, value.output.stamp);
        receive(value);
        Object.assign(it, {
          at,
          cpu,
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
    const before = process.cpuUsage();
    const frame = await gateway.generate(
      { map, center, lod: 1, radius: 0, hour: 15, horizon: 0 },
      () => {},
      () => true,
    );
    const cpu = process.cpuUsage(before);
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
    const early = external.filter((v) => v.sent < c.at);
    if (epoch === 1 || process.argv[2].startsWith("A")) assert(!c.hint && !early.length);
    else {
      assert.equal(early.length, 1);
      assert.equal(keys[0], c.hint);
      assert.equal(pageKey(early[0].stamp.page), c.hint);
      assert.equal(early[0].slot, 2);
    }
    const claims = external.map((v) => {
      const key = pageKey(v.stamp.page);

      return {
        key,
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
      cost: c.cpu,
      central: {
        bytes: c.bytes,
        slot: c.slot,
        service: r(c.posted - c.begin),
        roundTrip: r(c.at - c.sent),
      },
      ownerTail: r(Math.max(c.at, ...external.map((v) => v.at)) - c.at),
      cpu: r((cpu.system + cpu.user) / 1000),
      claims,
      early: c.hint,
      earlyLead: r(c.at - (early[0]?.sent ?? c.at)),
      earlyBytes: early[0]?.bytes ?? 0,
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
      c.hint,
      entry.cpu,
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
