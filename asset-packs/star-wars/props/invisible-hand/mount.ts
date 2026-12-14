import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { buildProp, placeProp, type PropPlacement } from "../shared/mount";
import type { Controls } from "./model";
import type { HandProp } from "./identity";
import { models } from "./models";
import { handMount, type Detail } from "./stock";

export type HandPlacement = PropPlacement;
/** @returns Owned prop-local geometry and the permanent physical recipe. */
export function buildHandProp(kind: HandProp, lod: Detail = 0, overrides: Controls = {}) {
  return buildProp(models[kind], handMount(kind), lod, overrides);
}
/** @returns Instance mount and collision envelope. Only mesh positions and
 * directions are in assembly space; the construction itself remains local. */
export function placeHandProp(
  meshes: GalleryMesh[],
  lod: Detail,
  kind: HandProp,
  placement: HandPlacement,
  overrides: Controls = {},
) {
  return placeProp(meshes, lod, models[kind], handMount(kind), placement, overrides);
}
