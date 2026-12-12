import { canonicalHash, canonicalJson, decodeStrictJson, parseLocalId } from "@scenurgy/contracts";
import type { LocalId, Vec2 } from "@scenurgy/contracts";
import { validateLocalPose } from "@scenurgy/asset-sdk";
import type { LocalPose } from "@scenurgy/asset-sdk";
import type {
  FloorLayout,
  FloorRect,
  FloorResult,
  FloorItem,
  FloorUsePort,
} from "@scenurgy/interior-pack";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../../compute/compute-protocol";
import type { ComputePool } from "../../compute/compute-pool";
import { logicalFields, workerVec3 } from "../../compute/logic/logic-input";

/** Private bounded proposal task. No journal, providers or Babylon objects cross this channel. */
interface FloorWork {
  readonly kind: "asset.floor";
  readonly version: 1;
  readonly packet: ArrayBuffer;
  readonly trace: TraceCarrier;
}
const maxBytes = 32768;
/** @param raw - Unknown dispatch. @returns Whether the envelope can be safely opened. */
export function isFloorWork(raw: unknown): raw is FloorWork {
  return (
    !!raw &&
    typeof raw === "object" &&
    "kind" in raw &&
    raw.kind === "asset.floor" &&
    "version" in raw &&
    raw.version === 1 &&
    "trace" in raw &&
    isWorkerTrace(raw.trace) &&
    "packet" in raw &&
    raw.packet instanceof ArrayBuffer &&
    raw.packet.byteLength > 0 &&
    raw.packet.byteLength <= maxBytes
  );
}
/** @param raw - Scalar from strict JSON. @returns Finite metric component. */
function metric(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw))
    throw RangeError("Expected finite layout component");
  return raw;
}
/** @param raw - Candidate planar extent. @returns Exact XZ tuples. */
function area(raw: unknown): FloorRect {
  const fields = logicalFields(raw, ["min", "max"]);
  function pair(v: unknown): Vec2 {
    if (!Array.isArray(v) || v.length !== 2) throw RangeError("Expected XZ");
    return [metric(v[0]), metric(v[1])];
  }
  return { min: pair(fields.min), max: pair(fields.max) };
}
/** @param value - Exact numeric part or owner pose. @returns Validated rigid transform. */
function localPose(value: unknown): LocalPose {
  const pose = logicalFields(value, ["position", "rotation"]);
  const q = pose.rotation;
  if (!Array.isArray(q) || q.length !== 4) throw RangeError("Invalid placement rotation");
  const checked = {
    position: workerVec3(pose.position),
    rotation: [metric(q[0]), metric(q[1]), metric(q[2]), metric(q[3])] as const,
  };
  validateLocalPose(checked, "/pose");
  return checked;
}

/** @param value - Bounded offers for a single functional endpoint. @returns Asset-local contact frames. */
function readPorts(value: unknown): FloorUsePort[] {
  if (!Array.isArray(value) || value.length > 128) throw RangeError("Invalid floor port count");
  return value.map((raw) => {
    const port = logicalFields(raw, ["part", "pose"], ["patch"]);
    const patch = port.patch === undefined ? undefined : logicalFields(port.patch, ["min", "max"]);
    return {
      part: parseLocalId(port.part, "/ports/part"),
      pose: localPose(port.pose),
      ...(patch && { patch: { min: workerVec3(patch.min), max: workerVec3(patch.max) } }),
    };
  });
}

/** @param raw - Detached construction envelope and optional functional owner.
 * @returns Decoded numeric inputs. The pack owns ranges and geometric constraints. */
function item(raw: unknown): FloorItem {
  const row = logicalFields(raw, ["key", "bounds"], ["use", "ports", "fixed"]);
  const box = logicalFields(row.bounds, ["min", "max"]);
  const base = {
    key: parseLocalId(row.key, ""),
    // Keep occupied poses exact even on anchors with no dependent use of their own.
    ...(row.fixed === undefined ? {} : { fixed: localPose(row.fixed) }),
    ...(row.ports === undefined ? {} : { ports: readPorts(row.ports) }),
    bounds: { min: workerVec3(box.min), max: workerVec3(box.max) },
  };
  if (row.use === undefined) return base;
  const use = logicalFields(row.use, ["station", "gap", "approach", "facing"]);
  if (use.facing !== "toward" && use.facing !== "away") throw RangeError("Invalid orientation");
  return {
    ...base,
    use: {
      station: parseLocalId(use.station, ""),
      facing: use.facing,
      gap: metric(use.gap),
      approach: metric(use.approach),
    },
  };
}

/** @param task - Owned input packet. @param telemetry - Worker facade. @param signal - Pool lease.
 * @returns A correlated, data-only answer with no journal authority. */
export async function executeFloorWork(task: FloorWork, telemetry: Telemetry, signal: AbortSignal) {
  const decoded = decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(task.packet));
  const fields = logicalFields(
    decoded,
    ["height", "turn", "items", "floor"],
    ["protected", "placement"],
  );
  const zones = fields.protected;
  if (
    !Array.isArray(fields.items) ||
    fields.items.length > 32 ||
    (zones !== undefined && (!Array.isArray(zones) || zones.length > 64))
  )
    throw RangeError("Unbounded floor inputs");
  const plan: FloorLayout = {
    height: metric(fields.height),
    turn: metric(fields.turn),
    floor: area(fields.floor),
    // Only new bodies must fit the requested subset. Fixed neighbours still
    // reserve their footprints in the full survey, including outside that subset.
    ...(fields.placement === undefined ? {} : { placement: area(fields.placement) }),
    items: fields.items.map(item),
    ...(zones !== undefined && { protected: zones.map(area) }),
  };
  const { FloorPlacement } = await import("@scenurgy/interior-pack");
  const hash = await canonicalHash(plan),
    parent = telemetry.extract(task.trace);
  const result = new FloorPlacement().propose(plan, {
    signal,
    observe: (phase) => telemetry.observe(phase, parent),
  });
  return {
    hash,
    trace: task.trace.traceparent,
    result: result.kind === "Proposed" ? { kind: result.kind, poses: [...result.poses] } : result,
  };
}

/** @param raw - Untrusted worker output. @param hash - Original input hash.
 * @param trace - Original trace parent. @param plan - Host-owned demand.
 * @returns Exactly one pose per requested key, still requiring a fresh mesh measurement. */
export function readFloorResult(
  raw: unknown,
  hash: string,
  trace: TraceCarrier,
  plan: FloorLayout,
): FloorResult {
  const reply = logicalFields(raw, ["hash", "trace", "result"]);
  if (reply.hash !== hash || reply.trace !== trace.traceparent)
    throw RangeError("Different floor job");
  const result = logicalFields(reply.result, ["kind"], ["reason", "poses"]);
  const reason = result.reason;
  if (
    result.kind === "Unknown" &&
    result.poses === undefined &&
    (reason === "IncompleteContext" ||
      reason === "SearchExhausted" ||
      reason === "BudgetExceeded" ||
      reason === "Unsupported")
  )
    return { kind: "Unknown", reason };
  if (
    result.kind !== "Proposed" ||
    reason !== undefined ||
    !Array.isArray(result.poses) ||
    result.poses.length !== plan.items.length
  )
    throw RangeError("Incomplete floor result");
  const poses = new Map<LocalId, LocalPose>();
  for (const row of result.poses as readonly unknown[]) {
    if (!Array.isArray(row) || row.length !== 2) throw RangeError("Malformed floor row");
    const key = parseLocalId(row[0], "");
    if (poses.has(key) || !plan.items.some((item) => item.key === key))
      throw RangeError("Unexpected floor pose");
    poses.set(key, localPose(row[1]));
  }
  return { kind: "Proposed", poses };
}

/** @param pool - Same bounded pool as the reference probe and render jobs.
 * @param plan - Captured group of authorized floor envelopes. @param telemetry - Client facade.
 * @param trace - Current generation parent. @param signal - Attempt lifetime.
 * @returns Checked provisional transforms. No nested worker waits are needed. */
export async function planFloor(
  pool: Pick<ComputePool, "submit">,
  plan: FloorLayout,
  telemetry: Telemetry,
  trace: TraceCarrier,
  signal: AbortSignal,
) {
  const packet = new TextEncoder().encode(canonicalJson(plan)).buffer;
  if (packet.byteLength > maxBytes) throw RangeError("Floor job exceeds serialization budget");
  const hash = await canonicalHash(plan);
  const input: FloorWork = { kind: "asset.floor", version: 1, packet, trace };
  return pool.submit({
    input,
    signal,
    priority: 0,
    key: "world.asset.floor",
    transfer: [packet],
    reserveBytes: 8 * maxBytes,
    observe: () => telemetry.observe("compute.floor.dispatch", telemetry.extract(trace)),
    decode: (raw) => readFloorResult(raw, hash, trace, plan),
  });
}
