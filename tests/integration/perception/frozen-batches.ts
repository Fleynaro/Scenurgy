import { createHash } from "node:crypto";
import { canonicalJson } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { validateAssetBounds } from "@scenurgy/asset-sdk";
import type { GeometryBatch, LocalPose } from "@scenurgy/asset-sdk";
import { captureTriangles, validPoint } from "../../../apps/client/perception/geometry";
import type { OpticalTriangle } from "../../../apps/client/perception/geometry";
import { opticalWorkerLimits as limits } from "../../../apps/client/perception/worker/wire";
import type { WorkerOpticalSnapshot } from "../../../apps/client/perception/worker/wire";

/** Independent owner ledger from the one committed World batch. */
export type Resident = { id: DurableId; pose: LocalPose; digest: string };

/** @param value - Control data, deliberately not a typed buffer. @returns Canonical UTF-8 bytes. */
export const bytes = (value: unknown) => new TextEncoder().encode(canonicalJson(value));

/** @param header - Stable identities, stream lengths, index format and mapping.
 * @param arrays - Exact emitted vertex streams and ordered indices.
 * @returns Integrity commitment, not an authorization token. The closed-over
 * source ledger, not caller-supplied metadata, grants per-segment candidates. */
export function digest(header: unknown, arrays: readonly ArrayBufferView[] = []) {
  const hash = createHash("sha256").update(bytes(header));
  for (const stream of arrays)
    hash.update(new Uint8Array(stream.buffer, stream.byteOffset, stream.byteLength));
  return hash.digest("hex");
}

/** @param triangles - All emitted, SDK-checked triangles of a complete physical batch.
 * @returns Closed box in the same double-precision transformed frame as intersection.
 * The view is allowed no projected screen bounds, inward rounding, or collider proxy. */
function enclose(triangles: readonly OpticalTriangle[]) {
  const min: [number, number, number] = [Infinity, Infinity, Infinity];
  const max: [number, number, number] = [-Infinity, -Infinity, -Infinity];
  for (const face of triangles)
    for (const axis of [0, 1, 2] as const) {
      min[axis] = Math.min(min[axis], face.bounds.min[axis]);
      max[axis] = Math.max(max[axis], face.bounds.max[axis]);
    }
  return { min, max };
}

/** @param batch - Whole emitted batch. @returns All actual buffer slices, not just triangle positions. */
function streams(batch: GeometryBatch) {
  const { positions, normals, indices, mapping } = batch;
  return [positions, normals, indices, ...(mapping.kind === "uv0" ? [mapping.uv] : [])];
}

/**
 * Offline certificate prototype. This full reference capture is NOT the bounded
 * optical worker: it models trusted evidence at complete LOD0 materialization.
 * No arbitrary caller-authored box, partial BuiltAsset, or coarse image can supply it.
 * Keep the proof narrow: one distinct opaque slot per batch; other stock needs
 * a full-slot convention, especially for transmissive sheets. Refuse it outright.
 * @param snapshot - Verified materializations and complete coverage at this exact stamp.
 * @param ledger - All independently published owners (including nontargets).
 * @returns Detached checked triangles and one receipt per original physical batch.
 */
export function freezeBatches(snapshot: WorkerOpticalSnapshot, ledger: readonly Resident[]) {
  const { instances } = snapshot;
  const stamp = structuredClone(snapshot.stamp),
    covered = structuredClone(snapshot.covered);
  if (
    instances.length !== ledger.length ||
    instances.length > limits.instances ||
    new Set(ledger.map((s) => s.id)).size !== ledger.length ||
    covered.length > limits.cells
  )
    throw Error("Incomplete owner or coverage ledger");
  for (const box of covered) {
    validateAssetBounds(box, "/coverage");
    if (!validPoint(box.min) || !validPoint(box.max)) throw Error("Invalid optical cell");
  }
  const checked = captureTriangles(instances);
  const groups = new Map<string, OpticalTriangle[]>();
  for (const tri of checked) {
    if (tri.response.kind !== "opaque") throw Error("Unsupported optical convention");
    const id = canonicalJson([tri.face.instance, tri.face.slot]);
    const group = groups.get(id) ?? [];
    group.push(tri);
    groups.set(id, group);
  }
  const backing = new Set<ArrayBufferLike>();
  let buffers = 0;
  const batches = instances.flatMap(({ id, pose, prepared, built }) => {
    const resident = ledger.find((r) => r.id === id);
    if (
      !resident ||
      resident.digest !== prepared.digest ||
      canonicalJson(pose) !== canonicalJson(resident.pose)
    )
      throw Error("Unbound optical owner");
    return built.geometry.map((batch, ordinal) => {
      const [range] = batch.surfaces;
      if (!range || batch.surfaces.length !== 1) throw Error("Multipart optical batch");
      const key = canonicalJson([id, range.slot]);
      const faces = groups.get(key);
      if (!faces || !faces.length || faces.length * 3 !== batch.indices.length)
        throw Error("Incomplete or shared optical range");
      groups.delete(key);
      const arrays = streams(batch);
      for (const row of arrays) backing.add(row.buffer);
      buffers += arrays.length;
      const header = {
        id,
        ordinal,
        batch: batch.id,
        slot: range.slot,
        bounds: enclose(faces),
        count: faces.length,
        buffers: arrays.length,
        size: arrays.reduce((n, a) => n + a.byteLength, 0),
      };
      const hash = digest(
        {
          header,
          pose,
          catalog: prepared.catalog,
          packageDigest: prepared.packageDigest,
          recipe: prepared.digest,
          level: built.level,
          surfaces: batch.surfaces,
          material: prepared.construction.slots.find((s) => s.id === range.slot),
          mapping: batch.mapping.kind === "uv0" ? "uv0" : batch.mapping,
          lengths: arrays.map((a) => a.byteLength),
          width: batch.indices.BYTES_PER_ELEMENT,
        },
        arrays,
      );
      return { record: { ...header, hash }, faces };
    });
  });
  if (groups.size) throw Error("Missing optical source range");
  const directory = { stamp, covered, ledger, batches: batches.map((b) => b.record) };
  const source = {
    bytes: [...backing].reduce((n, a) => n + a.byteLength, 0),
    buffers,
    triangles: checked.length,
    batches: batches.length,
    metadata: bytes(directory).length,
    hash: digest(directory),
  };
  return { batches, stamp, covered, source };
}
