import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { reportEcho, replayEchoReport } from "../../../packages/test-harness/report";

it("replays exact captured oracle observations, not a trusted stored verdict", async () => {
  const path = process.env.SCENURGY_REPRO_REPORT;
  if (path !== undefined) {
    const input: unknown = JSON.parse(await readFile(path, "utf8"));
    const result = replayEchoReport(input);
    // Explicit replay intentionally fails when the captured observation is wrong.
    expect(result.oracle, JSON.stringify(result)).toEqual({ passed: true });
    return;
  }
  const negative = reportEcho({ id: "wrong-echo", seed: 9 }, 10);
  expect(replayEchoReport({ ...negative, oracle: { passed: true } }).oracle)
    .toEqual({ passed: false, expected: 9, actual: 10 });
  const positive = reportEcho({ id: "correct-echo", seed: 9 }, 9);
  expect(replayEchoReport(positive)).toEqual(positive);
  expect(() => replayEchoReport({ ...positive, schemaVersion: 2 })).toThrow(TypeError);
  expect(() => replayEchoReport({ ...positive, actual: "9" })).toThrow(TypeError);
  expect(() => replayEchoReport({ ...positive, actual: -1 })).toThrow(RangeError);
});
