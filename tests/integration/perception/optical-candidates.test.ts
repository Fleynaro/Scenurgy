import { expect, it } from "vitest";
import { createStaticOpticalRays } from "../../../apps/client/perception/static-rays";
import { candidates } from "./optical-candidates";
import { segment, sheet, stamp, wood, full } from "./optical-fixture";

it("checks local opaque faces against the independent installed roster", () => {
  const first = sheet("bronze", -0.5, wood).instance;
  const last = sheet("copper", 0.5, wood).instance;
  const ledger = [first, last].map((i) => ({ id: i.id, digest: i.prepared.digest, pose: i.pose }));
  const snapshot = { stamp, covered: full, instances: [first, last] };
  const proof = candidates(snapshot, ledger);
  const { from, to } = segment();
  const ray = { from, to };
  const cast = createStaticOpticalRays(stamp, snapshot.covered, snapshot.instances);
  expect(() => candidates({ ...snapshot, instances: [last] }, ledger)).toThrow("Incomplete owner");
  const expected = cast({ expected: stamp, ...ray });
  expect(expected).toMatchObject({ kind: "Blocked", surface: { instance: first.id } });
  const reading = proof.issue([ray]);
  expect(proof.check([ray], reading, () => stamp)).toMatchObject({
    kind: "Observed",
    readings: [expected],
  });
  expect(proof.check([ray], { ...reading, rows: reading.rows.slice(1) }, () => stamp)).toEqual({
    kind: "Incomplete",
    reason: "MissingEvidence",
  });
  expect(
    proof.check([ray], reading, () => ({
      ...stamp,
      snapshotEpoch: stamp.snapshotEpoch + 1,
    })),
  ).toEqual({ kind: "Incomplete", reason: "StaleSnapshot" });
});

// Independent query geometry with distinct surfaces and no simulated ownership.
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
