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
