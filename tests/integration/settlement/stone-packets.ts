import { createHash, type Hash } from "node:crypto";
import { canonicalJson } from "@scenurgy/contracts";
import type { SiteGeometry } from "@scenurgy/settlement-pack";

/** Check the original pre-light-removal stream independently of the corrected
 * full optical fingerprint. Includes material, part/owner attribution and the
 * complete indexed support surface at every tier (Site has no UV stream).
 * @param mesh - Actual generated worker batches.
 * @param h - Optional running digest for a population of hollow chambers.
 * @returns The updated SHA-256 state, without finalising the population. */
export function rockShell(mesh: SiteGeometry, h: Hash = createHash("sha256")) {
  for (const b of mesh.batches) {
    h.update(b.material)
      .update(b.positions)
      .update(b.normals)
      .update(b.indices)
      .update(canonicalJson(b.parts));
  }
  return h;
}
