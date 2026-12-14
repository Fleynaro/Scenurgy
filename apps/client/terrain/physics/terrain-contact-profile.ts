import { encodeTerrainContact } from "@scenurgy/asset-sdk";
import type { LocalPose } from "@scenurgy/asset-sdk";
import { parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import { terrainSampler } from "@scenurgy/nature-pack/elevation/terrain-design";
import type { TerrainAuthority } from "../terrain-region";
import type { PhysicalConstruction } from "../../physics/primitive-physics";
import { viewCell } from "../generation/terrain-work";

/** The physical profile never selects tessellation from the camera or the drawn mesh. */
export const contactDetail = 8;
export const contactLimits = { bytes: 32 * 1024, triangles: 600, localMetres: 64 } as const;
const budget = { maxOutputBytes: 64 * 1024, maxBandEvaluations: 20000 };
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };

/**
 * Create a small host-owned mechanical registry for exactly one accepted region.
 * The expected digest is derived independently from trusted code, seed and catalog,
 * before the worker's candidate bytes arrive. We do not accept pins in worker replies.
 * Only three possible cells exist; the cache dies with the opened region.
 */
export function registerTerrainContact(authority: TerrainAuthority) {
  const pins = new Map<number, PhysicalConstruction>();
  return async (cell: SurfaceCell): Promise<PhysicalConstruction> => {
    if (!viewCell(cell)) throw new Error("No contact authority for terrain cell");
    const existing = pins.get(cell.x);
    if (existing) return existing;
    const sampler = await terrainSampler(authority.seed, authority.catalog, authority.pin);
    const physical = new TerrainTileBuilder(sampler).build(cell, contactDetail, budget);
    const { shape } = await encodeTerrainContact(physical.geometry, contactLimits);
    const part = parseLocalId("ground", "");
    const recipe: PhysicalConstruction = {
      body: { kind: "static" },
      parts: [{ id: part, type: parseSymbol("nature:Terrain", ""), pose }],
      colliders: [{ id: parseLocalId("surface", ""), part, pose, response: "solid", shape }],
    };
    pins.set(cell.x, recipe);
    return recipe;
  };
}
