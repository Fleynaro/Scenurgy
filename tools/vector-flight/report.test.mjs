import { test } from "node:test";
import { strict as assert } from "node:assert";
import { summarize } from "./report.mjs";

// Different windows overlap: receiving a successor is not proof that
// the GPU or the visible canvas has finished the previous one.
const sample = (event, at, epoch, data = {}) => ({ event, at, epoch, ...data });
const rows = [
  sample("start", 1),
  sample("request", 2, 4, { x: 0, z: -1 }),
  sample("page", 4, 4, {
    build: 1,
    check: 0.5,
    clone: 0.25,
    channels: 0.25,
    receivedAt: 400,
    sendAt: 399,
    decode: 0.25,
  }),
  sample("packet", 6, 4),
  sample("uploaded", 8, 4, { fresh: 3 }),
  sample("warm", 11, 4),
  sample("prepared", 13, 4),
  sample("commit", 16, 4, { workMs: 3, meshes: 9, triangles: 113 }),
  sample("render", 18, 4, { eye: "10,2,20" }),
  sample("request", 19, 5, { x: 1, z: -1 }),
  sample("packet", 24, 5),
  sample("blit", 27, 4, { ms: 0.5 }),
  sample("retired", 28, 4),
  sample("blit", 31, 4, { ms: 0.2 }),
  sample("stop", 32),
];
test("resolves the first copied frame by epoch and distinguishes incomplete requests", () => {
  const [first, pending] = summarize(rows).handoffs;
  assert.equal(first.total, 25);
  assert.equal(first.eye, "10,2,20");
  assert.equal(first.pack, 1);
  assert.equal(first.delivery, 1);
  assert.equal(first.admit, 0.3);
  assert.equal(first.stage, 7);
  assert.equal(first.allocate, 2);
  assert.equal(first.drain, 3);
  assert.equal(first.warm, 2);
  assert.equal(first.activation, 3);
  assert.equal(first.submit, 2);
  assert.equal(first.presentation, 9);
  assert.equal(first.retire, 12);
  assert.equal(pending.wall, 5);
  assert.equal(pending.stage, null);
  assert.equal(pending.total, null);
});
test("a render submission without a receipt is not a presentation", () => {
  const [direct] = summarize(rows.filter((row) => row.event !== "blit")).handoffs;
  assert.equal(direct.submit, 2);
  assert.equal(direct.presentation, null);
  assert.equal(direct.total, null);
  assert.throws(() => summarize(rows.slice(0, -1)), /Missing start or stop/u);
});

test("counts clipped ticks once and stops charging on released input", () => {
  const result = summarize([
    sample("start", 1),
    sample("tick", 9, 1, { x: 0 }),
    sample("clipped", 15),
    sample("clipped", 16),
    sample("tick", 17, 1, { x: 128 }),
    sample("clipped", 22),
    sample("tick", 24, 1, { x: 128 }),
    sample("tick", 30, 1, { x: 260 }),
    sample("stop", 31),
  ]);
  assert.equal(result.heldMs, 15);
  assert.deepEqual(result.checkpoints, [
    { x: 128, elapsed: 16, held: 8 },
    { x: 256, elapsed: 29, held: 15 },
  ]);
});

test("measures the sampled peak only inside a completed flight, without assuming an absent heap", () => {
  const measured = summarize([
    sample("heap", 0, 3, { used: 999 }),
    sample("start", 1, 3, { used: 100 }),
    sample("heap", 3, 3, { used: 250 }),
    sample("heap", 7, 3, { used: 130 }),
    sample("heap", 8, 3, { used: 0 }),
    sample("stop", 12, 3, { used: 190 }),
    sample("heap", 15, 3, { used: 999 }),
  ]);
  assert.deepEqual(measured.heap, { samples: 2, peakObserved: 250, increase: 150 });
  assert.deepEqual(summarize(rows).heap, { samples: 0, peakObserved: null, increase: null });
});

test("counts only decoded successor pages before retirement and the first copy", () => {
  const arrivals = [
    sample("page", 15, 5, { bytes: 2 }),
    sample("page", 17, 5, { bytes: 4 }),
    sample("page", 19, 4, { bytes: 8 }),
    sample("page", 20, 5, { bytes: 16 }),
    sample("page", 22, 6, { bytes: 32 }),
    sample("page", 28, 6, { bytes: 64 }),
    sample("page", 29, 6, { bytes: 128 }),
  ];
  const [first, pending] = summarize([...rows, ...arrivals].sort((a, b) => a.at - b.at)).handoffs;
  assert.deepEqual(first.nextDuringRetire, { pages: 4, bytes: 116 });
  assert.deepEqual(first.nextDuringPresent, { pages: 2, bytes: 48 });
  assert.equal(pending.nextDuringPresent, null);
  assert.equal(pending.nextDuringRetire, null);
});
test("distinguishes zero page traffic from missing bytes and incomplete intervals", () => {
  const [first] = summarize(rows).handoffs;
  assert.deepEqual(first.nextDuringPresent, { pages: 0, bytes: 0 });
  const incomplete = rows.filter((r) => r.event !== "retired");
  const [next] = summarize([...incomplete, sample("page", 21, 5)]).handoffs;
  assert.deepEqual(next.nextDuringPresent, { pages: 1, bytes: null });
  assert.equal(next.nextDuringRetire, null);
});
