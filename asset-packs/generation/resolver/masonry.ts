import {
  hillProfile,
  HillFault,
  type HillProfile,
} from "@scenurgy/buildings-pack/masonry-town/profile";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { dice } from "../core/geometry";
import { assetResult, rejection } from "./assets";
export { masonryAccess } from "@scenurgy/buildings-pack/masonry-town/profile";

const town = "buildings.masonry-town",
  court = "buildings.masonry-court";

/** @param r - Period-only commission. Geometry is imported only by build.
 * @returns Local stock/roof/landing dimensions, without construction cost. */
function survey(r: ResolveRequest) {
  const kind = r.classId,
    c = r.context;
  if (
    c?.era !== "medieval" ||
    (kind !== "masonry-house" && kind !== "masonry-loggia" && kind !== "masonry-court")
  )
    throw new HillFault("unsupported", "Warm masonry stock requires a medieval programme");
  if (r.providerId !== undefined && r.providerId !== (kind === "masonry-court" ? court : town))
    throw new HillFault("unsupported", "Masonry stock provider does not match the programme");
  const sample = (k: string) => dice(r.seed, "masonry:" + k);
  return hillProfile({
    ...r,
    kind,
    sample,
    warmth: c.warmth ?? 0.55,
    royalty: c.royal ?? 0.33,
    cost: c.cost ?? sample("cost"),
    detail: c.urbanDetail ?? 1,
    snow: c.snow ?? 0,
  });
}

/** @param r - Candidate slot. @returns The same valid placement recipe as
 * the build. A court has walkable structure, but never a distant house proxy. */
export function masonryRecipe(r: ResolveRequest): Values | undefined {
  if (r.signal?.aborted || r.classId === "masonry-court") return;
  try {
    return survey(r);
  } catch (error) {
    if (error instanceof HillFault) return;
    throw error;
  }
}

/** @param id - Trusted native supplier. @param classes - Exact admitted programmes. */
function offer(id: string, classes: readonly string[]): Provider {
  return {
    id,
    classes,
    eras: ["medieval"],
    async build(r) {
      if (r.signal?.aborted) return rejection(r, "cancelled", "Masonry build cancelled");
      let p: HillProfile;
      try {
        p = survey(r);
      } catch (error) {
        if (error instanceof HillFault) return rejection(r, error.code, error.message);
        throw error;
      }
      const { masonryBuilding } = await import("@scenurgy/buildings-pack/masonry-town");
      const result = assetResult(r, id, p, masonryBuilding(p, r.lod).meshes, 0, {
        x: 0,
        y: 0,
        z: 0,
      });
      if (result.issue) return result;
      const a = result.asset,
        x = p.width / 2,
        z = p.depth / 2,
        g = 0.0001;
      if (a.min.x < -x - g || a.min.z < -z - g || a.max.x > x + g || a.max.z > z + g)
        return rejection(r, "conflict", "Masonry stock crosses its parcel boundary");
      return { asset: { ...a, min: { x: -x, y: a.min.y, z: -z }, max: { x, y: a.max.y, z } } };
    },
  };
}
export const masonryProviders: readonly Provider[] = [
  offer(town, ["masonry-house", "masonry-loggia"]),
  offer(court, ["masonry-court"]),
];
