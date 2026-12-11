import { canonicalHash, ContractFault, parseDurableId, parseLocalId } from "@scenurgy/contracts";
import type { DurableId, LocalId } from "@scenurgy/contracts";
import { isSurfaceCell, surfaceCellMetres, surfaceGridVersion } from "./surface-demand";
import type { SurfaceCell } from "./surface-demand";

const faceWidthMm = surfaceCellMetres * 1000;
/** Two to 4,096 samples per crossing; fail before copying or sorting any oversized buffer. */
const maxSamples = 4096;

/** One ordinate in a polyline on the shared face; no renderer-relative offsets or LOD sampling. */
export interface FaceSample {
  /** Along increasing frame Z for an X-normal face, increasing X for a Z-normal face. */
  readonly alongMm: number;
  /** Frame-local elevation in exact millimetres, not a terrain/water material attribute. */
  readonly heightMm: number;
}

/** Producer-assigned logical identity. Consumers never invent slots from their own mesh order. */
export interface SurfaceCrossing {
  readonly frame: DurableId;
  readonly feature: DurableId;
  /** A feature can cross the same face twice. A slot identifies one crossing, not a vertex index. */
  readonly slot: LocalId;
  /** Monotonic revision supplied by the existing plan authority, not part of the logical key. */
  readonly revision: number;
}

/** Immutable checked polyline for one named crossing; the plan owner handles conflict resolution. */
export interface SurfaceFaceSnapshot extends SurfaceCrossing {
  readonly grid: typeof surfaceGridVersion;
  /** Face between the lower cell and its +X or +Z neighbor. */
  readonly axis: "x" | "z";
  readonly lower: SurfaceCell;
  readonly samples: readonly FaceSample[];
  /** Stable logical address, independent of arrival order, elevation updates and plan revision. */
  readonly key: string;
  /** Pin of key, revision and ordered sample data; a stale worker must not reuse the old pin. */
  readonly digest: string;
}

/**
 * Freeze one finite section of a shared border before its two neighbors build.
 * Both sides describe samples in the same increasing frame-axis convention.
 * Treat the input as a set: repeated ordinates are ambiguous even if both heights match.
 * @param first - First incident tile in the crossing's frame.
 * @param second - Other incident tile (same frame); diagonal contacts are corner contracts, not faces.
 * @param crossing - Stable producer-supplied identity and revision.
 * @param profile - Unordered cross-section ordinates in signed integer millimetres.
 * @returns Snapshot pinned with the project's canonical JSON-array SHA-256 convention.
 */
export async function prepareSurfaceFace(
  first: SurfaceCell,
  second: SurfaceCell,
  crossing: SurfaceCrossing,
  profile: readonly FaceSample[],
): Promise<SurfaceFaceSnapshot> {
  if (!isSurfaceCell(first) || !isSurfaceCell(second))
    throw new ContractFault("InvalidRequirement", "/cells", "Invalid surface cell");
  const dx = second.x - first.x,
    dz = second.z - first.z;
  if (Math.abs(dx) + Math.abs(dz) !== 1)
    throw new ContractFault("InvalidRequirement", "/cells", "Expected two face-adjacent cells");
  if (profile.length > maxSamples)
    throw new ContractFault("BudgetExceeded", "/samples", "Face profile exceeds the sample budget");
  if (profile.length < 2)
    throw new ContractFault(
      "InvalidRequirement",
      "/samples",
      "At least two profile samples are required",
    );
  const frame = parseDurableId(crossing.frame, "/frame"),
    feature = parseDurableId(crossing.feature, "/feature");
  const slot = parseLocalId(crossing.slot, "/slot"),
    revision = crossing.revision === 0 ? 0 : crossing.revision;
  if (!Number.isSafeInteger(revision) || revision < 0)
    throw new ContractFault("InvalidRequirement", "/revision", "Invalid plan revision");
  const axis = dx === 0 ? "z" : "x";
  const lower = Object.freeze({
    x: Math.min(first.x, second.x) || 0,
    z: Math.min(first.z, second.z) || 0,
  });
  // Detach *all* inputs before the first await. The caller may recycle its
  // worker buffers or mutable projection while the asynchronous digest runs.
  const samples = Array.from(profile, (point, index) => {
    if (
      !Number.isInteger(point.alongMm) ||
      point.alongMm < 0 ||
      point.alongMm > faceWidthMm ||
      !Number.isSafeInteger(point.heightMm)
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/samples/" + String(index),
        "Invalid surface profile sample",
      );
    return Object.freeze({ alongMm: point.alongMm || 0, heightMm: point.heightMm || 0 });
  }).sort((a, b) => a.alongMm - b.alongMm);
  for (let i = 1; i < samples.length; i++)
    if (samples[i]?.alongMm === samples[i - 1]?.alongMm)
      throw new ContractFault("InvalidRequirement", "/samples", "Duplicate sample ordinate");
  Object.freeze(samples);
  // Separate address from content: a later revision cannot silently replace an
  // earlier mesh input, and an elevation edit cannot mint a second logical crossing.
  const key = await canonicalHash([
    "surface-face/v1",
    frame,
    surfaceGridVersion,
    axis,
    lower.x,
    lower.z,
    feature,
    slot,
  ]);
  const digest = await canonicalHash([
    "surface-height-profile-mm/v1",
    key,
    revision,
    samples.map((p) => [p.alongMm, p.heightMm]),
  ]);
  return Object.freeze({
    grid: surfaceGridVersion,
    frame,
    feature,
    slot,
    revision,
    axis,
    lower,
    samples,
    key,
    digest,
  });
}

/**
 * Read one authoritative profile in this tile's local coordinates, preserving order.
 * Heights retain the frame's Y origin. The lower cell sees its positive boundary;
 * its neighbor sees the same mesh edge at zero. No mesh, collider or coverage proof is implied.
 * @param face - Previously validated snapshot for this frame and pinned revision.
 * @param frame - Frame of the consuming tile; coordinates alone are not identity.
 * @param tile - Tile requesting the edge; unrelated tiles cannot use the snapshot.
 * @returns Local XYZ points in integer millimetres, directly convertible to GPU-relative metres.
 */
export function tileFaceSamples(
  face: SurfaceFaceSnapshot,
  frame: DurableId,
  tile: SurfaceCell,
): readonly (readonly [number, number, number])[] {
  if (frame !== face.frame)
    throw new ContractFault("InvalidRequirement", "/frame", "Face belongs to a different frame");
  const stepX = face.axis === "x" ? 1 : 0,
    stepZ = 1 - stepX;
  const dx = tile.x - face.lower.x,
    dz = tile.z - face.lower.z;
  const lower = dx === 0 && dz === 0;
  if (!lower && (dx !== stepX || dz !== stepZ))
    throw new ContractFault("InvalidRequirement", "/tile", "Tile does not share this face");
  const side = lower ? faceWidthMm : 0;
  return Object.freeze(
    face.samples.map(({ alongMm, heightMm }) => {
      const xyz: [number, number, number] = [
        stepX === 1 ? side : alongMm,
        heightMm,
        stepZ === 1 ? side : alongMm,
      ];
      return Object.freeze(xyz);
    }),
  );
}
