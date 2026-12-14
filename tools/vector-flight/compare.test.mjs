import { test } from "node:test";
import { strict as assert } from "node:assert";
import { compare } from "./compare.mjs";

function flight(warm, increase = 0) {
  return {
    mode: "buffered",
    warm,
    renderer: "Test GPU",
    before: { page: "-1:0", eye: "0,2,0" },
    copied: { width: 90, height: 60, epoch: 3, eye: "20,2,0" },
    pngSha256: "proof",
    rows: [
      { event: "start", at: 1, used: 100 },
      { event: "request", at: 2, epoch: 2, x: 1, z: 0 },
      { event: "commit", at: 3, epoch: 2, triangles: 31 },
      { event: "render", at: 4, epoch: 2, eye: "10,2,0" },
      { event: "blit", at: 5, epoch: 2 },
      { event: "request", at: 6, epoch: 3, x: 2, z: 0 },
      { event: "heap", at: 7, used: 250 + increase },
      { event: "commit", at: 8, epoch: 3, triangles: 30 },
      { event: "render", at: 9, epoch: 3, eye: "20,2,0" },
      { event: "blit", at: 11 + increase, epoch: 3 },
      { event: "stop", at: 12 + increase, used: 200 },
    ],
  };
}

test("compares equal workload, reports window waits and observed memory separately", () => {
  const result = compare(flight(false), flight(true, 5));
  assert.equal(result.comparable, true);
  assert.equal(result.delta.firstCopyMs, 0);
  assert.equal(result.delta.secondCopyMs, 5);
  assert.equal(result.delta.secondRequestMs, 5);
  assert.equal(result.delta.peakHeapBytes, 5);
  assert.equal(result.delta.secondPacketMs, null);
});
test("does not label mismatched imagery or incomplete runs as perf gains", () => {
  assert.equal(compare(flight(false), { ...flight(true), pngSha256: "other" }).comparable, false);
  const changed = flight(true);
  changed.rows[7].triangles += 1;
  assert.equal(compare(flight(false), changed).comparable, false);
  const broken = flight(true);
  broken.rows.splice(-2, 1);
  assert.throws(() => compare(flight(false), broken), /two copied replacement windows/);
});
