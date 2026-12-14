import { beforeAll, expect, it } from "vitest";
import type { Vec3 } from "@scenurgy/contracts";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import {
  opticalWorkerLimits as limits,
  packOpticalSnapshot,
} from "../../../apps/client/perception/worker/wire";
import { candidates } from "./optical-candidates";
import { segment, sheet, stamp, wood, full } from "./optical-fixture";
import { loadTwoDesks } from "./two-desk-floor";

async function study() {
  const room = await loadTwoDesks();
  const { snapshot, roster } = room;
  const { stamp: frame, covered, instances } = snapshot;
  return {
    ...room,
    proof: candidates(snapshot, roster),
    current: () => frame,
    cast: createStaticOpticalRays(frame, covered, instances),
  };
}
let room: Awaited<ReturnType<typeof study>>;
beforeAll(async () => {
  room = await study();
}, 30000);

it("requires every real owner even though the original room cannot fit one installed worker slice", () => {
  const { proof, snapshot, roster } = room;
  expect(proof.source).toMatchObject({
    batches: 73,
    buffers: 219,
    triangles: 42924,
    bytes: 930312,
  });
  expect(() => packOpticalSnapshot(snapshot)).toThrow("Optical triangle budget");
  const missing = { ...snapshot, instances: snapshot.instances.slice(1) };
  expect(() => candidates(missing, roster)).toThrow("Incomplete owner");
});

it.each([
  [0, "backPad", "leather"],
  [1, "top", "walnut"],
  [2, "top", "oak"],
  [3, "top", "oak"],
] as const)(
  "matches the independent full reference for station chord %i (%s)",
  (index, part, material) => {
    const { paths, proof, cast, current } = room;
    const path = paths[index];
    if (!path) throw Error("Missing solved chair-to-desk chord");
    const { ray, seat, table } = path;
    const reference = cast({ expected: current(), ...ray });
    const stock = index === 0 ? seat : table;
    expect(reference).toMatchObject({
      kind: "Blocked",
      surface: { instance: stock.id, part, slot: part + ".finish" },
    });
    if (reference.kind !== "Blocked") throw Error("Missing physical first interface");
    expect(
      stock.prepared.construction.slots.find((s) => s.id === reference.surface.slot),
    ).toMatchObject({ part, substance: "interior:" + material });
    // Two requests for one segment must neither duplicate a face nor get a
    // second triangle allowance. All stock behind the first interface remains.
    const rays = [ray, ray],
      receipt = proof.issue(rays);
    const answer = proof.check(rays, receipt, current);
    expect(answer).toMatchObject({ kind: "Observed" });
    if (answer.kind !== "Observed") throw Error("Uncertified candidate batch");
    expect(answer.readings).toEqual([reference, reference]);
    const pieces = index === 0 ? 3 : 1;
    expect(answer.cost).toMatchObject({
      triangles: pieces * 588,
      buffers: pieces * 3,
      copied: pieces * 12744,
      charged: 930312 + 2 * pieces * 12744,
    });
    expect(answer.cost.charged).toBeLessThanOrEqual(limits.bytes);
    expect(answer.cost.metadata).toBeLessThanOrEqual(limits.metadata);
  },
);

it("refuses a nearer pad omission even with intact wood behind, plus a duplicate, switched ray and expired stamp", () => {
  const { proof, paths, current } = room;
  const [first, other] = paths;
  if (!first || !other) throw Error("Missing desk pair");
  const rays = [first.ray],
    receipt = proof.issue(rays);
  const rows = receipt.rows.filter((r) => r.slot !== "backPad.finish");
  expect(rows.map((r) => r.slot).sort()).toEqual(["backPanel.finish", "top.finish"]);
  expect(proof.check(rays, { ...receipt, rows }, current)).toEqual({
    kind: "Incomplete",
    reason: "MissingEvidence",
  });
  expect(proof.check(rays, { ...receipt, rows: [...receipt.rows, ...rows] }, current)).toEqual({
    kind: "Incomplete",
    reason: "MissingEvidence",
  });
  expect(proof.check([other.ray], receipt, current)).toEqual({
    kind: "Incomplete",
    reason: "MissingEvidence",
  });
  const stale = { ...current(), snapshotEpoch: current().snapshotEpoch + 1 };
  for (const validReads of [0, 1]) {
    let n = 0;
    expect(proof.check(rays, receipt, () => (++n <= validReads ? current() : stale))).toEqual({
      kind: "Incomplete",
      reason: "StaleSnapshot",
    });
  }
});

it("does not silently restart work to fit a four-part union, or confuse it with an empty sightline", () => {
  const { proof, paths, current, cast } = room;
  const rays = paths.map((p) => p.ray);
  const combined = proof.issue(rays);
  expect(combined.rows).toHaveLength(4);
  expect(proof.check(rays, combined, current)).toEqual({
    kind: "Incomplete",
    reason: "WorkBudget",
  });
  const open = { from: [0, 2, 0], to: [1, 2.25, 0] } as const;
  const clear = cast({ expected: current(), ...open });
  expect(clear.kind).toBe("Clear");
  const empty = proof.issue([open]);
  expect(empty.rows).toEqual([]);
  expect(proof.check([open], empty, current)).toMatchObject({
    kind: "Observed",
    readings: [clear],
  });
});

it("does not close a 0.1 mm cold sliver in front of the actual near pad", () => {
  const { paths, roster, snapshot } = room;
  const [first] = paths,
    [bounds] = snapshot.covered;
  if (!first || !bounds) throw Error("Missing room coverage");
  const { axis, low, high, ray } = first;
  const clip = (v: Vec3, n: number): Vec3 => (axis === 0 ? [n, v[1], v[2]] : [v[0], v[1], n]);
  const covered = [
    { min: bounds.min, max: clip(bounds.max, low) },
    { min: clip(bounds.min, high), max: bounds.max },
  ];
  const changed = { ...snapshot.stamp, snapshotEpoch: snapshot.stamp.snapshotEpoch + 1 };
  const cast = createStaticOpticalRays(changed, covered, snapshot.instances);
  const proof = candidates({ ...snapshot, stamp: changed, covered }, roster);
  expect(cast({ expected: changed, ...ray })).toEqual({ kind: "Unknown", reason: "CoverageGap" });
  expect(proof.check([ray], proof.issue([ray]), () => changed)).toEqual({
    kind: "Incomplete",
    reason: "CoverageGap",
  });
});

// Distinct opaque optical controls, not a claim that the floor generator
// should ever permit two intersecting physical furniture installations.
it("never uses source order to resolve two distinct interfaces less than 0.1 micrometre apart", () => {
  const a = sheet("copper", 0, wood).instance,
    b = sheet("bronze", 5e-8, wood, true).instance;
  const { from, to } = segment(0.2, -0.1),
    rays = [{ from, to }];
  for (const instances of [
    [a, b],
    [b, a],
  ]) {
    const ledger = instances.map((i) => ({ id: i.id, digest: i.prepared.digest, pose: i.pose }));
    const proof = candidates({ stamp, covered: full, instances }, ledger);
    const cast = createStaticOpticalRays(stamp, full, instances);
    expect(cast({ expected: stamp, from, to })).toEqual({
      kind: "Unknown",
      reason: "AmbiguousCrossing",
    });
    expect(proof.check(rays, proof.issue(rays), () => stamp)).toEqual({
      kind: "Incomplete",
      reason: "AmbiguousCrossing",
    });
  }
});
