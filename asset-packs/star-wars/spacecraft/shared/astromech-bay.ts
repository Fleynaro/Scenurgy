import type { GalleryMesh, GalleryModel } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import { placeDroid } from "../../props/droids";
import { astromechRecipes } from "../../props/droids/astromech/recipes";
import { astromechAnchor, astromechBay, type AstromechControls } from "./astromech-well";

/** @param aircraft - Checked airframe projection with an empty service well.
 * @param p - Optional resident controls, independent of the airframe.
 * @param lip - World-scaled lip in ship-local space. @param k - Uniform model scale.
 * @param lod - Current representation. @param edition - Legacy installed stock or the exact standalone recipe/tier. @returns One independent resident
 * or the untouched empty well. The provider owns all droid features, paints,
 * contact points and simplification; no surrogate hemisphere or baked pixels.
 * The mount is reusable in a World by placing the original provider separately. */
export function withAstromech(
  aircraft: GalleryModel,
  p: AstromechControls,
  lip: Vec3,
  k: number,
  lod: number,
  edition: "installed" | "standalone" = "installed",
): GalleryModel {
  if (lod !== 0 && lod !== 1 && lod !== 2) throw RangeError("Invalid astromech LOD");
  if (!p.astromech) return aircraft;
  const recipe = astromechRecipes.find(([name]) => name.split("-")[0] === p.droidSeries);
  if (!recipe) throw RangeError("Unknown astromech recipe");
  const standalone = edition === "standalone";
  const floor = astromechAnchor(lip, k),
    resident: GalleryMesh[] = [];
  const { mount, construction } = placeDroid(
    resident,
    // Existing carriers keep their adaptor tiers. The source Eta card can
    // opt into the detailed standalone builder, selected once at native LOD.
    standalone ? lod : lod === 0 ? 1 : 2,
    "astromech",
    { id: "resident", at: [0, 0, 0], yaw: 0 },
    {
      ...(!standalone && p.droidSeries === "R2" ? {} : recipe[2]),
      ...(p.customEnamel ? { accent: p.droidAccent } : {}),
      headTurn: p.domeTurn,
      thirdFoot: false,
    },
  );
  const { min, max } = construction.bounds;
  // Never auto-squash a larger replacement into the carrier. This probe is
  // against the provider's invariant full-size bounds, not one LOD's samples.
  if (
    mount.contract !== "star-wars:hand.deckMount" ||
    mount.version !== 1 ||
    mount.pose.position.some((x) => x !== 0) ||
    mount.pose.rotation[3] !== 1 ||
    Math.abs(min[1]) > mount.tolerance ||
    max[1] <= astromechBay.depth ||
    Math.max(-min[0], max[0]) > astromechBay.halfWidth ||
    Math.max(-min[2], max[2]) > astromechBay.halfLength
  )
    throw RangeError("Astromech does not fit this deck mount");
  // placeDroid owns these fresh arrays and namespaces their pick ranges.
  // Uniformly scale around the sole origin, then translate into the deck
  // frame. Unit normals do not change under positive uniform scaling.
  for (const { positions } of resident)
    for (let i = 0; i < positions.length; i += 3)
      for (const axis of [0, 1, 2] as const)
        positions[i + axis] = (positions[i + axis] ?? 0) * k + floor[axis];
  return {
    ...aircraft,
    meshes: [...aircraft.meshes, ...resident],
    facts: {
      ...aircraft.facts,
      Resident: recipe[0],
      "Resident parts": construction.parts.length,
      "Resident supports": construction.supports.length,
    },
  };
}
