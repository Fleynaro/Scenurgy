import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "./compute-protocol";
import { logicalCount, logicalDigest, logicalFields } from "./logic-input";

/** Parameters available in the isolated chair preview. */
export interface ChairPreviewChoice {
  /** Coherent back/seat construction family. */ readonly style: "ladder" | "upholstered";
  /** Resolved frame treatment. */ readonly wood: "oak" | "walnut";
  /** Selected provider-owned level. */ readonly level: 0 | 1;
}

/** Bounded preview-only task. It has no World mutation authority. */
export interface AssetPreviewWork extends ChairPreviewChoice {
  /** Dispatch discriminator. */ readonly kind: "preview.chair";
  /** Wire format version. */ readonly schemaVersion: 1;
  /** Main realm's explicit parent trace. */ readonly trace: TraceCarrier;
}

/** One validated visible part and its appearance binding. */
export interface PreviewMesh {
  /** Stable draw batch key. */ readonly id: LocalId;
  /** Actual semantic part associated with the draw. */ readonly part: LocalId;
  /** Stable surface slot. */ readonly slot: LocalId;
  /** Resolved appearance ID from the prepared construction. */ readonly appearance: QualifiedSymbol;
  /** Packed asset-local vertex positions. */ readonly positions: Float32Array;
  /** Packed vertex normals. */ readonly normals: Float32Array;
  /** Checked unsigned indices. */ readonly indices: Uint16Array | Uint32Array;
}

/** Geometry kept separate from the provider recipe and authoring context. */
export interface AssetPreviewReply {
  /** Reply discriminant. */ readonly kind: "preview.chair.result";
  /** Worker recomputed immutable recipe pin. */ readonly digest: string;
  /** Original solve trace across browser realms. */ readonly traceId: string;
  /** Asset frame limits used to position the preview camera. */ readonly bounds: {
    readonly min: Vec3;
    readonly max: Vec3;
  };
  /** Actually emitted visible parts. */ readonly meshes: readonly PreviewMesh[];
  /** Count measured from the final index buffers. */ readonly triangles: number;
}

/** Geometry allowance common to both sides of this bounded preview task. */
export const previewByteLimit = 1024 * 1024;

/** @param value - Unknown cloned worker message. @returns Bounded preview task in the supported version. */
export function isAssetPreviewWork(value: unknown): value is AssetPreviewWork {
  return (
    typeof value === "object" &&
    value !== null &&
    "kind" in value &&
    value.kind === "preview.chair" &&
    "schemaVersion" in value &&
    value.schemaVersion === 1 &&
    "style" in value &&
    (value.style === "ladder" || value.style === "upholstered") &&
    "wood" in value &&
    (value.wood === "oak" || value.wood === "walnut") &&
    "level" in value &&
    (value.level === 0 || value.level === 1) &&
    "trace" in value &&
    isWorkerTrace(value.trace)
  );
}

/** @param raw - Worker-reported finite bounding vector. @returns Valid complete XYZ tuple. */
function vector(raw: unknown): Vec3 {
  if (!Array.isArray(raw) || raw.length !== 3) throw new RangeError("Invalid preview bounds");
  const [x, y, z] = raw as readonly unknown[];
  if (
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof z !== "number" ||
    ![x, y, z].every(Number.isFinite)
  )
    throw new RangeError("Invalid preview coordinates");
  return [x, y, z];
}

/**
 * Check only cheap ownership and envelope facts before upload. Deep winding,
 * semantic and geometric checks have already run under the worker budget.
 * @param raw - Unknown returned structured data.
 * @param traceId - Exact main-side trace for the retired dispatch.
 * @returns Valid preview buffers under the requested allocation budget.
 */
export function decodeAssetPreview(raw: unknown, traceId: string): AssetPreviewReply {
  const reply = logicalFields(raw, ["kind", "digest", "traceId", "bounds", "meshes", "triangles"]);
  if (
    reply.kind !== "preview.chair.result" ||
    reply.traceId !== traceId ||
    !Array.isArray(reply.meshes) ||
    reply.meshes.length > 32
  )
    throw new RangeError("Asset preview correlation mismatch");
  const box = logicalFields(reply.bounds, ["min", "max"]);
  const bounds = { min: vector(box.min), max: vector(box.max) };
  if (bounds.min.some((component, index) => component > (bounds.max[index] ?? -Infinity)))
    throw new RangeError("Inverted preview bounds");
  const backing = new Set<ArrayBuffer>();
  let bytes = 0,
    triangles = 0;
  const meshes = reply.meshes.map((rawMesh: unknown): PreviewMesh => {
    const mesh = logicalFields(rawMesh, [
      "id",
      "part",
      "slot",
      "appearance",
      "positions",
      "normals",
      "indices",
    ]);
    const { positions, normals, indices } = mesh;
    if (
      !(positions instanceof Float32Array) ||
      !(normals instanceof Float32Array) ||
      !(indices instanceof Uint16Array || indices instanceof Uint32Array) ||
      positions.length === 0 ||
      positions.length % 3 !== 0 ||
      positions.length !== normals.length ||
      indices.length === 0 ||
      indices.length % 3 !== 0
    )
      throw new RangeError("Invalid preview buffer shape");
    for (const item of [positions, normals, indices]) {
      if (!(item.buffer instanceof ArrayBuffer))
        throw new RangeError("Expected transferred preview buffers");
      if (backing.has(item.buffer)) continue;
      backing.add(item.buffer);
      bytes += item.buffer.byteLength;
      if (bytes > previewByteLimit) throw new RangeError("Preview exceeds upload allowance");
    }
    triangles += indices.length / 3;
    return {
      id: parseLocalId(mesh.id, "/mesh/id"),
      part: parseLocalId(mesh.part, "/mesh/part"),
      slot: parseLocalId(mesh.slot, "/mesh/slot"),
      appearance: parseSymbol(mesh.appearance, "/mesh/appearance"),
      positions,
      normals,
      indices,
    };
  });
  if (triangles !== logicalCount(reply.triangles) || triangles > 12000)
    throw new RangeError("Preview triangle allowance mismatch");
  return {
    kind: "preview.chair.result",
    digest: logicalDigest(reply.digest),
    traceId,
    bounds,
    meshes,
    triangles,
  };
}
