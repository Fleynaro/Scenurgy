import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { TerrainTile, VegetationCandidate, VegetationTile } from "@scenurgy/nature-pack";
import {
  caveCandidate,
  caveFootprint,
  inMouth,
  readTerrainCave,
  TerrainCaveBuilder,
} from "@scenurgy/nature-pack/landscape";
import type { CaveOptions, CaveSite, LandscapeSampler } from "@scenurgy/nature-pack/landscape";
import { viewCell } from "./terrain-work";

/** @param site - Tile-local approach and direction. @param cell - Signed owner.
 * @param tree - Candidate already seated on the undisturbed bank.
 * @returns False when even the widest crown could overhang a retired triangle.
 * Keep the same 4.4 trunk-radius bound as the installed vegetation prototype.
 * Do not move or renumber a competing tree when this owner clips one. */
export function clearOfEntrance(
  site: CaveSite,
  cell: SurfaceCell,
  tree: VegetationCandidate,
): boolean {
  return !inMouth(
    site,
    tree.xM - cell.x * surfaceCellMetres,
    tree.zM - cell.z * surfaceCellMetres,
    (4.4 * tree.radiusMm) / 1000,
  );
}

/** @param field - Pinned non-authoritative continuation, not a general World survey.
 * @param tile - Checked uncut generation product. @param trees - One owned competition result.
 * @param options - Same pinned albedo, observer and cancellation fence as the bank.
 * @returns Cold patch, surviving sites and the exact extra arrays for transfer.
 * Outside the three preserved owners this **visual** recipe contains just terrain, water
 * and vegetation; the survey is complete only in that scope. New roads or authored
 * reservations require an explicit new binding, not an implicit empty protection list. */
export function prepareTerrainCave(
  field: LandscapeSampler,
  tile: TerrainTile,
  trees: VegetationTile | null,
  options: CaveOptions,
) {
  const cell = tile.cell;
  const cave =
    !viewCell(cell) && caveCandidate(field, cell)
      ? new TerrainCaveBuilder(field).build(tile, { complete: true, protected: [] }, options)
      : undefined;
  if (!cave) return { cave, forest: trees, buffers: [] };
  const forest = trees && {
    ...trees,
    candidates: trees.candidates.filter((tree) => clearOfEntrance(cave.site, cell, tree)),
  };
  const { positions, normals, indices, colors } = cave.geometry;
  return { cave, forest, buffers: [positions, normals, indices, colors, cave.removed] };
}

type Surface<Index extends Uint16Array | Uint32Array = Uint16Array> = {
  readonly positions: Float32Array;
  readonly indices: Index;
};
/** @param site - Checked excavation. @param water - Already decoded optional stage geometry.
 * The retired square is aligned with the source grid. A triangle whose axis-aligned
 * bounds overlap the interior could flood a retired face: fail closed even if its
 * vertices all lie outside. A shore merely tangent at a shared rim is not an overlap. */
function requireDryApproach(
  site: CaveSite,
  water: Surface<Uint16Array | Uint32Array> | undefined,
): void {
  if (!water) return;
  const [x, z] = caveFootprint(site, -8, 0),
    [X, Z] = caveFootprint(site, 8, 16);
  const { positions: p, indices: ix } = water;
  for (let i = 0; i < ix.length; i += 3) {
    const a = 3 * Number(ix[i]),
      b = 3 * Number(ix[i + 1]),
      c = 3 * Number(ix[i + 2]);
    if (
      Math.max(Number(p[a]), Number(p[b]), Number(p[c])) > Math.min(x, X) &&
      Math.min(Number(p[a]), Number(p[b]), Number(p[c])) < Math.max(x, X) &&
      Math.max(Number(p[a + 2]), Number(p[b + 2]), Number(p[c + 2])) > Math.min(z, Z) &&
      Math.min(Number(p[a + 2]), Number(p[b + 2]), Number(p[c + 2])) < Math.max(z, Z)
    )
      throw Error("Landscape water overlaps the entrance");
  }
}

/** @param value - Optional wire patch. @param cell - Independent worker request.
 * @param bank - Original validated, uncut bank. @param water - Admitted water triangles.
 * @returns Replacement bank indices and ONLY checked vertex buffers, frame and slot table.
 * Never retain the input object, survey hints, excluded face list or foreign nested data. */
export function decodeTerrainCave(
  value: unknown,
  cell: SurfaceCell,
  bank: Surface,
  water: Surface<Uint16Array | Uint32Array> | undefined,
) {
  if (value === undefined) return { indices: bank.indices, cave: undefined };
  if (viewCell(cell)) throw Error("Excavation over preserved terrain");
  const { indices, cave } = readTerrainCave(value, bank, 16);
  requireDryApproach(cave.site, water);
  const { x, z, dx, dz, top, floor, seed } = cave.site;
  const { positions, normals, colors, indices: faces, surfaces } = cave.geometry;
  return {
    indices,
    cave: {
      site: { x, z, dx, dz, top, floor, seed },
      positions,
      normals,
      colors,
      indices: faces,
      surfaces: surfaces.map(({ slot, firstIndex, indexCount }) => ({
        slot,
        firstIndex,
        indexCount,
      })),
    },
  };
}
