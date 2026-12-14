import { ContractFault, decodeStrictJson, verifyArtifactBytes } from "@scenurgy/contracts";

/** Authored static model's detached glTF metadata and embedded binary buffer. */
export interface GlbContainer {
  /** Bounded parsed JSON chunk. Its glTF schemas are decoded by the authored model profile. */
  readonly metadata: unknown;
  /** Data view whose byte zero is the start of the embedded glTF buffer. */
  readonly binary: DataView;
}

const glbMagic = 0x46546c67;
const glbVersion = 2;
const jsonChunkType = 0x4e4f534a;
const binChunkType = 0x004e4942;
const headerBytes = 12;
const chunkHeaderBytes = 8;

/**
 * Read the original pinned GLB bytes before inspecting model content. This
 * static profile requires exactly one JSON and one embedded binary chunk.
 * Selecting the embedded profile lets the worker avoid external buffers
 * and URI handling when materializing approved offline resources.
 * @param source - Byte snapshot from the trusted loader, or undefined when absent.
 * @param pin - Exact SHA-256 of the original GLB artifact declared by the design.
 * @param maxBytes - Upper bound on retained authored bytes before parsing.
 * @returns Bounded JSON and a view on the verified binary payload.
 */
export async function readPinnedGlb(
  source: Uint8Array | undefined,
  pin: string,
  maxBytes: number,
): Promise<GlbContainer> {
  const bytes = await verifyArtifactBytes(source, pin, maxBytes, "/model");
  if (bytes.byteLength < headerBytes + 2 * chunkHeaderBytes)
    throw new ContractFault("InvalidAsset", "/model", "Incomplete GLB header or chunk table");
  const file = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    file.getUint32(0, true) !== glbMagic ||
    file.getUint32(4, true) !== glbVersion ||
    file.getUint32(8, true) !== bytes.byteLength
  )
    throw new ContractFault("InvalidAsset", "/model", "Invalid GLB container identity or length");
  const metadataChunk = chunk(file, headerBytes, jsonChunkType);
  const binaryChunk = chunk(file, metadataChunk.end, binChunkType);
  if (binaryChunk.end !== file.byteLength)
    throw new ContractFault("InvalidAsset", "/model", "Unsupported additional GLB chunk");
  const data = bytes.subarray(metadataChunk.start, metadataChunk.end);
  let metadata: unknown;
  try {
    metadata = decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(data));
  } catch (error) {
    if (error instanceof ContractFault && error.code === "BudgetExceeded") throw error;
    throw new ContractFault("InvalidAsset", "/model/json", "Invalid or unsupported model metadata");
  }
  return {
    metadata,
    binary: new DataView(
      bytes.buffer,
      bytes.byteOffset + binaryChunk.start,
      binaryChunk.end - binaryChunk.start,
    ),
  };
}

/**
 * The length includes four-byte alignment padding. Check the header and
 * remaining byte range before constructing any typed views.
 * @param model - Verified GLB byte range.
 * @param header - Expected chunk-header byte offset from the start of the file.
 * @param type - Required glTF chunk tag.
 * @returns Half-open payload range including its permitted padding.
 */
function chunk(
  model: DataView,
  header: number,
  type: number,
): { readonly start: number; readonly end: number } {
  if (header + chunkHeaderBytes > model.byteLength)
    throw new ContractFault("InvalidAsset", "/model", "Missing GLB chunk");
  const length = model.getUint32(header, true);
  const start = header + chunkHeaderBytes,
    end = start + length;
  // The container is explicitly little endian. Byte counts that extend past
  // the pinned snapshot would otherwise produce a RangeError on the data view.
  if (
    model.getUint32(header + 4, true) !== type ||
    length === 0 ||
    length % 4 !== 0 ||
    end > model.byteLength
  )
    throw new ContractFault(
      "InvalidAsset",
      "/model",
      "Invalid GLB chunk type, alignment or length",
    );
  return { start, end };
}
