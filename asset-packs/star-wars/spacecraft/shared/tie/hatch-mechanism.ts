import type { AssetConstruction, GalleryModel } from "@scenurgy/asset-sdk";
import {
  MECHANISM_TICKS_PER_SECOND,
  type MechanismControl,
  type MechanismVector,
} from "@scenurgy/asset-sdk/mechanisms";
import { layout } from "./drawing";
import { tieHatchLeaf } from "./identity";
import { tieHatchTravelDegrees, type TieControls } from "./parameters";

/** Stable child-local command ID for the dorsal lid, separate from its geometry owners. */
export const tieHatchControlId = "dorsal-hatch";
/** A deliberate 1.5-second full stroke for the inspectable cockpit hatch. */
const travelTicks = (3 * MECHANISM_TICKS_PER_SECOND) / 2;

/** @param construction - Checked semantic ownership, independent of LOD.
 * @param meshes - Actual projected Gallery buffers, with exact surface ownership.
 * @param p - The same admitted controls used to build the initial pose.
 * @returns The hinge only when the leaf exists in this projection.
 *
 * A material draw may share indices among stationary and moving parts. Resolve
 * labels from surface ranges, never the shared draw's ancestor label. A hinge
 * rotates its rigid leaf subtree only, not the neighbouring jamb or fixed glass.
 */
export function tieHatchControl(
  construction: AssetConstruction,
  meshes: GalleryModel["meshes"],
  p: TieControls,
): MechanismControl | undefined {
  const visible = new Set<string>();
  for (const mesh of meshes) {
    if (mesh.surfaces) {
      for (const surface of mesh.surfaces) if (surface.indexCount > 0) visible.add(surface.part);
    } else if (mesh.indices.length > 0) {
      visible.add(mesh.part);
    }
  }
  if (!visible.has(tieHatchLeaf)) return;
  const parents = new Map<string, string | undefined>(
    construction.parts.map(({ id, parent }) => [id, parent]),
  );
  const { hinge } = layout(p);
  const outputs: MechanismControl["outputs"][number][] = [];
  for (const owner of visible) {
    let part: string | undefined = owner;
    while (part !== undefined && part !== tieHatchLeaf) part = parents.get(part);
    if (part === undefined) continue;
    outputs.push({
      part: owner,
      kind: "hinge",
      pivot: hinge,
      // +Z points forward; a negative X rotation lifts the forward edge to +Y.
      axis: [-1, 0, 0],
      radians: (tieHatchTravelDegrees * Math.PI) / 180,
    });
  }
  return {
    id: tieHatchControlId,
    label: "Dorsal hatch",
    initial: p.opening / tieHatchTravelDegrees,
    durationTicks: travelTicks,
    outputs,
  };
}

/** A caller's rigid mount of this child into an assembled Gallery model.
 * Translation is applied to hinge positions only; axis directions only rotate. */
export interface TieHatchMount {
  readonly path: readonly string[];
  readonly part: (local: string) => string;
  readonly point: (local: MechanismVector) => MechanismVector;
  readonly direction: (local: MechanismVector) => MechanismVector;
}

/** Mount the public child control alongside the corresponding remapped surfaces.
 * @param source - Rigid dorsal hatch returned by tieHatchControl or buildTiePod.
 * @param mount - Occurrence ID and rigid transform used for this child's mesh.
 * @returns One child-addressable control in the assembly frame.
 */
export function mountTieHatch(source: MechanismControl, mount: TieHatchMount): MechanismControl {
  return {
    ...source,
    path: [...mount.path, ...(source.path ?? [])],
    outputs: source.outputs.map((output) => {
      if (output.kind !== "hinge")
        throw new Error("A TIE hatch mount requires rigid hinge outputs");
      return {
        ...output,
        part: mount.part(output.part),
        pivot: mount.point(output.pivot),
        axis: mount.direction(output.axis),
      };
    }),
  };
}
