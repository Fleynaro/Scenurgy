import { expect, it } from "vitest";
import { canonicalJson } from "@scenurgy/contracts";
import {
  decodeStaticAssetInput,
  decodeStaticAssetReply,
  staticAssetGeometryLimit,
} from "../../apps/client/assets/committed/static-asset-protocol";

const digest = "a".repeat(64);
const trace = "9".repeat(32);

/** @param bytes - Host-owned proposed geometry allocation. @returns Detached wire input with no runtime objects. */
function request(bytes: number): ArrayBuffer {
  return new TextEncoder().encode(
    canonicalJson({
      type: "interior:Chair",
      provider: "interior:joineryChair",
      setting: "fixture:workshop",
      manifests: [],
      operation: {
        params: { width: null },
        frame: "fixture:frame",
        scope: { min: [-2, 0, -2], max: [2, 2, 2] },
        reads: [
          { key: "floor", contract: "fixture:floor", coverage: "complete", value: { height: 0 } },
        ],
        dependencyFingerprint: digest,
        catalog: digest,
        seed: "1729",
        feature: "fixture:chair",
        token: {
          world: "fixture:world",
          timeline: "fixture:timeline",
          writerEpoch: 1,
          revision: 12,
          session: "fixture:session",
          branch: "room",
          job: "chair",
        },
        budget: { bytes, work: 64, triangles: 10000 },
      },
      placement: {
        pose: { position: [0, 0, 0], rotation: [0, 0, 0, 1] },
        floor: { frame: "fixture:frame", height: 0, min: [-2, -2], max: [2, 2] },
      },
    }),
  ).buffer;
}

it("retains fenced static asset inputs and rejects an oversized allocation before provider dispatch", () => {
  const input = decodeStaticAssetInput(request(staticAssetGeometryLimit));
  // Parameter meaning belongs to the provider. Even an invalid explicit
  // null must reach its decoder as null rather than become an omission.
  expect(input.operation.params).toEqual({ width: null });
  expect(input.operation.token).toMatchObject({ revision: 12, writerEpoch: 1, job: "chair" });
  expect(input.placement.floor).toMatchObject({ frame: "fixture:frame", height: 0 });
  expect(() => decodeStaticAssetInput(request(staticAssetGeometryLimit + 1))).toThrow(/allowance/);
});

it("rejects a reply under a foreign request hash or trace before consuming evidence", () => {
  const result = { kind: "RejectedAssignment", reason: "MissingContact" };
  const reply = {
    kind: "asset.static.result",
    version: 1,
    requestHash: digest,
    traceId: trace,
    result,
  };
  // A placement counterexample is preserved as a single assignment. A
  // corrupted response cannot promote it to a proof about the whole search.
  expect(decodeStaticAssetReply(reply, digest, trace)).toEqual(result);
  expect(() => decodeStaticAssetReply(reply, "b".repeat(64), trace)).toThrow(/correlation/);
  expect(() => decodeStaticAssetReply(reply, digest, "8".repeat(32))).toThrow(/correlation/);
  expect(() =>
    decodeStaticAssetReply({ ...reply, result: { kind: "Refuted" } }, digest, trace),
  ).toThrow();
});
