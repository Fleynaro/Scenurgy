import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type {
  GalleryBuilder,
  GalleryBuildContext,
  GalleryGeometryQuality,
  GalleryField,
  GalleryModel,
  GalleryValues,
} from "@scenurgy/asset-sdk";
import { inspectionQuality } from "../../inspection";
import { growth, growthFields } from "./controls";
import type { Growth } from "./controls";
import { growthPresets } from "./presets";
import { treeAtlas, treeCutoff } from "./atlas";
import { treeGeometry, treeLevels } from "./build";
import type { GrowthLevel } from "./build";
import { projectTreeSeason, type TreeSeason } from "./season";

/** @param shape - Editable morphology, independent of camera placement.
 * @param level - Requested provider detail.
 * @param atlasSide - Existing 256px woodland or 512px inspection atlas.
 * @param requested - Transient inspection geometry, independent of leaf map size.
 * @param season - Optional reversible foliage and snow projection.
 * @returns A fresh, transferable
 * projection of the same SDK ranges and UV charts used for woodland stock. */
export function treeModel(
  shape: Growth,
  level: GrowthLevel,
  atlasSide: 256 | 512 = 512,
  requested?: GalleryGeometryQuality,
  season?: TreeSeason,
): GalleryModel {
  const p = growth(shape);
  const quality = inspectionQuality(level, requested ?? "standard");
  const g = treeGeometry(p, level, quality);
  if (g.mapping.kind !== "uv0" || !g.colors) throw Error("Missing bark and leaf chart");
  const { side, pixels } = treeAtlas(p, atlasSide);
  const base: GalleryModel = {
    meshes: [
      {
        part: "tree",
        material: "bark-and-sprays",
        roughness: 0.91,
        color: [1, 1, 1],
        positions: g.positions,
        normals: g.normals,
        colors: g.colors,
        indices: g.indices,
        surfaces: g.surfaces.map((s) => ({ ...s, part: s.slot })),
        surfaceMap: {
          width: side,
          height: side,
          rgba: pixels,
          uv: g.mapping.uv,
          alpha: true,
          alphaCutoff: treeCutoff,
        },
      },
    ],
    facts: {
      LOD: level,
      ...(requested && { Geometry: level === 0 ? quality : "Shared · distance cap" }),
      "Visible parts": g.surfaces.length,
      Draws: 1,
      Triangles: g.indices.length / 3,
      "Atlas KiB": pixels.byteLength / 1024,
      Seed: p.seed,
    },
  };
  return season ? projectTreeSeason(base, p, season) : base;
}

/** A provider discovered like the rest of Nature. No species discriminator
 * or live rendering object crosses this provider's worker boundary. */
export class BranchingTreeBuilder implements GalleryBuilder {
  readonly id = "branching-tree";
  readonly name = "Branching tree";
  readonly description =
    "Grow an editable crown, woody scaffold, roots, foliage and seasonal pigments.";
  readonly category = "Nature";
  readonly tags = ["Tree", "Forest", "Branches", "Foliage", "Seasonal"];
  readonly featured = true;
  readonly fields: readonly GalleryField[] = [
    ...growthFields,
    {
      kind: "range",
      key: "detail",
      geometryLod: true,
      label: "LOD (0 = close)",
      group: "08 · Display",
      min: 0,
      max: 4,
      step: 1,
    },
  ];
  readonly presets = growthPresets.map(({ name, description, values }) => ({
    name,
    description,
    values: { ...values, detail: 0 },
  }));

  /** @param raw - Complete detached inspector values. @returns Requested
   * level only. A camera or LOD change cannot reseed or move a tree. */
  build(raw: GalleryValues) {
    return this.buildGeometry(raw);
  }

  /** @param raw - Complete editable values including distance.
   * @param context - Optional inspection-only sampling.
   * @returns The same installed stock, ready for the fracture projection. */
  buildGeometry(raw: GalleryValues, context?: GalleryBuildContext) {
    const { detail, ...values } = checkedGalleryValues(this, raw);
    const level = treeLevels.find((x) => x === detail);
    if (level === undefined) throw Error("Invalid tree detail");
    return treeModel(growth(values), level, 512, context?.geometryQuality);
  }
}
