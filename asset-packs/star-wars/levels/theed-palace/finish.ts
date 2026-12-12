import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { makeStoneFinish, type PalaceStoneAtlas } from "../theed-palace-interiors/kit/materials";
import type { TheedPalacePlan } from "./plan";
import type { PalaceLod } from "./controls";

/** @param plan - Walk colours; compatible room colours share texel storage.
 * @param lod - Coarse surveys have no mineral texture allocation.
 * @param atlas - One job-local cache for the entire building.
 * @returns An optical finish for the actual Levels faces. Material IDs,
 * triangle owners and optical transmission stay with their source provider.
 * Neither a door nor a niche is made passable by a paint decision. */
export function walkwayFinish(plan: TheedPalacePlan, lod: PalaceLod, atlas: PalaceStoneAtlas) {
  const { c } = plan;
  const coat = makeStoneFinish(
    {
      ...plan.source.interiors.foyer.c,
      wallColor: c.stone,
      shaftColor: c.inlay,
      inlayColor: c.inlay,
      floorColor: c.floor,
      polish: c.polish,
      veinStrength: c.vein,
    },
    lod,
    atlas,
  );
  return (m: GalleryMesh): GalleryMesh => {
    if (!m.normals) throw RangeError("Missing gallery normals");
    const mineral =
      m.material === "levels:wall"
        ? "field"
        : m.material === "levels:deck" || m.material === "levels:calcite"
          ? "base"
          : m.material === "levels:accent"
            ? "tile"
            : m.material === "levels:wainscot"
              ? "vein"
              : m.material === "levels:cavity"
                ? "dark"
                : undefined;
    if (mineral) return { ...m, ...coat(mineral, m.positions, m.normals) };
    if (m.material === "levels:rib" || m.material === "levels:basalt")
      return { ...m, metallic: 0.49, roughness: 0.35, clearFinish: 0.25 };
    return m;
  };
}
