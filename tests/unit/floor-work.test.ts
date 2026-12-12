import { expect, it } from "vitest";
import { canonicalHash, canonicalJson, parseLocalId } from "@scenurgy/contracts";
import { Telemetry } from "@scenurgy/telemetry";
import type { FloorLayout } from "@scenurgy/interior-pack";
import {
  isFloorWork,
  executeFloorWork,
  readFloorResult,
} from "../../apps/client/assets/committed/floor-work";

/** Check the real worker entry and its correlation fence without requiring a browser. */
it("rejects stale, duplicated and non-rigid placement replies before measurement", async () => {
  const plan: FloorLayout = {
    items: ["first", "last"].map((id) => ({
      key: parseLocalId(id, ""),
      bounds: { min: [-0.3, 0, -0.3], max: [0.3, 0.8, 0.3] },
    })),
    floor: { min: [-2, -2], max: [2, 2] },
    height: 0,
    protected: [],
    turn: 2,
  };
  const telemetry = new Telemetry("test.floor", false);
  const parent = telemetry.start("test"),
    trace = telemetry.inject(parent);
  try {
    const task: unknown = {
      kind: "asset.floor",
      version: 1,
      packet: new TextEncoder().encode(canonicalJson(plan)).buffer,
      trace,
    };
    if (!isFloorWork(task)) throw Error("Missing valid task");
    const result = await executeFloorWork(task, telemetry, new AbortController().signal);
    const hash = await canonicalHash(plan);
    expect(readFloorResult(result, hash, trace, plan).kind).toBe("Proposed");
    expect(() => readFloorResult(result, "different", trace, plan)).toThrow();
    const pose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
    // Equal output count must not hide a missing role or a zero-length rotation.
    for (const row of [
      ["first", pose],
      ["last", { ...pose, rotation: [0, 0, 0, 0] }],
    ]) {
      const forged = { ...result, result: { kind: "Proposed", poses: [["first", pose], row] } };
      expect(() => readFloorResult(forged, hash, trace, plan)).toThrow();
    }
  } finally {
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
});

it("preserves an occupied pose outside the new placement subset and rejects malformed amendments", async () => {
  const fixed = { position: [-1.25, 0, 0.4], rotation: [0, 1, 0, 0] } as const;
  const bounds = { min: [-0.3, 0, -0.3], max: [0.3, 0.8, 0.3] } as const;
  const old = { key: parseLocalId("fixed", ""), bounds, fixed };
  const fresh = { key: parseLocalId("fresh", ""), bounds };
  const placement = { min: [0.2, -1.5], max: [1.8, 1.5] } as const;
  const plan: FloorLayout = {
    items: [old, fresh],
    floor: { min: [-2, -2], max: [2, 2] },
    placement,
    height: 0,
    protected: [],
    turn: 3,
  };
  const telemetry = new Telemetry("test.floor", false);
  const parent = telemetry.start("test"),
    trace = telemetry.inject(parent);
  const signal = new AbortController().signal;
  const run = (input: unknown) =>
    executeFloorWork(
      {
        kind: "asset.floor",
        version: 1,
        packet: new TextEncoder().encode(canonicalJson(input)).buffer,
        trace,
      },
      telemetry,
      signal,
    );
  try {
    const output = await run(plan);
    const result = readFloorResult(output, await canonicalHash(plan), trace, plan);
    if (result.kind !== "Proposed") throw Error(result.reason);
    expect(result.poses.get(old.key)).toEqual(fixed);
    const pose = result.poses.get(fresh.key);
    if (!pose) throw Error("Missing fresh body");
    expect(pose.position[0] - 0.3).toBeGreaterThanOrEqual(placement.min[0]);
    expect(pose.position[0] + 0.3).toBeLessThanOrEqual(placement.max[0]);

    // Even valid amendments are distinct jobs when either held pose or
    // authorized subset changes, independent of a coincidentally legal answer.
    for (const different of [
      { ...plan, placement: plan.floor },
      { ...plan, items: [{ ...old, fixed: { ...fixed, position: [-1, 0, 0] } }, fresh] },
    ]) {
      const hash = await canonicalHash(different);
      expect(() => readFloorResult(output, hash, trace, plan)).toThrow("Different floor job");
    }
    for (const invalid of [null, { ...placement, min: [0] }, { ...placement, extra: 0 }])
      await expect(run({ ...plan, placement: invalid })).rejects.toThrow();
    for (const invalid of [null, { ...fixed, rotation: [0, 0, 0, 0] }, { ...fixed, extra: 0 }])
      await expect(run({ ...plan, items: [{ ...old, fixed: invalid }, fresh] })).rejects.toThrow();
  } finally {
    telemetry.finish(parent, "ok");
    await telemetry.shutdown();
  }
});
