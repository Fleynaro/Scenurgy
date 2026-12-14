import { canonicalHash } from "@scenurgy/contracts";
import type { SiteGeometry } from "../../builders/site/stream";
import { ensure } from "../site/survey";

/** @param data - Entire uniquely transferred typed stream.
 * @returns SHA-256 of exactly the bytes the host will measure. */
async function digest(data: Float32Array | Uint16Array | Uint32Array) {
  const bytes = data.buffer;
  ensure(
    bytes instanceof ArrayBuffer &&
      data.byteOffset === 0 &&
      bytes.byteLength === data.byteLength &&
      bytes.byteLength > 0,
  );
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hash), (v) => v.toString(16).padStart(2, "0")).join("");
}

/** @param job - Single-use, context-bound digest computed by the host.
 * @param mesh - Actual measured near buffers; a partial page is never enough.
 * @returns A content address to recompute AFTER transfer. This is not a signature
 * or authority: the independent support and native proofs are still mandatory. */
export async function courseGeometryDigest(job: string, mesh: SiteGeometry) {
  const { coverage, detail, batches, owners, bounds } = mesh;
  ensure(
    /^[a-f0-9]{64}$/.test(job) &&
      detail === "near" &&
      mesh.nextSurface === undefined &&
      coverage.firstRow === 0 &&
      coverage.endRow === coverage.size,
  );
  // A single current geometry reply. Bound BEFORE hashing; large sites continue
  // to support ordinary paging, not a silently clipped movement certificate.
  ensure(batches.length > 0 && batches.length <= 10 && owners.length <= 80, "BudgetExceeded");
  let charge = 0;
  const streams = [];
  for (const b of batches) {
    const { indices, positions, colors, normals, parts, material } = b;
    ensure(indices instanceof Uint16Array || indices instanceof Uint32Array);
    ensure(
      positions instanceof Float32Array &&
        colors instanceof Float32Array &&
        normals instanceof Float32Array,
    );
    charge += indices.byteLength + positions.byteLength + colors.byteLength + normals.byteLength;
    ensure(parts.length <= 10_000, "BudgetExceeded");
    for (const p of parts) charge += 40 + 2 * (p.part.length + (p.owner?.length ?? 0));
    ensure(charge <= 5 * 1024 * 1024, "BudgetExceeded");
    streams.push({
      material,
      indexWidth: indices.BYTES_PER_ELEMENT,
      parts: await canonicalHash(parts),
      indices: await digest(indices),
      positions: await digest(positions),
      colors: await digest(colors),
      normals: await digest(normals),
    });
  }
  return canonicalHash({
    version: "course.surface/1",
    job,
    coverage,
    detail,
    bounds,
    owners,
    streams,
  });
}
