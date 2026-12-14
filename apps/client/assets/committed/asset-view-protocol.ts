import { decodeAssetRecipeRecord } from "@scenurgy/asset-sdk";
import type { AssetRecipeRecord, ProviderJobToken } from "@scenurgy/asset-sdk";
import {
  decodeStrictJson,
  defaultInputLimits,
  parseDurableId,
  parseLocalId,
  parseSymbol,
} from "@scenurgy/contracts";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { decodeAssetPreview } from "../preview/asset-preview-protocol";
import type { AssetPreviewReply } from "../preview/asset-preview-protocol";
import { isWorkerTrace } from "../../compute/compute-protocol";
import { wireCount, wireFields } from "../../compute/wire-fields";
import { decodeWorkerManifests } from "./worker-catalog";
import type { WorkerManifest } from "./worker-catalog";

/** Exact visual demand against an already accepted recipe. */
export interface AssetViewInput {
  /** Requested type supported by the accepted recipe's registered producer. */ readonly type: QualifiedSymbol;
  /** Authorized setting for those pinned dependencies. */ readonly setting: QualifiedSymbol;
  /** Exact bytes for the recipe's historical catalog. */ readonly manifests: readonly WorkerManifest[];
  /** Full original provider data from the committed binding. */ readonly recipe: AssetRecipeRecord;
  /** Desired provider representation in finest-first order. */ readonly level: number;
  /** Runtime application fence, excluded from durable recipe identity. */ readonly token: ProviderJobToken;
}

/** Wire task emitted after publishing or restoring World facts. */
export interface AssetViewWork {
  /** Distinct from generation and independent Studio preview. */ readonly kind: "asset.view";
  /** Supported request version. */ readonly version: 1;
  /** W3C trace context for this demand. */ readonly trace: TraceCarrier;
  /** Canonical demand bytes transferred into the compute worker. */ readonly packet: ArrayBuffer;
}

/** Worker geometry envelope correlated to the current demand. */
export interface AssetViewReply {
  /** Explicit reply discriminator. */ readonly kind: "asset.view.result";
  /** Stable version of this representation wire wrapper. */ readonly version: 1;
  /** Full request hash including the current writer and level fence. */ readonly requestHash: string;
  /** Checked projection with owned geometry buffers. */ readonly geometry: AssetPreviewReply;
}

/** @param value - Unknown private worker message. @returns Whether bounded view bytes may be decoded. */
export function isAssetViewWork(value: unknown): value is AssetViewWork {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "asset.view" &&
    "version" in value &&
    value.version === 1 &&
    "trace" in value &&
    isWorkerTrace(value.trace) &&
    "packet" in value &&
    value.packet instanceof ArrayBuffer &&
    value.packet.byteLength > 0 &&
    value.packet.byteLength <= defaultInputLimits.maxBytes
  );
}

/** @param buffer - Transferred UTF-8 data. @returns The exact demand and retained recipe. */
export function decodeAssetViewInput(buffer: ArrayBuffer): AssetViewInput {
  const input = wireFields(
    decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(buffer)),
    ["type", "setting", "manifests", "recipe", "level", "token"],
  );
  return {
    type: parseSymbol(input.type, "/type"),
    setting: parseSymbol(input.setting, "/setting"),
    manifests: decodeWorkerManifests(input.manifests),
    recipe: decodeAssetRecipeRecord(input.recipe),
    level: wireCount(input.level),
    token: decodeProviderJobToken(input.token),
  };
}

/**
 * @param raw - Transferred worker reply and its owned geometry.
 * @param expected - Demand hash including the level and runtime lease.
 * @param trace - Trace for the active demand.
 * @param recipe - Exact retained content address accepted by World.
 * @returns Device-neutral preview buffers for that exact binding.
 */
export function decodeAssetViewReply(
  raw: unknown,
  expected: string,
  trace: string,
  recipe: string,
): AssetPreviewReply {
  const reply = wireFields(raw, ["kind", "version", "requestHash", "geometry"]);
  if (reply.kind !== "asset.view.result" || reply.version !== 1 || reply.requestHash !== expected)
    throw new RangeError("Asset view result belongs to another demand");
  const projection = decodeAssetPreview(reply.geometry, trace);
  if (projection.digest !== recipe)
    throw new RangeError("Asset view recipe differs from the committed binding");
  return projection;
}
/** @param input - Raw job token fields. @returns The exact worker session and attempt fence. */
function decodeProviderJobToken(input: unknown): ProviderJobToken {
  const row = wireFields(input, [
    "world",
    "timeline",
    "revision",
    "writerEpoch",
    "session",
    "branch",
    "job",
  ]);
  return {
    world: parseDurableId(row.world, "/token/world"),
    timeline: parseDurableId(row.timeline, "/token/timeline"),
    revision: wireCount(row.revision),
    writerEpoch: wireCount(row.writerEpoch),
    session: parseDurableId(row.session, "/token/session"),
    branch: parseLocalId(row.branch, "/token/branch"),
    job: parseLocalId(row.job, "/token/job"),
  };
}
