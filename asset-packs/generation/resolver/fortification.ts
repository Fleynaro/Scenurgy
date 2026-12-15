import {
  fortificationProfile,
  type EnclosureSpec,
} from "@scenurgy/buildings-pack/fortification/profile";
import type { Provider, ResolveRequest, Values } from "../contracts";
import { assetResult, rejection } from "./assets";

export { fortificationAccess } from "@scenurgy/buildings-pack/fortification/profile";
const id = "buildings.fortification";
const mapping: Readonly<Record<string, EnclosureSpec["kind"]>> = {
  "curtain-wall": "wall",
  "town-gatehouse": "gatehouse",
  "wall-tower": "tower",
  "rampart-stair": "stair",
};
function survey(r: ResolveRequest) {
  const kind = mapping[r.classId];
  if (
    !kind ||
    !Object.hasOwn(mapping, r.classId) ||
    (r.providerId && r.providerId !== id) ||
    r.context?.era !== "medieval"
  )
    return;
  return fortificationProfile({ ...r.params, kind, seed: r.seed >>> 0 });
}

/** Authoring and silhouette can reserve the very same local dimensions
 * without allocating meshes or guessing a gate's free width from its OBB. */
export function fortificationRecipe(r: ResolveRequest): Values | undefined {
  if (r.signal?.aborted) return;
  try {
    return survey(r);
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
}
const enclosure: Provider & { eras: readonly string[] } = {
  id,
  classes: Object.keys(mapping),
  eras: ["medieval"],
  async build(r) {
    if (r.signal?.aborted) return rejection(r, "cancelled", "Enclosure build cancelled");
    try {
      const p = survey(r);
      if (!p)
        return rejection(
          r,
          "unsupported",
          "Enclosure stock requires an admitted medieval placement",
        );
      const { fortificationStock } = await import("@scenurgy/buildings-pack/fortification");
      const model = fortificationStock(p, r.lod);
      return assetResult(r, id, p, model.meshes, 0, { x: 0, y: 0, z: 0 });
    } catch (error) {
      if (error instanceof RangeError) return rejection(r, "conflict", error.message);
      throw error;
    }
  },
};
/** No registry mutation; the owning settlement planner opts in explicitly. */
export const fortificationProviders: readonly Provider[] = [enclosure];
