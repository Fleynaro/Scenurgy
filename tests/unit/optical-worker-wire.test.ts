import { describe, expect, it } from "vitest";
import {
  decodeOpticalRayResult,
  decodeOpticalSegments,
  isOpticalWork,
  packOpticalSnapshot,
} from "../../apps/client/perception/worker/wire";
import { full, glass, segment, sheet, stamp } from "../integration/perception/optical-fixture";

describe("static optical transfer and result bounds", () => {
  it("rejects a tiny view into oversized storage before allocating or granting a slot", () => {
    const { instance, batch } = sheet("p", 0, glass);
    const p = new Float32Array((1024 * 1024) / 4 + 1).subarray(0, 12);
    // The nominal ray payload is 48 bytes; keeping its original backing store costs over 1 MiB.
    const oversized = {
      ...instance,
      built: { ...instance.built, geometry: [{ ...batch, positions: p }] },
    };
    expect(() => packOpticalSnapshot({ stamp, covered: full, instances: [oversized] })).toThrow(
      /budget/,
    );
  });
  it("enforces the caps independently on wire controls and host requests", () => {
    const work = {
      kind: "optics.static",
      version: 1,
      action: "release",
      lease: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      trace: { traceparent: "00-" + "1".repeat(32) + "-" + "2".repeat(16) + "-01" },
      buffers: [],
      metadata: "null",
    };
    expect(isOpticalWork(work)).toBe(true);
    expect(isOpticalWork({ ...work, buffers: [new ArrayBuffer(1)] })).toBe(false);
    expect(
      isOpticalWork({ ...work, action: "install", buffers: [new ArrayBuffer(1024 * 1024 + 1)] }),
    ).toBe(false);
    expect(() => decodeOpticalSegments(Array.from({ length: 65 }, () => segment()))).toThrow();
    expect(() => decodeOpticalSegments([])).toThrow();
  });
  it("refuses extraneous identities on ignorance and hits beyond the submitted sample", () => {
    const ray = segment();
    expect(() =>
      decodeOpticalRayResult({ kind: "Unknown", reason: "CoverageGap", owner: "private:id" }, ray),
    ).toThrow();
    expect(() =>
      decodeOpticalRayResult(
        {
          kind: "Blocked",
          transmission: 0,
          crossings: 1,
          distance: 5,
          surface: { instance: "object:a", part: "panel", slot: "red" },
        },
        ray,
      ),
    ).toThrow();
    expect(() =>
      decodeOpticalRayResult({ kind: "Clear", crossings: 1, transmission: NaN }, ray),
    ).toThrow();
  });
  it("never admits a well-formed clear ray without independent coverage", () => {
    expect(
      decodeOpticalRayResult({ kind: "Clear", crossings: 0, transmission: 1 }, segment()),
    ).toEqual({ kind: "Unknown", reason: "CoverageGap" });
  });
});
