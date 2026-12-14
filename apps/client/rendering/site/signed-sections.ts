import type { Mesh } from "@babylonjs/core/Meshes/mesh";
import type { SiteBatch, SitePartRange } from "@scenurgy/settlement-pack";

/** @param run - An exact, validated part of the original earth draw.
 * @returns True only for the finite landscape's exposed cross-section.
 * A stock provider can legitimately use the same part name on an owner. */
function exterior(run: SitePartRange): boolean {
  return run.owner === null && run.part === "geologic-section";
}

// Index copies belong to a particular resident draw, not to a provider
// batch. Two independently placed meshes may use the same provider and
// the same raster cut. Never let one mesh's switch hide the other's wall.
const masks = new WeakMap<
  object,
  { readonly draw: SiteBatch; readonly indices: SiteBatch["indices"] }
>();

/** @param mesh - One live optical participant.
 * @param draw - Its uploaded batch, before provider run lookup.
 * @returns The predicate applied by this exact upload, or no mask. Babylon
 * returns its current index array by reference; no copy or GPU readback
 * happens on a sight request. In particular, use the owner and part label, never
 * cross-compare face numbers before and after raster subdivision. */
export function hiddenSections(mesh: Pick<Mesh, "getIndices">, draw: SiteBatch) {
  const mask = masks.get(mesh);
  return mask?.draw === draw && mask.indices === mesh.getIndices() ? exterior : undefined;
}

/** @param batch - A survey draw. @returns Whether a joined view needs
 * a display-only mask. A provider can reserve that copy without writing
 * to the prior mesh or allocating the display array yet. */
export function needsSectionMask(batch: SiteBatch) {
  return batch.material === "earth" && batch.parts.some(exterior);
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
  if (!needsSectionMask(batch)) return undefined;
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
    // Publish only after the mesh accepts the same slots. A restored
    // survey must not retain either the receipt or the display copy.
    if (active) masks.set(mesh, { draw: batch, indices });
    else masks.delete(mesh);
    joined = active;
  };
}
