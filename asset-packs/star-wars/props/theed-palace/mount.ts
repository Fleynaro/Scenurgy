import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildProp, placeProp, type PropPlacement } from "../shared/mount";
import type { Controls } from "./model";
import type { PalaceProp } from "./identity";
import { models } from "./models";
import { palaceMount, type Detail } from "./stock";

export type PalacePlacement = PropPlacement;
/** @returns Owned prop-local geometry and the permanent physical recipe. */
export function buildPalaceProp(kind: PalaceProp, lod: Detail = 0, overrides: Controls = {}) {
  return buildProp(models[kind], palaceMount(kind), lod, overrides);
}
/** @returns Instance mount and collision envelope. Only mesh positions and
 * directions are in assembly space; the construction itself remains local. */
export function placePalaceProp(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: PalaceProp,
  placement: PalacePlacement,
  overrides: Controls = {},
) {
  return placeProp(meshes, lod, models[kind], palaceMount(kind), placement, overrides);
}
