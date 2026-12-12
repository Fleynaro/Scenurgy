import {
  decodeAssetRecipeRecord,
  validatePreparedAsset,
  validateLocalPose,
} from "@scenurgy/asset-sdk";
import type { GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import { decodeStrictJson, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import { logicalCount, logicalDigest, logicalFields } from "../../compute/logic/logic-input";
import { createStaticOpticalRays, sameOpticalStamp } from "../static-rays";
import type { OpticalStamp, OpticalRayResult } from "../static-rays";
import type { OpticalFacet } from "../geometry";
import {
  decodeOpticalSegments,
  decodeOpticalStamp,
  opticalList,
  opticalMetadataLimits,
  opticalPoint,
  opticalWorkerLimits,
} from "./wire";
import type { OpticalWork, WorkerOpticalSnapshot } from "./wire";

/** One slot per compute realm. Eviction, worker replacement and explicit release can only lose evidence. */
let resident:
  | { lease: string; stamp: OpticalStamp; cast: ReturnType<typeof createStaticOpticalRays> }
  | undefined;

/** @param raw - Bounded pose record from a transferred static capture.
 * @returns Valid finite translation and unit quaternion in the supplied metre frame. */
function pose(raw: unknown): LocalPose {
  const v = logicalFields(raw, ["position", "rotation"]),
    r = opticalList(v.rotation, 4);
  if (r.length !== 4 || !r.every((x) => typeof x === "number" && Number.isFinite(x)))
    throw new RangeError("Invalid optical rotation");
  const result = {
    position: opticalPoint(v.position),
    rotation: [Number(r[0]), Number(r[1]), Number(r[2]), Number(r[3])] as const,
  };
  validateLocalPose(result, "/optics/pose");
  return result;
}

/** @param work - Strict bounded wire envelope. @param raw - Decoded install metadata.
 * @returns Geometry backed solely by this worker's owned transfers; shape/LOD validation runs in the reference capture. */
function unpack(work: OpticalWork, raw: unknown): WorkerOpticalSnapshot {
  const cap = opticalWorkerLimits,
    v = logicalFields(raw, ["stamp", "covered", "instances"]);
  const used = new Set<number>();
  let triangles = 0;
  /** Each buffer belongs to precisely one field, so aliasing or trailing extra allocation is rejected. */
  function take(rawIndex: unknown): ArrayBuffer {
    const index = logicalCount(rawIndex),
      b = work.buffers[index];
    if (!b || used.has(index)) throw new RangeError("Invalid optical buffer reference");
    used.add(index);
    return b;
  }
  function batch(data: unknown): GeometryBatch {
    const b = logicalFields(data, [
      "id",
      "positions",
      "normals",
      "indices",
      "indexWidth",
      "mapping",
      "surfaces",
    ]);
    const m = logicalFields(b.mapping, ["kind"], ["uv", "metresPerUnit"]);
    if (b.indexWidth !== 2 && b.indexWidth !== 4)
      throw new RangeError("Invalid optical index width");
    const index = take(b.indices),
      indices = b.indexWidth === 2 ? new Uint16Array(index) : new Uint32Array(index);
    triangles += indices.length / 3;
    if (
      triangles > cap.triangles ||
      (m.kind !== "uv0" && (m.kind !== "triplanar" || typeof m.metresPerUnit !== "number"))
    )
      throw new RangeError("Invalid optical batch");
    return {
      id: parseLocalId(b.id, "/optics/batch"),
      positions: new Float32Array(take(b.positions)),
      normals: new Float32Array(take(b.normals)),
      indices,
      surfaces: opticalList(b.surfaces, 2048).map((s) => {
        const x = logicalFields(s, ["slot", "firstIndex", "indexCount"]);
        return {
          slot: parseLocalId(x.slot, "/optics/slot"),
          firstIndex: logicalCount(x.firstIndex),
          indexCount: logicalCount(x.indexCount),
        };
      }),
      mapping:
        m.kind === "uv0"
          ? { kind: "uv0", uv: new Float32Array(take(m.uv)) }
          : { kind: "triplanar", metresPerUnit: Number(m.metresPerUnit) },
    };
  }
  const instances = opticalList(v.instances, cap.instances).map((row) => {
    const x = logicalFields(row, ["id", "pose", "prepared", "built", "thinSheets"]);
    const b = logicalFields(x.built, ["schemaVersion", "recipe", "level", "geometry"]);
    if (b.schemaVersion !== 1 || b.level !== 0)
      throw new RangeError("Optics requires reference geometry");
    return {
      id: parseDurableId(x.id, "/optics/instance"),
      pose: pose(x.pose),
      prepared: validatePreparedAsset(decodeAssetRecipeRecord(x.prepared)),
      thinSheets: opticalList(x.thinSheets, 1024).map((s) => parseLocalId(s, "/optics/sheet")),
      built: {
        schemaVersion: 1 as const,
        level: 0,
        recipe: logicalDigest(b.recipe),
        geometry: opticalList(b.geometry, cap.buffers).map(batch),
      },
    };
  });
  if (used.size !== work.buffers.length) throw new RangeError("Unbound optical buffers");
  return {
    stamp: decodeOpticalStamp(v.stamp),
    covered: opticalList(v.covered, cap.cells).map((row) => {
      const x = logicalFields(row, ["min", "max"]);
      return { min: opticalPoint(x.min), max: opticalPoint(x.max) };
    }),
    instances,
  };
}

/** A macrotask permits the persistent worker to receive an actual compute.cancel message,
 * unlike a resolved Promise. Builds have an additional fixed primitive cap. */
const yieldWorker = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** @param work - Discriminated validated task. @param telemetry - Worker realm's OTel facade.
 * @param signal - Active compute job's local lifetime. @returns Correlated terminal data without any World mutation.
 * Canceled builds never publish a half-built BVH. A released or evicted token cannot borrow the next client's scene. */
export async function executeOpticalWork(
  work: OpticalWork,
  telemetry: Telemetry,
  signal: AbortSignal,
) {
  const span = telemetry.start("worker.optics." + work.action, {}, telemetry.extract(work.trace));
  let success = false;
  try {
    signal.throwIfAborted();
    const data = await (async () => {
      if (work.action === "release") {
        if (work.metadata !== "null") throw new RangeError("Unexpected optical release payload");
        if (resident?.lease === work.lease) resident = undefined;
        return { kind: "Released" as const };
      }
      const payload = decodeStrictJson(work.metadata, opticalMetadataLimits);
      if (work.action === "install") {
        const s = unpack(work, payload);
        await yieldWorker();
        signal.throwIfAborted();
        const cast = createStaticOpticalRays(s.stamp, s.covered, s.instances, {
          maxDistance: 1000,
          maxVisits: 120000,
          maxHits: 512,
        });
        // Retain only the detached index/cells. A cancel delivered during the bounded build wins before publication.
        await yieldWorker();
        signal.throwIfAborted();
        resident = { lease: work.lease, stamp: s.stamp, cast };
        span.setAttribute("scenurgy.optics.instances", s.instances.length);
        return { kind: "Installed" as const, stamp: s.stamp };
      }
      const x = logicalFields(payload, ["expected", "segments"]),
        expected = decodeOpticalStamp(x.expected);
      const segments = decodeOpticalSegments(x.segments),
        slot = resident;
      if (!slot || slot.lease !== work.lease || !sameOpticalStamp(expected, slot.stamp))
        return { kind: "Unavailable" as const };
      const results: (OpticalRayResult & { readonly facet?: OpticalFacet })[] = [];
      for (const segment of segments) {
        if (results.length % 4 === 0) {
          await yieldWorker();
          signal.throwIfAborted();
        }
        let facet: OpticalFacet | undefined;
        const observation = slot.cast({ ...segment, expected }, (source) => {
          facet = source;
        });
        if (observation.kind !== "Blocked") results.push(observation);
        else {
          if (!facet) throw Error("Blocked ray has no indexed source");
          results.push({ ...observation, facet });
        }
      }
      span.setAttribute("scenurgy.optics.rays", results.length);
      span.setAttribute(
        "scenurgy.optics.unknown",
        results.filter((r) => r.kind === "Unknown").length,
      );
      return { kind: "Observed" as const, stamp: slot.stamp, results };
    })();
    success = true;
    return {
      action: work.action,
      lease: work.lease,
      traceId: span.spanContext().traceId,
      spanId: span.spanContext().spanId,
      parent: work.trace.traceparent,
      data,
    };
  } finally {
    telemetry.finish(span, signal.aborted ? "cancelled" : success ? "ok" : "error");
  }
}
