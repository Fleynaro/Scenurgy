import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

const root = process.argv[2];
const ids = process.argv.slice(3);
if (!root || !ids.length) throw Error("Expected output directory then run IDs (A1 B1 B2 A2)");
const load = (id, name) => JSON.parse(readFileSync(join(root, id, name + ".json"), "utf8"));
const round = (n) => Math.round(10 * n) / 10;
const fingerprint = (text) => createHash("sha256").update(text).digest("hex");
const bundles = {};
const records = [];
let fixture;

for (const id of ids) {
  const { common, variant, summary, samples } = load(id, "summary");
  assert.equal(variant, id[0]);
  const { bundle, ...scenario } = common;
  assert.equal(common.windows.length, 5);
  assert.equal(common.windows[0].seed, 909);
  assert.equal(samples.length, 4);
  assert.equal(common.fixedView[3], fingerprint(readFileSync(join(root, id, "end.png"))));
  const workers = load(id, "workers");
  const trace = load(id, "flight");
  const ownership = [];
  const phases = [];
  let previous = trace.rows.find((r) => r.name === "start").at;
  for (const sample of samples) {
    const jobs = workers.filter((j) => j.epoch === sample.epoch);
    const primary = jobs.filter((j) => !j.crop);
    assert.equal(primary.length, 1);
    const center = primary[0];
    assert(jobs.every((j) => j.kind === "compute.completed" && Number.isFinite(j.workerMs)));
    ownership.push(jobs.map(({ x, z, crop, instances }) => [x, z, crop, instances]).sort());
    const packet = trace.rows.find((r) => r.name === "packet" && r.epoch === sample.epoch);
    const commit = trace.rows.find((r) => r.name === "commit" && r.epoch === sample.epoch);
    // The job sweep is ordered by address, not by arrival. Owner wall is
    // the observed tail after the centre, never the sum of parallel RTTs.
    const end = Math.max(...jobs.map((j) => j.at));
    const owners = jobs.filter((j) => j.crop);
    const at = trace.rows.find(
      (r) => r.name === "tick" && r.blocked && r.at > previous && r.at <= commit.at,
    )?.at;
    previous = trace.rows.find((r) => r.name === "render" && r.epoch === sample.epoch).at;
    phases.push({
      page: [center.x, center.z],
      centre: round(center.workerMs),
      centreRtt: round(center.at - center.sent),
      ownerTail: round(end - center.at),
      ownerCount: owners.length,
      empty: owners.filter((j) => !j.instances).length,
      gateway: sample.wall,
      packetToCommit: round(commit.at - packet.at),
      hold: sample.clipped,
      episodes: sample.episodes,
      firstHoldMinusDispatch: at === undefined ? null : round(at - center.sent),
      firstHoldToPacket: at === undefined ? null : round(packet.at - at),
    });
  }
  const identity = { scenario, ownership };
  if (fixture) assert.deepEqual(identity, fixture, "Route, page or image mismatch: " + id);
  else fixture = identity;
  // A and B compile different writers. Runs *within* each arm must have
  // identical bundle digests, in addition to matching cross-arm output.
  if (bundles[variant]) assert.deepEqual(bundle, bundles[variant], "Build drift: " + id);
  bundles[variant] = bundle;
  const {
    startup,
    flight,
    clipped,
    wall,
    packetToGpu,
    pssMiB,
    rolesAtPeakMiB,
    heapMiB,
    hostLoad1m,
    tick,
  } = summary;
  records.push({
    id,
    startup,
    flight,
    totalHold: summary.totals.clipped,
    clipped,
    wall,
    packetToGpu,
    pssMiB,
    rolesAtPeakMiB,
    heapMiB,
    hostLoad1m,
    tick,
    phases,
  });
}
assert(bundles.A && bundles.B);
assert.notEqual(bundles.A[1], bundles.B[1], "Candidate missing from worker");
console.log(
  JSON.stringify(
    {
      bundles,
      fixture: fixture.scenario,
      ownerDigest: fingerprint(JSON.stringify(fixture.ownership)),
      records,
    },
    null,
    2,
  ),
);
