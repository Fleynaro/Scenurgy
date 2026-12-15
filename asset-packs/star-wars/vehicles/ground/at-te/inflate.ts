/**
 * Decode a generated, bounded, image-free gzip member in the worker. The
 * caller owns this intermediate stream, never the arrays sent to Babylon.
 * @param payload - Base64 of the pack's offline survey.
 * @param size - Expected uncompressed bytes from the edition directory.
 * @returns Binary data in the little-endian Scenurgy survey format.
 */
export async function inflate(payload: string, size: number) {
  const source = atob(payload),
    bytes = new Uint8Array(source.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = source.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const buffer = await new Response(stream).arrayBuffer();
  if (buffer.byteLength !== size) throw Error("AT-TE survey size mismatch");
  return new DataView(buffer);
}
