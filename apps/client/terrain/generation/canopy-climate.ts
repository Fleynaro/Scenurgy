import { treeSpecies, growthAt } from "@scenurgy/nature-pack/landscape";
import type { LandscapeSampler, TreeSpecies } from "@scenurgy/nature-pack/landscape";
import type { VegetationCandidate, VegetationTile } from "@scenurgy/nature-pack";

/** Root-scaled model choice per admitted candidate. No alternate ground coordinates. */
export interface TreeGrowth {
  readonly site: VegetationCandidate;
  readonly species: TreeSpecies;
  /** Unsigned moisture response in [0,255]. */ readonly vigour: number;
}
const stride = 3;

/** @param field - Parent's exact prepared field. @param forest - Already
 * thinned and clipped against the cave mouth. @returns One tight ordinal,
 * family and response byte tuple per survivor. No terrain reads for gaps. */
export function encodeGrowth(field: LandscapeSampler, forest: VegetationTile) {
  if (forest.candidates.length > 48) throw Error("Outside signed stock budget");
  const out = new Uint8Array(stride * forest.candidates.length);
  forest.candidates.forEach((site, i) => {
    if (site.radiusMm < 290 || site.radiusMm > 655 || site.ordinal > 47)
      throw Error("Unexpected signed tree");
    const { species, vigour } = growthAt(field.sample(site.xM, site.zM), site.priority);
    out.set([site.ordinal, treeSpecies.indexOf(species), vigour], i * stride);
  });
  return out;
}

/** @param value - Tight climate transport. @param field - Owner's independent
 * sampler. @param forest - Already checked with decodeTreeTile.
 * @returns Species, features and response in stable logical order.
 * At most 48 spot checks; never rerun owner/halo thinning on the main thread. */
export function readGrowth(
  value: unknown,
  field: LandscapeSampler,
  forest: VegetationTile,
): readonly TreeGrowth[] {
  if (
    !(value instanceof Uint8Array) ||
    !(value.buffer instanceof ArrayBuffer) ||
    value.byteLength !== value.buffer.byteLength ||
    value.length !== forest.candidates.length * stride
  )
    throw Error("Missing signed tree observations");
  const own = encodeGrowth(field, forest);
  if (!value.every((v, i) => v === own[i])) throw Error("Detached tree climate");
  return forest.candidates.map((site, i) => {
    const species = treeSpecies[Number(own[stride * i + 1])],
      vigour = own[stride * i + 2];
    if (!species || vigour === undefined) throw Error("Missing tree family");
    return { site, species, vigour };
  });
}
