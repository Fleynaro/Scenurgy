import { mineralStock } from "./mineral";
import { canonicalHash, parseDurableId } from "@scenurgy/contracts";
import type { GalleryMesh } from "@scenurgy/asset-sdk";
import { TerrainTileBuilder } from "../builders/tile";
import type { TerrainDetail, TerrainTile } from "../builders/tile";
import type { LakeBank } from "../hydrology/water-bank";

/** Isolated preview frame, shared by the bank, vegetation and water projections. */
export const frame = parseDurableId("gallery:nature", "");
export const cell = { x: 0, z: 0 };
/** @param value - String or numeric control from the gallery. @returns A supported tile subdivision count. */
export function detail(value: unknown): TerrainDetail {
  const n = Number(value);
  if (n === 4 || n === 8 || n === 16 || n === 32 || n === 64) return n;
  throw new RangeError("Unsupported terrain detail");
}
/** @param key - Complete recipe for the analytic gallery substrate.
 * @param resolution - Interior surface subdivisions.
 * @param heightMm - Frame-space height evaluator including the normal sampling halo.
 * @returns The production terrain builder's indexed faces and identity for both display and clipping.
 */
export async function survey(
  key: readonly unknown[],
  resolution: TerrainDetail,
  heightMm: (x: number, z: number) => number,
): Promise<TerrainTile> {
  return new TerrainTileBuilder({
    frame,
    digest: await canonicalHash(key),
    bandCount: 1,
    heightMm,
  }).build(cell, resolution);
}
/** @param tile - Materialized production terrain. @returns The exact buffer view admitted by water builders. */
export function bank(tile: TerrainTile): LakeBank {
  if (!(tile.geometry.indices instanceof Uint16Array))
    throw new Error("Hydrology requires a 16-bit indexed terrain bank");
  return {
    frame: tile.frame,
    cell: tile.cell,
    samplerDigest: tile.samplerDigest,
    positions: tile.geometry.positions,
    indices: tile.geometry.indices,
  };
}
/** @param tile - Materialized terrain. @param material - Local inspection finish.
 * @param color - sRGB preview swatch. @param stock - Independent substrate, never inferred from material labels.
 * @returns One pickable unmodified ground mesh.
 */
export function ground(
  tile: TerrainTile,
  material: string,
  color: GalleryMesh["color"],
  stock: "bank" | "stone" = "bank",
): GalleryMesh {
  const g = tile.geometry;
  return {
    part: g.id,
    material,
    color,
    roughness: 0.94,
    surfaceMap: mineralStock(g.positions, stock),
    positions: g.positions,
    normals: g.normals,
    indices: g.indices,
  };
}
