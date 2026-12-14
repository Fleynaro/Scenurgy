import type { PickingInfo } from "@babylonjs/core/Collisions/pickingInfo";
import type { AbstractMesh } from "@babylonjs/core/Meshes/abstractMesh";
import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell, Vec3 } from "@scenurgy/contracts";
import type { FlightPick } from "../../rendering/flight";
import { inspectSurface, metricPosition } from "../../rendering/inspection";
import type { PlayerInspection } from "../../rendering/inspection";
import { terrainOwner } from "@scenurgy/nature-pack/elevation/terrain-design";
import type { SurfaceRange } from "@scenurgy/asset-sdk";
import { surfaceAtFace } from "../../rendering/preview-surfaces";
import type { TreeTileLease } from "./tree-lease";
import type { FlightCover } from "./flight-cover";

interface TileLayer {
  readonly title: string;
  readonly cell: SurfaceCell;
  readonly material: string;
  readonly areaM2?: number;
  /** Checked slot intervals, optional for single-surface banks or water. */ readonly surfaces?: readonly SurfaceRange[];
}

/** @param forests - Only resident leases may answer instance lookups.
 * @param origin - Optional signed display origin; restore logical metres for the HUD.
 * @param cover - Only the visible, atomically handed-off patch table.
 * @returns A renderer-local
 * registry for uploaded terrain/water layers and an on-demand lookup of native triangle hits. */
export function terrainInspector(
  forests: readonly TreeTileLease[],
  origin?: () => SurfaceCell,
  cover?: () => FlightCover["lease"] | undefined,
) {
  const layers = new WeakMap<AbstractMesh, TileLayer>();
  const cellText = (cell: SurfaceCell) => [cell.x, cell.z].join(", ");
  return {
    layers,
    accepts: (mesh: AbstractMesh) =>
      layers.has(mesh) ||
      forests.some((forest) => forest.owns(mesh)) ||
      cover?.()?.owns(mesh) === true,
    resolve: (hit: PickingInfo): FlightPick<PlayerInspection> | null => {
      const mesh = hit.pickedMesh,
        point = hit.pickedPoint;
      if (!mesh || !point) return null;
      const centre = origin?.() ?? { x: 0, z: 0 };
      const absolute = ([x, y, z]: Vec3): Vec3 => [
        x + centre.x * surfaceCellMetres,
        y,
        z + centre.z * surfaceCellMetres,
      ];
      const logical = point.clone().set(...absolute(point.asArray()));
      const layer = layers.get(mesh);
      if (layer) {
        const part = layer.surfaces ? surfaceAtFace(layer.surfaces, hit.faceId)?.slot : layer.title;
        if (!part) return null;
        return {
          value: inspectSurface(logical, layer.title + " · cell " + cellText(layer.cell), [
            { label: "Owner", value: terrainOwner },
            { label: "Part", value: part },
            { label: "Cell", value: cellText(layer.cell) },
            { label: "Material", value: layer.material },
            { label: "Tile origin", value: metricPosition(absolute(mesh.position.asArray())) },
            ...(layer.areaM2 === undefined
              ? []
              : [{ label: "Area", value: String(Number(layer.areaM2.toFixed(2))) + " m²" }]),
          ]),
        };
      }
      for (const forest of forests) {
        if (!forest.owns(mesh)) continue;
        // Only an actual picked cutout texel may be described. A triangle
        // proxy by itself is not an observation through a foliage gap.
        const uv = mesh.isVerticesDataPresent("uv") ? hit.getTextureCoordinates() : undefined;
        const tree = forest.inspect(
          mesh,
          hit.faceId,
          hit.thinInstanceIndex,
          uv ? [uv.x, uv.y] : undefined,
        );
        if (tree)
          return {
            value: inspectSurface(logical, "Tree · " + tree.part, [
              { label: "Region", value: terrainOwner },
              { label: "Feature", value: tree.key },
              { label: "Part", value: tree.part },
              { label: "Material", value: tree.material },
              ...(tree.growth
                ? [
                    { label: "Species", value: tree.growth.species },
                    {
                      label: "Maturity",
                      value: Math.round(tree.growth.maturity * 100).toString() + "%",
                    },
                    {
                      label: "Vigour",
                      value: Math.round((tree.growth.vigour * 100) / 255).toString() + "%",
                    },
                  ]
                : []),
              { label: "Cell", value: cellText(tree.cell) },
              { label: "Placement", value: metricPosition(absolute(tree.position)) },
            ]),
          };
      }
      const patch = cover?.()?.inspect(mesh, hit.faceId, hit.thinInstanceIndex);
      if (patch)
        return {
          value: inspectSurface(logical, "Ground cover · " + patch.form, [
            { label: "Region", value: terrainOwner },
            { label: "Feature", value: patch.key },
            { label: "Form", value: patch.form },
            { label: "Part", value: patch.part },
            { label: "Material", value: patch.material },
            { label: "Cell", value: cellText(patch.cell) },
            { label: "Placement", value: metricPosition(absolute(patch.position)) },
            { label: "Bank triangle", value: String(patch.face) },
          ]),
        };
      return null;
    },
  };
}
