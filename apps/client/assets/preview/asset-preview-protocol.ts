import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SurfaceRange } from "@scenurgy/asset-sdk";
import type { LocalId, QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import type { TraceCarrier } from "@scenurgy/telemetry";
import { isWorkerTrace } from "../../compute/compute-protocol";
import { logicalCount, logicalDigest, logicalFields } from "../../compute/logic/logic-input";

/** Controls common to the furniture operation previews. */
interface FurnitureFinish {
  /** Resolved frame treatment. */ readonly wood: "oak" | "walnut";
  /** Selected provider-owned level. */ readonly level: 0 | 1;
}

/** Construction family discriminates across provider codecs. */
type FurniturePreviewChoice = FurnitureFinish &
  (
    | { readonly object: "chair"; readonly style: "ladder" | "upholstered" }
    | { readonly object: "table"; readonly style: "apron" | "trestle" }
  );

/** Isolated provider forms covering the currently materialized operation families. */
export type AssetPreviewChoice =
  | FurniturePreviewChoice
  | {
      readonly object: "courier";
      readonly livery: "survey" | "rescue";
      readonly level: 0 | 1;
    }
  | {
      readonly object: "tidemark";
      readonly finish: "postal" | "harbor";
      readonly level: 0 | 1;
    };

/** Bounded preview-only task. It has no World mutation authority. */
export type AssetPreviewWork = AssetPreviewChoice & {
  /** Dispatch discriminator. */ readonly kind: "preview.asset";
  /** Wire format version. */ readonly schemaVersion: 1;
  /** Main realm's explicit parent trace. */ readonly trace: TraceCarrier;
};

/** Index interval bound to one checked semantic part and one visible appearance. */
export interface PreviewSurface extends SurfaceRange {
  /** Owner from the slot table, not the Babylon mesh's display name. */ readonly part: LocalId;
  /** Resolved appearance ID from construction. */ readonly appearance: QualifiedSymbol;
}

/** One transferable vertex/index buffer set; adjacent slots need no duplicate mesh. */
export interface PreviewMesh {
  /** Stable draw batch key. */ readonly id: LocalId;
  /** Triangle-aligned, ordered, complete partition of the index buffer. */ readonly surfaces: readonly PreviewSurface[];
  /** Packed asset-local vertex positions. */ readonly positions: Float32Array;
  /** Packed vertex normals. */ readonly normals: Float32Array;
  /** Checked unsigned indices. */ readonly indices: Uint16Array | Uint32Array;
}

/** Stable construction attribution independent of visible buffers. */
export interface PreviewPart {
  /** Owner-relative part identity. */ readonly id: LocalId;
  /** Registered semantics of the part itself. */ readonly type: QualifiedSymbol;
  /** Parent in the same recipe, omitted for a root. */ readonly parent?: LocalId;
  /** Actual attachment and support interfaces exported by this part. */ readonly ports: readonly LocalId[];
}

/** Geometry kept separate from the provider recipe and authoring context. */
export interface AssetPreviewReply {
  /** Reply discriminant. */ readonly kind: "asset.preview.result";
  /** Worker recomputed immutable recipe pin. */ readonly digest: string;
  /** Original solve trace across browser realms. */ readonly traceId: string;
  /** Asset frame limits used to position the preview camera. */ readonly bounds: {
    readonly min: Vec3;
    readonly max: Vec3;
  };
  /** Actually emitted visible parts. */ readonly meshes: readonly PreviewMesh[];
  /** Semantic construction metadata used to attribute actual rendered hits. */ readonly parts: readonly PreviewPart[];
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
    value.kind === "preview.asset" &&
    "schemaVersion" in value &&
    value.schemaVersion === 1 &&
    "object" in value &&
    ((value.object === "courier" &&
      "livery" in value &&
      (value.livery === "survey" || value.livery === "rescue")) ||
      (value.object === "tidemark" &&
        "finish" in value &&
        (value.finish === "postal" || value.finish === "harbor")) ||
      ("style" in value &&
        "wood" in value &&
        (value.wood === "oak" || value.wood === "walnut") &&
        ((value.object === "chair" &&
          (value.style === "ladder" || value.style === "upholstered")) ||
          (value.object === "table" && (value.style === "apron" || value.style === "trestle"))))) &&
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
  const reply = logicalFields(raw, [
    "kind",
    "digest",
    "traceId",
    "bounds",
    "meshes",
    "triangles",
    "parts",
  ]);
  if (
    reply.kind !== "asset.preview.result" ||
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
  const slotOwners = new Map<LocalId, Pick<PreviewSurface, "part" | "appearance">>();
  let surfaceCount = 0;
  const meshes = reply.meshes.map((rawMesh: unknown): PreviewMesh => {
    const mesh = logicalFields(rawMesh, ["id", "surfaces", "positions", "normals", "indices"]);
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
    // Validate the compact partition again before assigning GPU submeshes.
    // Unlike deep triangle checks this loop is bounded by the draw budget.
    if (
      !Array.isArray(mesh.surfaces) ||
      mesh.surfaces.length === 0 ||
      mesh.surfaces.length > 128 - surfaceCount
    )
      throw new RangeError("Invalid preview surface budget");
    let next = 0;
    const surfaces = mesh.surfaces.map((rawRange: unknown): PreviewSurface => {
      const entry = logicalFields(rawRange, [
        "firstIndex",
        "indexCount",
        "slot",
        "part",
        "appearance",
      ]);
      const firstIndex = logicalCount(entry.firstIndex);
      const indexCount = logicalCount(entry.indexCount);
      if (
        firstIndex !== next ||
        indexCount === 0 ||
        indexCount % 3 !== 0 ||
        indexCount > indices.length - next
      )
        throw new RangeError("Invalid preview surface partition");
      next += indexCount;
      const slot = parseLocalId(entry.slot, "/surface/slot");
      const part = parseLocalId(entry.part, "/surface/part");
      const appearance = parseSymbol(entry.appearance, "/surface/appearance");
      const prior = slotOwners.get(slot);
      if (prior !== undefined && (prior.part !== part || prior.appearance !== appearance))
        throw new RangeError("Inconsistent preview surface identity");
      slotOwners.set(slot, { part, appearance });
      return { firstIndex, indexCount, slot, part, appearance };
    });
    if (next !== indices.length) throw new RangeError("Incomplete preview surface partition");
    surfaceCount += surfaces.length;
    triangles += indices.length / 3;
    return {
      id: parseLocalId(mesh.id, "/mesh/id"),
      surfaces,
      positions,
      normals,
      indices,
    };
  });
  const parts = decodeParts(reply.parts);
  const ids = new Set(parts.map((part) => part.id));
  if (
    new Set(meshes.map((mesh) => mesh.id)).size !== meshes.length ||
    meshes.some((mesh) => mesh.surfaces.some((range) => !ids.has(range.part)))
  )
    throw new RangeError("Preview draw has no unique construction attribution");
  if (triangles !== logicalCount(reply.triangles) || triangles > 12000)
    throw new RangeError("Preview triangle allowance mismatch");
  return {
    kind: "asset.preview.result",
    digest: logicalDigest(reply.digest),
    traceId,
    bounds,
    meshes,
    parts,
    triangles,
  };
}

/**
 * Bound the hierarchy before any picker follows its links. The worker has
 * already verified its general SDK construction references.
 * @param raw - Small metadata table from the matched preview job.
 * @returns Typed validated construction records.
 */
function decodeParts(raw: unknown): readonly PreviewPart[] {
  if (!Array.isArray(raw) || raw.length > 32)
    throw new RangeError("Preview part table exceeds budget");
  const parts = raw.map((entry: unknown): PreviewPart => {
    const part = logicalFields(entry, ["id", "type", "ports"], ["parent"]);
    if (!Array.isArray(part.ports) || part.ports.length > 16)
      throw new RangeError("Preview port table exceeds budget");
    return {
      id: parseLocalId(part.id, "/part/id"),
      type: parseSymbol(part.type, "/part/type"),
      ...(part.parent === undefined ? {} : { parent: parseLocalId(part.parent, "/part/parent") }),
      ports: part.ports.map((port: unknown) => parseLocalId(port, "/part/ports")),
    };
  });
  const index = new Map(parts.map((part) => [part.id, part]));
  if (index.size !== parts.length) throw new RangeError("Duplicate preview part ID");
  for (const part of parts) {
    const visited = new Set([part.id]);
    let parent = part.parent;
    while (parent !== undefined) {
      const ancestor = index.get(parent);
      if (ancestor === undefined || visited.has(parent))
        throw new RangeError("Invalid preview part hierarchy");
      visited.add(parent);
      parent = ancestor.parent;
    }
  }
  return parts;
}
