import { createHash } from "node:crypto";
// Retain field ordering as well as every scalar and typed-array bit. Unlike
// a short inventory hash, this catches a single normal or material edit.
export function fingerprint(value) {
  const h = createHash("sha256");
  h.update(
    JSON.stringify(value, (_k, v) => {
      if (!ArrayBuffer.isView(v)) return v;
      const raw = Buffer.from(v.buffer, v.byteOffset, v.byteLength);
      const sum = createHash("sha256").update(raw).digest("hex");
      return [v.constructor.name, v.byteOffset, v.byteLength, v.buffer.byteLength, sum];
    }),
  );
  return h.digest("hex");
}
