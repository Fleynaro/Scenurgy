import { parentPort } from "node:worker_threads";
import { openSync, readSync } from "node:fs";
// Read Linux's cumulative run time for just this JS thread. Never charge
// other workers' CPU or wall time spent off-core. This counter can be stale
// until the next scheduler tick. Only use totals over many calls.
const sched = openSync("/proc/thread-self/schedstat", "r");
const scratch = Buffer.alloc(128);
const now = () => {
  const size = readSync(sched, scratch, 0, scratch.length, 0);
  const end = scratch.indexOf(32);
  if (end <= 0 || end >= size) throw Error("Invalid thread CPU clock");
  const ns = Number(scratch.toString("ascii", 0, end));
  if (!Number.isSafeInteger(ns) || ns < 0) throw Error("Invalid scheduler count");
  return Math.floor(ns / 1000);
};
let sample = null,
  classKey = "",
  begin,
  depth = null;
function mark(family, key, us) {
  const row = (sample[family][key] ??= [0, 0]);
  row[0]++;
  row[1] += us;
}
globalThis.sceneProbe = {
  async scope(family, key, fn) {
    if (!sample) return fn();
    const before = now();
    if (family === "native") {
      if (classKey) throw Error("Overlapping native providers invalidate the class context");
      classKey = key;
    }
    try {
      return await fn();
    } finally {
      mark(family, key, now() - before);
      if (family === "native") classKey = "";
    }
  },
  phase(label) {
    if (sample) sample.boundary[label] = now() - sample.from;
  },
  // Only inspect property names on JSON data after admission; no replay,
  // additional stringification or getter evaluation in the diagnostic.
  noteCanonical(value, length) {
    if (!depth) return;
    const has = (k) => value !== null && typeof value === "object" && Object.hasOwn(value, k);
    const kind =
      Array.isArray(value) &&
      Object.getOwnPropertyDescriptor(value, "0")?.value === "scenurgy.recipe.v1"
        ? "digestInput"
        : has("recipeVersion") && has("construction")
          ? has("digest")
            ? "sealed"
            : "unsigned"
          : has("parts") && has("slots") && has("lods")
            ? "construction"
            : "other";
    depth.kind = kind;
    depth.units = length;
  },
  start() {
    if (!sample) return null;
    depth = { parent: depth, sub: 0, from: now() };
    return depth;
  },
  end(tag, marking) {
    if (!marking) return;
    if (marking !== depth) throw Error("Unbalanced observation: " + tag);
    const duration = now() - depth.from;
    const label = (classKey || "(other)") + "/" + tag;
    mark("inside", label, duration);
    mark("exclusive", label, duration - depth.sub);
    if (depth.kind) {
      const key = (classKey || "(other)") + "/" + depth.kind;
      mark("kinds", key, duration - depth.sub);
      sample.units[key] = (sample.units[key] || 0) + depth.units;
    }
    depth = depth.parent;
    if (depth) depth.sub += duration;
  },
  async measure(tag, fn) {
    const marker = this.start();
    try {
      return await fn();
    } finally {
      this.end(tag, marker);
    }
  },
};
globalThis.self = {
  addEventListener(event, fn) {
    if (event !== "message") throw Error(event);
    parentPort.on("message", (data) => {
      sample =
        !data.input?.crop && data.kind === "compute.run"
          ? {
              all: {},
              native: {},
              inside: {},
              exclusive: {},
              kinds: {},
              units: {},
              boundary: {},
              from: now(),
            }
          : null;
      begin = performance.now();
      fn({ data });
    });
  },
  postMessage(value, transfer = []) {
    if (depth) throw Error("Unbalanced stack");
    if (sample) {
      globalThis.sceneProbe.phase("post");
      delete sample.from;
    }
    parentPort.postMessage({ value, begin, posted: performance.now(), cpu: sample }, transfer);
    sample = null;
  },
};
await import("../../apps/client/generation/generation.worker.ts");
