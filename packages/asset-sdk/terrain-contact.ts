import { ContractFault, verifyArtifactBytes } from "@scenurgy/contracts";
import type { ContactShape } from "./construction";
import type { GeometryBatch } from "./geometry";

/** Existing SDK mesh pin. This encoding is specifically for static upward-facing terrain contact. */
type MeshPin = Extract<ContactShape, { kind: "mesh" }>;
type SurfaceBuffers = Pick<GeometryBatch, "positions" | "indices">;

/** Host policy is checked before allocating a snapshot, index table or native shape. */
export interface TerrainContactLimits {
  /** Maximum packed resource size, including header. */ readonly bytes: number;
  /** Maximum indexed faces per native shape installation. */ readonly triangles: number;
  /** Absolute local metre limit; callers rebase large world coordinates at activation. */ readonly localMetres: number;
}

/** Fixed version, little-endian XYZ Float32 followed by Uint32 triangle indices. */
const MAGIC = 0x31435453; // "STC1" in file byte order.
const HEADER = 12;

/** @param message - Bounded decoding diagnostic; never includes resource content. */
function invalid(message: string): never {
  throw new ContractFault("InvalidAsset", "/physics/terrain", message);
}

/** @param limits - Trusted profile selected outside provider code. */
function profile(limits: TerrainContactLimits): void {
  if (
    !Number.isSafeInteger(limits.bytes) ||
    limits.bytes < 0 ||
    !Number.isSafeInteger(limits.triangles) ||
    limits.triangles < 0 ||
    !Number.isFinite(limits.localMetres) ||
    limits.localMetres <= 0
  )
    throw new RangeError("Invalid terrain contact profile");
}

/** Compute dimensions with checked widening before reading any table elements. */
function size(vertices: number, indices: number, limits: TerrainContactLimits): number {
  if (
    !Number.isSafeInteger(vertices) ||
    vertices < 3 ||
    vertices > 0xffffffff ||
    !Number.isSafeInteger(indices) ||
    indices < 3 ||
    indices > 0xffffffff ||
    indices % 3 !== 0
  )
    invalid("Invalid contact vertex or index count");
  const bytes = HEADER + 12 * vertices + 4 * indices;
  if (bytes > limits.bytes || indices / 3 > limits.triangles)
    throw new ContractFault(
      "BudgetExceeded",
      "/physics/terrain",
      "Static triangle resource exceeds the activation profile",
    );
  return bytes;
}

/** Validate the actual indexed faces, not provider normals or a render bounding box. */
function validate(data: SurfaceBuffers, limits: TerrainContactLimits): void {
  const p = data.positions;
  for (const value of p)
    if (!Number.isFinite(value) || Math.abs(value) > limits.localMetres)
      invalid("Invalid tile-local coordinate");
  for (let i = 0; i < data.indices.length; i += 3) {
    const a = (data.indices[i] ?? NaN) * 3,
      b = (data.indices[i + 1] ?? NaN) * 3,
      c = (data.indices[i + 2] ?? NaN) * 3;
    if (!(a < p.length && b < p.length && c < p.length))
      invalid("Triangle points outside the pinned vertices");
    const ax = p[a] ?? NaN,
      az = p[a + 2] ?? NaN;
    // The local convention is right-handed, +Y up. Reject a flipped or
    // vertical face; this codec is not a general cave/wall collision format.
    const y = Math.fround(
      ((p[b + 2] ?? NaN) - az) * ((p[c] ?? NaN) - ax) -
        ((p[b] ?? NaN) - ax) * ((p[c + 2] ?? NaN) - az),
    );
    if (!Number.isFinite(y) || y <= 0)
      invalid("Terrain contact requires an upward nondegenerate triangle");
  }
}

/**
 * Pack an explicitly chosen physical topology, preserving its diagonals, perimeter
 * fans and holes. Calling this is NOT authorization to derive contact from an
 * arbitrary visible mesh; the host must accept and retain the resulting pin.
 * @param data - Owned tile-local XYZ and indices, without renderer handles.
 * @param limits - Host's byte, face and local coordinate limits.
 * @returns Resource bytes and the SDK shape descriptor required to install them.
 */
export async function encodeTerrainContact(
  data: SurfaceBuffers,
  limits: TerrainContactLimits,
): Promise<{ readonly shape: MeshPin; readonly bytes: Uint8Array }> {
  profile(limits);
  if (
    !(data.positions instanceof Float32Array) ||
    !(data.indices instanceof Uint32Array || data.indices instanceof Uint16Array)
  )
    invalid("Expected packed Float32 vertices and unsigned 16- or 32-bit indices");
  // Exclude shared buffers: another thread must not rewrite geometry between
  // validation and encoding. Ordinary owned buffers cannot change before the await.
  if (
    !(data.positions.buffer instanceof ArrayBuffer) ||
    !(data.indices.buffer instanceof ArrayBuffer)
  )
    invalid("Expected exclusively owned contact buffers");
  const vertices = data.positions.length / 3,
    indices = data.indices.length;
  const count = size(vertices, indices, limits);
  validate(data, limits);
  const bytes = new Uint8Array(count),
    view = new DataView(bytes.buffer);
  view.setUint32(0, MAGIC, true);
  view.setUint32(4, vertices, true);
  view.setUint32(8, indices, true);
  let offset = HEADER;
  for (const value of data.positions) {
    view.setFloat32(offset, value, true);
    offset += 4;
  }
  for (const index of data.indices) {
    view.setUint32(offset, index, true);
    offset += 4;
  }
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return {
    shape: {
      kind: "mesh",
      digest: Array.from(hash, (b) => b.toString(16).padStart(2, "0")).join(""),
    },
    bytes,
  };
}

/**
 * @param shape - Independently accepted SDK resource pin; never derive it from the bytes being verified.
 * @param bytes - Host-resolved resource, or undefined for a missing pin.
 * @param limits - Current host activation limits.
 * @returns Fresh private arrays ready to install synchronously. No readiness claim is made.
 */
export async function decodeTerrainContact(
  shape: MeshPin,
  bytes: Uint8Array | undefined,
  limits: TerrainContactLimits,
): Promise<SurfaceBuffers> {
  // Snapshot the caller-owned limits before the asynchronous verification boundary.
  const cap = { ...limits };
  profile(cap);
  const snapshot = await verifyArtifactBytes(
    bytes,
    shape.digest,
    cap.bytes,
    "/physics/terrain/resource",
  );
  if (snapshot.length < HEADER) invalid("Truncated terrain header");
  const view = new DataView(snapshot.buffer, snapshot.byteOffset, snapshot.byteLength);
  if (view.getUint32(0, true) !== MAGIC) invalid("Unsupported terrain collision encoding");
  const vc = view.getUint32(4, true),
    ic = view.getUint32(8, true);
  if (size(vc, ic, cap) !== snapshot.length)
    invalid("Terrain payload length does not match its header");
  const positions = new Float32Array(vc * 3),
    indices = new Uint32Array(ic);
  let offset = HEADER;
  for (let i = 0; i < positions.length; i++, offset += 4)
    positions[i] = view.getFloat32(offset, true);
  for (let i = 0; i < ic; i++, offset += 4) indices[i] = view.getUint32(offset, true);
  const out = { positions, indices };
  validate(out, cap);
  return out;
}
