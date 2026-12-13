import { canonicalJson } from "@scenurgy/contracts";
import { frontierSide, type SiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  readRegionalCrossing,
  type RegionalCrossingTrial,
} from "@scenurgy/settlement-pack/regional-discovery";
import { crossingBufferLimit, type CrossingIntent } from "./crossing-intent";
import { frontierPacketBytes, frontierReply } from "./packet";
import { record } from "./wire";

const digest = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{64}$/u.test(value);

/** Check the exact thin route again, before accepting any transferred stock.
 * Reuse ordinary Site's independent geometry/owner/water-stage reader, but
 * never treat the proposal as an admitted resident page. The renderer still
 * has to verify contact along the same indexed bodies in a private scene.
 * @param raw - Correlated Worker result. @param recipe - Live terrain owner digest.
 * @param review - Exact approval hash. @param intent - Host scoped requirement.
 * @param field - Present view's independently restored stock. @param signal - Attempt.
 * @returns Correlated detached candidate or a fail-closed refusal. */
export function crossingReply(
  raw: unknown,
  recipe: string,
  review: string,
  intent: CrossingIntent,
  field: SiteFrontier,
  signal: AbortSignal,
): RegionalCrossingTrial {
  signal.throwIfAborted();
  if (!record(raw) || raw.reviewHash !== review || raw.source !== recipe || !record(raw.trial))
    throw Error("Uncorrelated crossing result");
  const v = raw.trial;
  const { scope, document } = intent;
  const expected = readRegionalCrossing(scope, field, document.request, signal);
  if (v.kind === "Refused") {
    if (expected.kind === "Refused" && expected.reason === v.reason) return expected;
    // Native geometry/culling may refuse a valid thin route on memory grounds.
    // That never establishes there is no usable crossing for a different scope.
    if (expected.kind === "Scouted" && v.reason === "BudgetExceeded")
      return { kind: "Refused", reason: "BudgetExceeded" };
    throw Error("Unchecked crossing refusal");
  }
  if (
    expected.kind !== "Scouted" ||
    v.kind !== "Candidate" ||
    !digest(v.digest) ||
    !digest(v.edgeKey) ||
    v.channel !== expected.channel ||
    typeof v.samples !== "number" ||
    !Number.isSafeInteger(v.samples) ||
    v.samples < expected.samples ||
    v.samples > scope.maxSamples ||
    typeof v.bytes !== "number" ||
    !Number.isSafeInteger(v.bytes) ||
    v.bytes < 1 ||
    v.bytes > scope.maxBytes ||
    !Array.isArray(v.stations) ||
    v.stations.length !== expected.stations.length ||
    canonicalJson(v.stations) !== canonicalJson(expected.stations) ||
    !Array.isArray(v.receipts) ||
    v.receipts.length !== expected.cells.length
  )
    throw Error("Invalid detached crossing contract");
  let bytes = 0,
    streamBytes = 0;
  const buffers = new Set<ArrayBuffer>();
  const receipts = expected.cells.map((cell, index) => {
    signal.throwIfAborted();
    const rawPage: unknown = (v.receipts as unknown[])[index];
    if (
      !record(rawPage) ||
      !record(rawPage.geometry) ||
      !Array.isArray(rawPage.geometry.batches) ||
      rawPage.geometry.batches.length > 10
    )
      throw Error("Missing crossing page");
    const rawBatches: unknown[] = rawPage.geometry.batches;
    // Check backing ownership and the aggregate cap before walking any of
    // those arrays. Multiple pages cannot charge the same pointer twice.
    for (const batch of rawBatches) {
      if (!record(batch)) throw Error("Invalid crossing streams");
      for (const v of [batch.positions, batch.normals, batch.colors, batch.indices]) {
        if (
          !ArrayBuffer.isView(v) ||
          !(v.buffer instanceof ArrayBuffer) ||
          v.byteOffset !== 0 ||
          v.buffer.byteLength !== v.byteLength ||
          buffers.has(v.buffer)
        )
          throw Error("Aliased crossing transfer");
        buffers.add(v.buffer);
        if (buffers.size > crossingBufferLimit) throw Error("Too many crossing transfer buffers");
        streamBytes += v.byteLength;
        if (streamBytes > scope.maxBytes) throw Error("Crossing streams exceeded their budget");
      }
    }
    const { geometry } = frontierReply(rawPage, field, cell, scope.maxBytes);
    if (!geometry) throw Error("Crossing cannot replace retained stock");
    for (const {
      at: [x, z],
      wet,
    } of expected.stations) {
      if (Math.floor(x / frontierSide) !== cell[0] || Math.floor(z / frontierSide) !== cell[1])
        continue;
      if (
        !geometry.batches.some(({ parts }) =>
          parts.some(({ part }) => part === (wet ? "bridge-deck" : "path")),
        )
      )
        throw Error("Crossing page lost its measured surface family");
    }
    bytes += frontierPacketBytes(geometry);
    if (bytes > scope.maxBytes) throw Error("Crossing receipt exceeded its budget");
    return { cell, geometry };
  });
  if (bytes !== v.bytes) throw Error("Crossing result differs from its measured size");
  return {
    kind: "Candidate",
    digest: v.digest,
    edgeKey: v.edgeKey,
    stations: expected.stations,
    channel: expected.channel,
    receipts,
    samples: v.samples,
    bytes,
  };
}
