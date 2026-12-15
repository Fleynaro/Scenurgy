import test from "node:test";
import assert from "node:assert/strict";
import { compare, summarize } from "./report.mjs";

function flight() {
  const sample = (name, at, epoch = 2, data = {}) => ({
    name,
    at,
    epoch,
    materials: 1,
    sceneEntries: 12,
    constructorMs: 0,
    setup: 0,
    slowSetup: 0,
    slowConstructor: 0,
    bufferData: 0,
    texImage2D: 0,
    compileShader: 0,
    linkProgram: 0,
    ...data,
  });
  return {
    scenario: { count: 1 },
    startup: 20,
    variant: "A",
    before: { page: "-1:0" },
    errors: [],
    last: "0:0",
    png: "test",
    rows: [
      sample("initial", 0, 1, { page: [-1, 0] }),
      sample("start", 1, 0, { used: 123 }),
      sample("packet", 4, 2, { wallMs: 2, workerMs: 3 }),
      sample("uploaded", 5, 2, { materials: 3 }),
      sample("warm", 6),
      sample("tick", 6, 2, { blocked: true, dt: 5 }),
      sample("prepared", 7),
      sample("commit", 8, 2, { page: [0, 0], workMs: 2, longestMs: 1, hash: 42, inspectMs: 0 }),
      sample("render", 9, 2, { eye: [1, 2, 3] }),
      sample("tick", 11, 2, { blocked: true, dt: 5 }),
      sample("gpu", 13),
    ],
  };
}
const memory = {
  complete: true,
  samples: 1,
  peakBrowserTreePssBytes: 24,
  processCountAtPeak: 2,
  rolesAtTreePeak: { renderer: { count: 1, bytes: 18 }, browser: { count: 1, bytes: 6 } },
};
test("uses the GPU completion poll, not render submission or successor clipping", () => {
  const r = summarize(flight(), memory);
  assert.equal(r.summary.packetToGpu.p95, 9);
  assert.equal(r.summary.packetToSubmit.p95, 5);
  assert.equal(r.summary.totals.materials, 2);
  assert.equal(r.summary.clipped.max, 2);
  assert.equal(r.samples[0].firstClipTick, 5);
});
test("refuses a missing fence and mismatched PSS accounting", () => {
  const f = flight();
  f.rows.pop();
  assert.throws(() => summarize(f, memory), /Missing gpu/);
  assert.throws(
    () => summarize(flight(), { ...memory, peakBrowserTreePssBytes: 50 }),
    /Incomplete PSS/,
  );
});
test("fails comparison for any changed inventory, flight pose or final image", () => {
  const a = summarize(flight(), memory);
  const b = summarize({ ...flight(), variant: "B" }, memory);
  assert.equal(compare(a, b).comparable, true);
  a.common.bundle = ["editor A", "worker"];
  b.common.bundle = ["editor B", "worker"];
  b.common.windows[1].hash++;
  b.common.fixedView[3] = "other";
  b.common.fenceViews[0][0]++;
  assert.deepEqual(compare(a, b).differences, ["windows", "fenceViews", "fixedView", "bundle"]);
});

test("only charges actual guard intervals; a long arrival update is not time at the seam", () => {
  const f = flight();
  const index = f.rows.findIndex((r) => r.name === "prepared");
  const blocked = f.rows[index - 1];
  f.rows.splice(index, 0, { ...blocked, at: 6.25, blocked: false }, { ...blocked, at: 6.75 });
  const { samples } = summarize(f, memory);
  assert.equal(samples[0].clipped, 1.5);
  assert.equal(samples[0].episodes, 2);
});
