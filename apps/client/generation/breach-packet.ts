import type { BuildingDelta } from "@scenurgy/asset-runtime";
import type { ProjectedMesh } from "@scenurgy/generation-pack";
import { measureBuilding } from "./packet";

/** Immutable draws are represented by positions in this request alone.
 * A removed draw has no entry. Surviving draws remain in construction order. */
type Reply = Omit<BuildingDelta, "meshes"> & {
  /** Original batch index or a fully rebuilt native batch. */
  readonly meshes: readonly (number | ProjectedMesh)[];
};

/** @param source - Worker clone of the exact lease selected at impact.
 * @param delta - Worker result. Unchanged draws must retain object identity.
 * @returns Reply plus the unique backing stores reachable from changed draws.
 * Validate the entire remnant before omitting any stream. The receiving end
 * still charges all surviving geometry against the session budget. */
export function packBreach(source: readonly ProjectedMesh[], delta: BuildingDelta) {
  const originals = new Set(source);
  let cursor = 0;
  const { transfers } = measureBuilding(delta.meshes, true);
  const edited = new Set<ArrayBufferLike>();
  const meshes = delta.meshes.map((m) => {
    if (originals.has(m)) {
      // The same mesh may occur twice. The monotone cursor both preserves
      // multiplicity and bounds the combined searches to one source pass.
      const index = source.indexOf(m, cursor);
      if (index < 0) throw Error("Reordered building draws");
      cursor = index + 1;
      return index;
    }
    for (const data of [m.positions, m.normals, m.colors, m.indices])
      if (data) edited.add(data.buffer);
    return m;
  });
  const output: Reply = { ...delta, meshes };
  return { output, transfers: transfers.filter((t) => edited.has(t)) };
}

/** @param source - Current render lease, never detached by a submission.
 * @param value - Untrusted result for this specific pool ticket.
 * @returns Reassembled native stock and its full memory charge. Reject reused,
 * missing and reordered source indices before modifying any resident state. */
export function restoreBreach(source: readonly ProjectedMesh[], value: unknown) {
  if (!value || typeof value !== "object") throw Error("Missing building replacement");
  const delta = value as Reply;
  // This is a wire tag. The trusted domain type narrows it to true, but
  // a worker message may still carry false or a non-Boolean scalar.
  const upright: unknown = delta.span?.upright;
  if (
    !Array.isArray(delta.meshes) ||
    !Array.isArray(delta.debris) ||
    (delta.span &&
      (![
        delta.span.x,
        delta.span.z,
        delta.span.yMin,
        delta.span.yMax,
        delta.span.halfWidth,
        delta.span.halfLength,
        delta.span.yaw,
        delta.span.deck,
      ].every(Number.isFinite) ||
        (upright !== undefined && upright !== true) ||
        delta.span.halfWidth <= 0 ||
        delta.span.halfLength <= 0 ||
        delta.span.yMin >= delta.span.yMax)) ||
    delta.debris.length > 48 ||
    !Number.isSafeInteger(delta.changed) ||
    delta.changed < 0 ||
    !Number.isSafeInteger(delta.panes) ||
    delta.panes < 0 ||
    delta.panes > delta.changed ||
    delta.debris.some(
      (b: BuildingDelta["debris"][number]) =>
        typeof b.stock !== "string" ||
        ![b.x, b.z, b.yMin, b.yMax, b.halfWidth, b.halfLength, b.yaw].every(Number.isFinite) ||
        b.halfWidth <= 0 ||
        b.halfLength <= 0 ||
        b.yMax <= b.yMin,
    )
  )
    throw Error("Invalid building replacement");

  if (delta.meshes.length > source.length) throw Error("Excess building batches");
  let removed = 0,
    kept = 0;
  const meshes = delta.meshes.map((entry: number | ProjectedMesh, i: number) => {
    if (typeof entry !== "number") return entry;
    // Each emitted draw replaces at most one original. Deletions can move
    // its output index to the left only, and leave enough room for the tail.
    const part = source[entry];
    if (
      !Number.isSafeInteger(entry) ||
      !part ||
      entry - i < removed ||
      entry - i > source.length - delta.meshes.length
    )
      throw Error("Invalid building batch reference");
    removed = entry - i;
    kept++;
    return part;
  });
  if ((delta.changed === 0) !== (kept === source.length))
    throw Error("Inconsistent building edit count");
  return { delta: { ...delta, meshes }, bytes: measureBuilding(meshes, false).bytes };
}
