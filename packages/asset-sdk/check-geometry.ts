import type { AssetRig } from "./rig";
import { rigBuffers } from "./check-rig";
import type { AssetBounds, AssetLod } from "./construction";
import type { ConstructionIndex } from "./check-construction";
import type { GeometryBatch } from "./geometry";
import { budget, choice, indexIds, integer, invalid, positive } from "./check-values";

/** Counts and actual bounds observed from CPU buffers. */
export interface GeometryReport {
  /** Sum of vertex tuples across draw batches. */ readonly vertices: number;
  /** Number of indexed triangles. */ readonly triangles: number;
  /** Total unique transferable backing buffer bytes, including unused view capacity. */ readonly bytes: number;
  /** Actual asset-space bounds. Undefined for an intentionally geometry-free output. */ readonly bounds?: AssetBounds;
}

/** Bounds accumulated as double-precision samples are visited. */
interface Extents {
  /** Smallest XYZ observed. */ readonly min: [number, number, number];
  /** Largest XYZ observed. */ readonly max: [number, number, number];
}

const axes = [0, 1, 2] as const;

/** @param array - Typed numeric buffer. @param index - Accessible value offset. @returns Actual value. */
function valueAt(array: Float32Array | Uint16Array | Uint32Array, index: number): number {
  const result = array[index];
  if (result === undefined) invalid("/geometry", "Geometry index exceeds typed buffer");
  return result;
}

/**
 * Check geometry independently of provider reported capability, topology or
 * bounds. First reserve the actual backing memory and triangle work, then
 * inspect samples. LOD declarations cannot waive the host's resource cap.
 * @param batches - Actual emitted CPU buffers for the selected level.
 * @param level - Prepared provider-authored LOD declaration.
 * @param construction - Independently validated prepared references.
 * @param limits - Bounded maximum work and output bytes from the host.
 * @param rig - Optional motion library for the requested representation.
 * @returns Measured geometry report without renderer-owned objects.
 */
export function checkGeometry(
  batches: readonly GeometryBatch[],
  level: AssetLod,
  construction: ConstructionIndex,
  limits: { readonly bytes: number; readonly triangles: number; readonly records: number },
  rig?: AssetRig,
): GeometryReport {
  if (batches.length > limits.records) budget("/geometry", "Geometry batch budget exceeded");
  indexIds(batches, "/geometry");
  const buffers = new Set<ArrayBuffer>();
  let triangles = 0;
  let vertices = 0;
  let bytes = 0;
  let ranges = 0;
  for (const item of batches) {
    const path = "/geometry/" + item.id;
    if (
      !(item.positions instanceof Float32Array) ||
      !(item.normals instanceof Float32Array) ||
      !(item.indices instanceof Uint16Array || item.indices instanceof Uint32Array)
    )
      invalid(path, "Unexpected geometry buffer type");
    if (
      item.positions.length === 0 ||
      item.positions.length % 3 !== 0 ||
      item.normals.length !== item.positions.length ||
      item.indices.length === 0 ||
      item.indices.length % 3 !== 0
    )
      invalid(path, "Invalid geometry buffer cardinality");
    vertices += item.positions.length / 3;
    triangles += item.indices.length / 3;
    ranges += item.surfaces.length;
    if (triangles > Math.min(level.maxTriangles, limits.triangles) || ranges > limits.records)
      budget(path, "Geometry triangle or range budget exceeded");
    const arrays: (Float32Array | Uint16Array | Uint32Array)[] = [
      item.positions,
      item.normals,
      item.indices,
    ];
    choice(item.mapping.kind, ["uv0", "triplanar"], path + "/mapping/kind");
    if (item.mapping.kind === "uv0") {
      if (
        !(item.mapping.uv instanceof Float32Array) ||
        item.mapping.uv.length !== 2 * (item.positions.length / 3)
      )
        invalid(path + "/uv", "Expected one UV pair per vertex");
      arrays.push(item.mapping.uv);
    } else positive(item.mapping.metresPerUnit, path + "/mapping");
    for (const array of arrays) {
      // Charge backing stores rather than view sizes. Retaining a 1 KiB
      // view into a much larger buffer still retains the entire allocation.
      if (!(array.buffer instanceof ArrayBuffer))
        invalid(path, "Builder buffers must use transferable ownership");
      if (buffers.has(array.buffer)) continue;
      buffers.add(array.buffer);
      bytes += array.buffer.byteLength;
      if (bytes > Math.min(level.maxBytes, limits.bytes))
        budget(path, "Geometry allocation exceeds byte budget");
    }
  }
  // A typed view can share a backing store with ordinary geometry. Charge
  // each store exactly once regardless of how many tracks or draws use it.
  for (const buffer of rigBuffers(
    rig,
    batches,
    Math.min(level.maxBytes, limits.bytes),
    limits.records,
  )) {
    if (!buffers.has(buffer)) bytes += buffer.byteLength;
  }
  if (bytes > Math.min(level.maxBytes, limits.bytes))
    budget("/geometry", "Geometry and rig exceed byte budget");
  const bounds: Extents = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };
  const covered = new Set<string>();
  for (const item of batches) inspectBatch(item, construction, bounds, covered);
  if (level.exactParts.some((part) => !covered.has(part)))
    invalid("/geometry/surfaces", "Requested exact LOD part has no emitted surface");
  return { vertices, triangles, bytes, ...(vertices === 0 ? {} : { bounds }) };
}

/**
 * @param item - Preflighted batch with bounded backing stores.
 * @param construction - Validated material slots and owning parts.
 * @param bounds - Mutable local accumulator, discarded on failure.
 * @param covered - Actual exact part coverage discovered from surface bindings.
 */
function inspectBatch(
  item: GeometryBatch,
  construction: ConstructionIndex,
  bounds: Extents,
  covered: Set<string>,
): void {
  const { positions, normals, indices } = item;
  const path = "/geometry/" + item.id;
  for (let i = 0; i < positions.length; i += 3) {
    for (const axis of axes) {
      const position = valueAt(positions, i + axis);
      if (!Number.isFinite(position)) invalid(path + "/positions", "Nonfinite mesh vertex");
    }
    const squared =
      valueAt(normals, i) ** 2 + valueAt(normals, i + 1) ** 2 + valueAt(normals, i + 2) ** 2;
    if (!Number.isFinite(squared) || Math.abs(squared - 1) > 1e-3)
      invalid(path + "/normals", "Mesh normal must have unit length");
  }
  if (item.mapping.kind === "uv0" && !item.mapping.uv.every(Number.isFinite))
    invalid(path + "/uv", "Nonfinite texture coordinate");
  for (let i = 0; i < indices.length; i += 3)
    checkTriangle(positions, normals, indices, i, path, bounds);
  let next = 0;
  for (const range of item.surfaces) {
    integer(range.firstIndex, path + "/surfaces");
    integer(range.indexCount, path + "/surfaces", 3);
    const slot = construction.slots.get(range.slot);
    if (
      slot === undefined ||
      range.firstIndex !== next ||
      range.indexCount % 3 !== 0 ||
      range.indexCount > indices.length - next
    )
      invalid(path + "/surfaces", "Invalid surface slot or triangle partition");
    covered.add(slot.part);
    next += range.indexCount;
  }
  if (next !== indices.length) invalid(path + "/surfaces", "Unmapped geometry indices");
}

/**
 * The cross product is proportional to double triangle area. A zero result
 * means duplicate or collinear vertices. Float32 endpoints are promoted to
 * binary64 before subtraction so local rounding cannot create area here.
 * @param positions - Validated packed XYZ buffer.
 * @param normals - Packed outward unit directions.
 * @param indices - Preflighted unsigned index buffer.
 * @param offset - First index of this triangle.
 * @param path - Diagnostic scope of the affected batch.
 * @param bounds - Only vertices of actual indexed triangles can substantiate the envelope.
 */
function checkTriangle(
  positions: Float32Array,
  normals: Float32Array,
  indices: Uint16Array | Uint32Array,
  offset: number,
  path: string,
  bounds: Extents,
): void {
  const a = 3 * valueAt(indices, offset),
    b = 3 * valueAt(indices, offset + 1),
    c = 3 * valueAt(indices, offset + 2);
  if (a >= positions.length || b >= positions.length || c >= positions.length)
    invalid(path + "/indices", "Triangle references missing vertex");
  const abx = valueAt(positions, b) - valueAt(positions, a),
    aby = valueAt(positions, b + 1) - valueAt(positions, a + 1),
    abz = valueAt(positions, b + 2) - valueAt(positions, a + 2);
  const acx = valueAt(positions, c) - valueAt(positions, a),
    acy = valueAt(positions, c + 1) - valueAt(positions, a + 1),
    acz = valueAt(positions, c + 2) - valueAt(positions, a + 2);
  const x = aby * acz - abz * acy,
    y = abz * acx - abx * acz,
    z = abx * acy - aby * acx;
  if (x === 0 && y === 0 && z === 0) invalid(path + "/indices", "Degenerate emitted triangle");
  // A front-facing triangle's winding and its interpolated normal at the
  // barycentre must agree. This allows normal smoothing across edges while
  // detecting reversed triangles and reflected imports without winding repair.
  const alignment =
    x * (valueAt(normals, a) + valueAt(normals, b) + valueAt(normals, c)) +
    y * (valueAt(normals, a + 1) + valueAt(normals, b + 1) + valueAt(normals, c + 1)) +
    z * (valueAt(normals, a + 2) + valueAt(normals, b + 2) + valueAt(normals, c + 2));
  if (alignment <= 0) invalid(path + "/indices", "Triangle winding disagrees with surface normals");
  for (const axis of axes) {
    const p = valueAt(positions, a + axis),
      q = valueAt(positions, b + axis),
      r = valueAt(positions, c + axis);
    bounds.min[axis] = Math.min(bounds.min[axis], p, q, r);
    bounds.max[axis] = Math.max(bounds.max[axis], p, q, r);
  }
}
