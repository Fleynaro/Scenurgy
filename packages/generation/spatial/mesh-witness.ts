import type { GeometryBatch } from "@scenurgy/asset-sdk";

/** Maximum individual vector hashed without explicit banding by a caller. */
export const maxNumericMeshEvidenceItems = 40_000;

type NumericMeshBuffer = Float32Array | Uint16Array | Uint32Array;

/** @param input - Validated, CPU-owned vector from an indexed materialization.
 * @returns A size/type-qualified SHA-256 digest of canonical little-endian bytes.
 * Web Crypto hashes an owned copy, so a mutable output cannot change evidence across await. */
export async function sealNumericMeshBuffer(input: NumericMeshBuffer) {
  if (
    !(input.buffer instanceof ArrayBuffer) ||
    input.length === 0 ||
    input.length > maxNumericMeshEvidenceItems
  )
    throw Error("Mesh evidence buffer outside admitted bounds");
  const bytes = new Uint8Array(input.byteLength),
    data = new DataView(bytes.buffer);
  const stride = input.BYTES_PER_ELEMENT;
  let offset = 0;
  for (const value of input) {
    if (input instanceof Float32Array) data.setFloat32(offset, value, true);
    else if (stride === 2) data.setUint16(offset, value, true);
    else data.setUint32(offset, value, true);
    offset += stride;
  }
  const format = input instanceof Float32Array ? "f32le" : stride === 2 ? "u16le" : "u32le";
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return {
    format,
    items: input.length,
    digest: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join(""),
  };
}

export interface ContactRenderLayers {
  readonly geometry: GeometryBatch;
  readonly collision: {
    readonly positions: Float32Array;
    readonly indices: Uint16Array | Uint32Array;
  };
}

/** @param mesh - Verified, bounded provider buffers and JSON metadata about their owners/parts.
 * @returns Canonical evidence of actual indexed buffers, attribution and projected materials.
 * Keep input count limits independent from JSON limits and avoid hashing resident GPU objects. */
export async function sealMeshLayer<L extends ContactRenderLayers>(mesh: L) {
  const { geometry, collision, ...other } = mesh;
  const mapping = geometry.mapping;
  const [positions, normals, indices, contactPositions, contactIndices, uv] = await Promise.all([
    sealNumericMeshBuffer(geometry.positions),
    sealNumericMeshBuffer(geometry.normals),
    sealNumericMeshBuffer(geometry.indices),
    sealNumericMeshBuffer(collision.positions),
    sealNumericMeshBuffer(collision.indices),
    mapping.kind === "uv0" ? sealNumericMeshBuffer(mapping.uv) : undefined,
  ]);
  return {
    ...other,
    geometry: {
      id: geometry.id,
      surfaces: geometry.surfaces,
      mapping: mapping.kind === "uv0" ? { kind: "uv0", uv } : mapping,
      positions,
      normals,
      indices,
    },
    collision: { ...collision, positions: contactPositions, indices: contactIndices },
  };
}
