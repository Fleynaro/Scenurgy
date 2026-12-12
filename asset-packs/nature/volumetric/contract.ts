import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { GeometryBatch } from "@scenurgy/asset-sdk";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Voxel boundary, supported grades and aperture proof are versioned together. */
export const subtractiveVolumeVersion = "nature:subtractive-volume/v1";
export const volumeLimits = Object.freeze({
  axis: 32,
  cells: 8192,
  boxes: 32,
  faces: 4096,
  absoluteMm: 128000,
});
/** Half-open integer voxel bounds; simultaneous voids are a union, never last-writer-wins. */
export interface VoxelBox {
  readonly min: Vec3;
  readonly max: Vec3;
}
/** Finite materialization grant. Cell indices are local; the origin is in *frame millimetres*.
 * No hidden sampler, out-of-scope feature search, stochastic mutation or global excavation. */
export interface SubtractiveVolume {
  readonly frame: DurableId;
  /** Immutable digest of the authoritative surface, protection and authorized modifications. */
  readonly sourcePin: string;
  readonly originMm: Vec3;
  readonly cellMm: number;
  readonly size: Vec3;
  /** At (x,z), columns[x + nx*z] is the number of occupied cells from the bottom, before carving.
   * Null is unknown rather than permission to replace that column with air. */
  readonly columns: readonly (number | null)[];
  readonly voids: readonly VoxelBox[];
  readonly protected: readonly VoxelBox[];
  /** Caller must enumerate all applicable protections for the whole bounded section. */
  readonly protectedComplete: boolean;
}
/** Rectangular continuous walking profile at one cardinal earth opening. Station indices increase
 * along the named grid axis; direction points from exterior to interior. Gate is a *plane index*.
 * acrossMin / width cover half-open transverse cells; floor is a plane, not a ground cell index. */
export interface TerrainPortal {
  readonly axis: "x" | "z";
  readonly direction: 1 | -1;
  readonly gate: number;
  readonly outsideCells: number;
  readonly insideCells: number;
  readonly acrossMin: number;
  readonly widthCells: number;
  readonly floor: number;
  readonly headroomCells: number;
}
export interface VolumeSurface {
  readonly frame: DurableId;
  readonly sourcePin: string;
  readonly version: typeof subtractiveVolumeVersion;
  readonly geometry: GeometryBatch;
  /** Welded native-contact topology, not an enclosing box or a second semantic claim. */
  readonly collision: Pick<GeometryBatch, "positions" | "indices">;
}
export type VolumeReason =
  | "Inputs"
  | "UnknownColumns"
  | "Protection"
  | "Budget"
  | "Empty"
  | "Provenance"
  | "RenderBoundary"
  | "ContactBoundary"
  | "ProfileScope"
  | "Floor"
  | "Blocked"
  | "Exterior"
  | "Cover"
  | "Rim";
export interface VolumeRefusal {
  readonly kind: "Rejected" | "Unknown" | "BudgetExceeded";
  readonly reason: VolumeReason;
}
export type VolumeBuild = VolumeRefusal | { readonly kind: "Built"; readonly mesh: VolumeSurface };
export interface PortalMetrics {
  readonly kind: "Verified";
  readonly frame: DurableId;
  readonly sourcePin: string;
  readonly lengthMm: number;
  readonly clearWidthMm: number;
  readonly headroomMm: number;
  readonly floorMm: number;
  readonly minCoverMm: number;
  readonly portalPlaneMm: number;
  readonly boundaryFaces: number;
}
export type PortalVerification = VolumeRefusal | PortalMetrics;
/** A transient walk witness derived from the recovered solid and immutable grant. This is not
 * a stored construction or permission to join to a different installation. */
export type TerrainWalkVerification =
  | VolumeRefusal
  | {
      readonly kind: "Verified";
      readonly metrics: PortalMetrics;
      readonly axis: TerrainPortal["axis"];
      readonly direction: TerrainPortal["direction"];
      readonly fromMm: Vec3;
      readonly toMm: Vec3;
    };
export type VolumeOperation =
  | "nature.volume.build"
  | "nature.volume.verify_portal"
  | "nature.volume.verify_network";
/** Existing build/portal callbacks retain their original accepted operation set. A new verifier
 * opts into its own label instead of broadening the argument previously required of old callers. */
export interface VolumeOptions<
  Name extends VolumeOperation = "nature.volume.build" | "nature.volume.verify_portal",
> {
  /** A lower face budget may be requested; the installed ceiling cannot be raised. */
  readonly maxFaces?: number;
  readonly signal?: AbortSignal;
  readonly observe?: (name: Name) => Pick<OperationObservation, "finish">;
}
export type VolumeWork = Pick<VolumeOptions, "maxFaces" | "signal">;
export type Axis = 0 | 1 | 2;
export const axes = [0, 1, 2] as const;
export const uv = [
  [1, 2],
  [2, 0],
  [0, 1],
] as const;
export const denied = (kind: VolumeRefusal["kind"], reason: VolumeReason): VolumeRefusal => ({
  kind,
  reason,
});
/** @param dims - Grid dimensions. @param x - In-bounds X. @param y - In-bounds Y.
 * @param z - In-bounds Z. @returns Linear index with X fastest; no native/OpenGL array layout assumed. */
const isArray = (value: unknown): boolean => Array.isArray(value);
const intVector = (value: unknown): boolean =>
  Array.isArray(value) && value.length === 3 && axes.every((i) => Number.isSafeInteger(value[i]));
export const cellIndex = (dims: Vec3, x: number, y: number, z: number) =>
  x + dims[0] * (y + dims[1] * z);
export interface Field {
  readonly kind: "Field";
  readonly solid: Uint8Array;
  readonly maxFaces: number;
}
/** @param q - Granted complete bounded volume. @param options - Caller work ceiling.
 * @returns One solid/air bit per cell after a protected union subtraction, never partial geometry.
 * Bounds and cost limits precede any buffer allocation. Overlapping requested voids commute. */
export function readField(q: SubtractiveVolume, options: VolumeWork): Field | VolumeRefusal {
  options.signal?.throwIfAborted();
  try {
    parseDurableId(q.frame, "/volume/frame");
  } catch (e) {
    if (e instanceof ContractFault) return denied("Unknown", "Inputs");
    throw e;
  }
  const n = q.size,
    s = q.cellMm,
    lim = volumeLimits;
  if (
    !/^[0-9a-f]{64}$/u.test(q.sourcePin) ||
    ![125, 250, 500, 1000, 2000].includes(s) ||
    ![q.originMm, n].every(intVector) ||
    !axes.every(
      (i) =>
        n[i] > 0 &&
        q.originMm[i] % 125 === 0 &&
        Math.max(Math.abs(q.originMm[i]), Math.abs(q.originMm[i] + n[i] * s)) <= lim.absoluteMm,
    ) ||
    !isArray(q.voids) ||
    !isArray(q.protected) ||
    !isArray(q.columns)
  )
    return denied("Unknown", "Inputs");
  const count = n[0] * n[1] * n[2],
    limit = options.maxFaces ?? lim.faces;
  if (!Number.isSafeInteger(limit) || limit < 0) return denied("Unknown", "Inputs");
  if (
    n.some((v) => v > lim.axis) ||
    count > lim.cells ||
    q.voids.length + q.protected.length > lim.boxes
  )
    return denied("BudgetExceeded", "Budget");
  if (!q.protectedComplete) return denied("Unknown", "Protection");
  if (
    q.columns.length !== n[0] * n[2] ||
    Array.from(q.columns).some((h) => h == null || !Number.isInteger(h) || h < 0 || h > n[1])
  )
    return denied("Unknown", "UnknownColumns");
  const boxes: readonly VoxelBox[] = [...q.voids, ...q.protected];
  if (boxes.some((b) => !validBox(b, n))) return denied("Unknown", "Inputs");
  for (const cut of q.voids)
    if (
      q.protected.some((keep: VoxelBox) =>
        axes.every((i) => cut.min[i] < keep.max[i] && keep.min[i] < cut.max[i]),
      )
    )
      return denied("Rejected", "Protection");
  const solid = new Uint8Array(count);
  for (let z = 0; z < n[2]; z++)
    for (let y = 0; y < n[1]; y++)
      for (let x = 0; x < n[0]; x++)
        solid[cellIndex(n, x, y, z)] = y < Number(q.columns[x + n[0] * z]) ? 1 : 0;
  for (const b of q.voids)
    for (let z = b.min[2]; z < b.max[2]; z++)
      for (let y = b.min[1]; y < b.max[1]; y++)
        for (let x = b.min[0]; x < b.max[0]; x++) solid[cellIndex(n, x, y, z)] = 0;
  return { kind: "Field", solid, maxFaces: Math.min(limit, lim.faces) };
}
/** @param b - Detached box. @param n - Per-axis dimensions. @returns Whether its positive half-open
 * extent is entirely inside the site; clipping an unauthorized carve would change its meaning. */
function validBox(b: VoxelBox | undefined, n: Vec3): boolean {
  return Boolean(
    b &&
      [b.min, b.max].every(intVector) &&
      axes.every((i) => b.min[i] >= 0 && b.min[i] < b.max[i] && b.max[i] <= n[i]),
  );
}
/** @param options - Optional operation-scoped observation and cancellation. @param name - Stable phase.
 * @param run - Synchronous bounded computation. @returns Original result even if the exporter fails. */
export function observed<
  T extends {
    readonly kind: VolumeBuild["kind"] | "Verified";
    readonly boundaryFaces?: number;
    readonly cycleRank?: number;
    readonly reason?: string;
    readonly graph?: { readonly nodes: readonly unknown[]; readonly edges: readonly unknown[] };
  },
  Name extends VolumeOperation,
>(options: VolumeOptions<Name>, name: Name, run: () => T): T {
  options.signal?.throwIfAborted();
  let span: Pick<OperationObservation, "finish"> | undefined, result: T | undefined;
  try {
    span = options.observe?.(name);
  } catch {
    /* Diagnostics cannot grant excavation rights. */
  }
  try {
    result = run();
    options.signal?.throwIfAborted();
    return result;
  } finally {
    try {
      span?.finish(
        options.signal?.aborted
          ? "cancelled"
          : result?.kind === "Built" || result?.kind === "Verified"
            ? "ok"
            : "error",
        options.signal?.aborted
          ? "Cancelled"
          : name === "nature.volume.verify_network"
            ? (result?.reason ?? result?.kind)
            : result?.kind,
        result?.kind === "Verified" && result.boundaryFaces !== undefined
          ? {
              "scenurgy.volume.faces": result.boundaryFaces,
              ...(result.graph && result.cycleRank !== undefined
                ? {
                    "scenurgy.network.chambers": result.graph.nodes.length,
                    "scenurgy.network.passages": result.graph.edges.length,
                    "scenurgy.network.cycles": result.cycleRank,
                  }
                : {}),
            }
          : {},
      );
    } catch {
      /* No exporter dependency. */
    }
  }
}
