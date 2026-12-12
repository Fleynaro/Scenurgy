import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SiteBatch, SitePartRange } from "@scenurgy/settlement-pack";

/** @param run - An exact, validated part of the original earth draw.
 * @returns True only for the finite landscape's exposed cross-section.
 * A stock provider can legitimately use the same part name on an owner. */
function exterior(run: SitePartRange): boolean {
  return run.owner === null && run.part === "geologic-section";
}

/** @param mesh - Existing retained material draw, not a signed block.
 * @param batch - Immutable source of face IDs, native contacts and replay hashes.
 * @returns A presentation-only switch if this draw contains exterior sections.
 *
 * Once adjoining blocks have actually been admitted, the finite map's vertical
 * strata are internal. At grazing angles their top edges poke through the joined
 * plane as a dotted outline. Collapse only those triangle slots in a draw-local
 * copy. Keeping the full index count preserves the original face-to-part map for
 * picking and the existing submesh. No vertex stream or native input changes. */
export function signedSections(mesh: Pick<Mesh, "setIndices">, batch: SiteBatch) {
  if (batch.material !== "earth" || !batch.parts.some(exterior)) return undefined;
  let joined = false;
  /** @param active - True only while a signed neighbourhood is on screen. */
  return (active: boolean): void => {
    if (active === joined) return;
    // One index-only upload on enter/exit, never while rebasing. Restoring
    // the borrowed source releases the display copy instead of keeping a
    // duplicate of every earth batch around for the lifetime of the survey.
    const indices = active ? batch.indices.slice() : batch.indices;
    if (active) {
      for (const run of batch.parts) {
        if (exterior(run)) indices.fill(0, 3 * run.firstFace, 3 * (run.firstFace + run.faceCount));
      }
    }
    mesh.setIndices(indices, null, false, true);
    joined = active;
  };
}
