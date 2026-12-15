import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { fileURLToPath } from "node:url";

const round = (v) => Math.round(v * 10) / 10;
const gl = ["bufferData", "texImage2D", "compileShader", "linkProgram"];
const fields = [
  "materials",
  "sceneEntries",
  "constructorMs",
  "setup",
  "slowSetup",
  "slowConstructor",
];
const delta = (a, b, list) => Object.fromEntries(list.map((k) => [k, round(b[k] - a[k])]));
const interval = (a, b) => round(b.at - a.at);
const stats = (v) => {
  const s = v.toSorted((a, b) => a - b);
  if (!s.length || !s.every(Number.isFinite)) throw Error("Missing or invalid samples");
  const p = (q) => round(s[Math.ceil(q * s.length) - 1]);
  return { n: s.length, p50: p(0.5), p95: p(0.95), max: p(1) };
};

/** Reduce one run. Reject incompleteness rather than shortening a route.
 * @param run - Browser trace. @param memory - Synchronous process-tree peak. */
export function summarize(run, memory) {
  const { scenario, rows, variant, before, errors, renderer, chromium, png, startup } = run;
  const start = rows.find((r) => r.name === "start");
  const committed = rows.filter((r) => r.name === "commit").slice(0, scenario.count);
  if (errors.length || !start || committed.length !== scenario.count)
    throw Error("Unexpected errors or missing commits");
  if (
    memory.complete !== true ||
    !memory.samples ||
    !memory.peakBrowserTreePssBytes ||
    !memory.processCountAtPeak
  )
    throw Error("Missing process samples");
  const roles = Object.entries(memory.rolesAtTreePeak);
  if (
    roles.reduce((sum, [, r]) => sum + r.bytes, 0) !== memory.peakBrowserTreePssBytes ||
    roles.reduce((sum, [, r]) => sum + r.count, 0) !== memory.processCountAtPeak
  )
    throw Error("Incomplete PSS tree");
  const ticks = rows.filter((r) => r.name === "tick");
  const initial = rows.find((r) => r.name === "initial");
  const identity = ({ page, seed, focus, bytes, workers, triangles, classes, yards, hash }) => ({
    page,
    seed,
    focus,
    bytes,
    workers,
    triangles,
    classes,
    yards,
    hash,
  });
  const common = {
    scenario,
    renderer,
    chromium,
    processes: Object.fromEntries(roles.map(([k, r]) => [k, r.count])),
    start: [before.page, before.eye, before.look, before.width, before.height],
    windows: [identity(initial)],
    fenceViews: [],
    fixedView: [run.last, run.width, run.height, png],
  };
  const samples = [];
  let prior = start;
  for (const commit of committed) {
    const get = (name) => {
      const match = rows.find((r) => r.name === name && r.epoch === commit.epoch);
      if (!match) throw Error("Missing " + name + " in " + commit.epoch);
      return match;
    };
    const [packet, uploaded, warm, prepared, render, gpu] = [
      "packet",
      "uploaded",
      "warm",
      "prepared",
      "render",
      "gpu",
    ].map(get);
    const ordered = [packet, uploaded, warm, prepared, commit, render, gpu];
    if (ordered.some((r, i) => i && r.at < ordered[i - 1].at)) throw Error("Invalid stage order");
    common.windows.push(identity(commit));
    common.fenceViews.push(render.eye);
    // An update's dt ENDS at the sample, so the first constrained
    // update's dt includes movement before the guard. It can be several
    // seconds long under software rendering. Start charging at the first
    // observed clip instead, and close at the first unblocked sample or
    // the actual lease swap, never the subsequent fence notification.
    let clipped = 0;
    let since;
    let firstClipTick = 0;
    let episodes = 0;
    for (const t of ticks) {
      if (t.at <= prior.at || t.at > commit.at) continue;
      if (t.blocked && since === undefined) {
        since = t.at;
        if (!episodes++) firstClipTick = t.dt;
      } else if (!t.blocked && since !== undefined) {
        clipped += t.at - since;
        since = undefined;
      }
    }
    if (since !== undefined) clipped += commit.at - since;
    prior = render;
    samples.push({
      epoch: commit.epoch,
      wall: round(packet.wallMs),
      aggregateWorker: round(packet.workerMs),
      hits: packet.cacheHits,
      allocate: interval(packet, uploaded),
      drain: interval(uploaded, warm),
      warm: interval(warm, prepared),
      stage: interval(packet, prepared),
      pump: round(commit.workMs),
      slices: commit.slices,
      peakSlice: round(commit.longestMs),
      overlapBytes: commit.overlapBytes,
      preview: commit.facades ?? 0,
      signature: round(commit.inspectMs),
      activate: interval(prepared, commit),
      submit: interval(commit, render),
      gpuTail: interval(render, gpu),
      packetToSubmit: interval(packet, render),
      packetToGpu: interval(packet, gpu),
      fromStart: interval(start, gpu),
      clipped: round(clipped),
      firstClipTick: round(firstClipTick),
      episodes,
      ...delta(packet, uploaded, fields),
      glUpload: delta(packet, uploaded, gl),
      glWarm: delta(uploaded, prepared, gl),
      glActivation: delta(prepared, render, gl),
    });
  }
  if (common.windows.at(-1).page.join(":") !== run.last) throw Error("View changed after flight");
  const heap = rows.map((r) => r.used).filter((v) => Number.isFinite(v) && v > 0);
  if (!heap.length) throw Error("Missing heap samples");
  return {
    variant,
    common,
    summary: {
      startup,
      initial: {
        workerRequest: round(initial.wallMs),
        setup: round(initial.setup),
        constructorMs: round(initial.constructorMs),
        materials: initial.materials,
      },
      flight: samples.at(-1).fromStart,
      pssMiB: round(memory.peakBrowserTreePssBytes / 2 ** 20),
      heapMiB: round(Math.max(...heap) / 2 ** 20),
      rolesAtPeakMiB: Object.fromEntries(
        roles.map(([role, r]) => [role, round(r.bytes / 2 ** 20)]),
      ),
      processes: memory.processCountAtPeak,
      pssSamples: memory.samples,
      hostLoad1m: memory.hostLoad1m,
      tick: stats(ticks.map((t) => t.dt)),
      ...Object.fromEntries(
        ["wall", "stage", "packetToSubmit", "packetToGpu", "clipped"].map((key) => [
          key,
          stats(samples.map((s) => s[key])),
        ]),
      ),
      totals: Object.fromEntries(
        ["allocate", "stage", "pump", "clipped", ...fields].map((key) => [
          key,
          round(samples.reduce((sum, s) => sum + s[key], 0)),
        ]),
      ),
    },
    samples,
  };
}

/** @param folder - A probe's new, immutable output directory. */
function read(folder) {
  const json = (name) => JSON.parse(readFileSync(folder + "/" + name + ".json", "utf8"));
  const run = json("flight");
  const sha = createHash("sha256")
    .update(readFileSync(folder + "/end.png"))
    .digest("hex");
  if (run.png !== sha) throw Error("Fixed pose image does not match");
  const report = summarize(run, json("process-pss"));
  const bundle = readFileSync(folder + "/sha", "utf8")
    .trim()
    .split(/\r?\n/)
    .map((line) => line.split(/\s/)[0]);
  if (bundle.length !== 2 || !bundle.every((h) => /^[a-f0-9]{64}$/.test(h)))
    throw Error("Expected editor and worker bundle hashes");
  report.common.bundle = bundle;
  return report;
}

/** @param a - Control. @param b - Treatment. Refuse silent differences. */
export function compare(a, b) {
  if (a.variant !== "A" || b.variant !== "B") throw Error("Expected control then candidate");
  const differences = Object.keys(a.common).filter(
    (k) => !isDeepStrictEqual(a.common[k], b.common[k]),
  );
  return {
    comparable: !differences.length,
    differences,
    common: a.common,
    ...(differences.length ? { other: b.common } : {}),
    runs: [a, b].map(({ variant, summary, samples }) => ({ variant, summary, samples })),
  };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const runs = process.argv.slice(2).map(read);
  if (runs.length !== 1 && runs.length !== 2)
    throw Error("Expected a single run or two runs A then B");
  const result = runs.length === 1 ? runs[0] : compare(...runs);
  console.log(JSON.stringify(result, null, 2));
  if (result.comparable === false) process.exitCode = 1;
}
