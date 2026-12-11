import { canonicalHash, surfaceCellMetres } from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import { ReliefVegetationGround, VegetationDistribution } from "@scenurgy/nature-pack";
import type {
  VegetationExclusion,
  VegetationGround,
  VegetationOptions,
  VegetationTile,
} from "@scenurgy/nature-pack";
import { terrainDomain, terrainSampler } from "@scenurgy/nature-pack/elevation/terrain-design";
import type { TerrainAuthority } from "../terrain-region";

/** These immutable inputs affect geometry. World, writer and demand epochs are delivery fences. */
export type TerrainVegetationSource = Pick<TerrainAuthority, "seed" | "catalog" | "pin">;

/**
 * A trusted, complete wet/protected footprint read for the entire three-cell
 * reference edition, not merely a list of currently resident bodies. A negative
 * read must be witnessed too; callers with partial coverage omit the mask.
 * Conservative enclosing rectangles may exclude more sites than the actual water.
 */
export interface TerrainVegetationMask {
  readonly kind: "Complete";
  readonly reliefPin: string;
  /** Digest of the source coverage, including its negative reads and actual geometry edition. */
  readonly sourceDigest: string;
  readonly exclusions: readonly VegetationExclusion[];
}

/** Independently derived expectations for a materializer. None comes from the worker reply. */
export interface TerrainVegetationBinding {
  readonly frame: DurableId;
  readonly owner: SurfaceCell;
  readonly recipeDigest: string;
  readonly groundDigest: string;
}

/** A pure CPU projection. The client host still has to fence installs against the live World. */
export interface TerrainVegetationProjection {
  expected(cell: SurfaceCell): TerrainVegetationBinding;
  build(cell: SurfaceCell, options?: VegetationOptions): VegetationTile;
}

// This edition plants only inside the committed reference footprint. Its closed
// density boundary is a recipe policy, not an inference that unloaded terrain
// elsewhere is dry or unoccupied. A future landscape extending the planting
// domain must supply a different domain pin and complete ground context.
const policy = "client:upland-vegetation/v1";
const attemptsPerCell = 20;

/**
 * Bind the known relief sampler, deterministic scatter recipe and complete
 * read mask BEFORE accepting an output tile. Call independently on both sides
 * of dispatch: an output attesting to its own ground pin proves nothing.
 * @param source - Trusted host input, or validated worker packet from that host.
 * @param mask - Complete resolved coverage. Undefined withholds the entire projection.
 * @returns Prepared pins and bounded tile production; never a World mutation.
 */
export async function prepareTerrainVegetation(
  source: TerrainVegetationSource,
  mask?: TerrainVegetationMask,
): Promise<TerrainVegetationProjection | undefined> {
  if (mask === undefined) return undefined;
  const { seed, catalog, pin } = source;
  const { sourceDigest, reliefPin } = mask;
  if (
    !["Complete"].includes(mask.kind) ||
    reliefPin !== pin ||
    sourceDigest.length !== 64 ||
    !/^[0-9a-f]+$/u.test(sourceDigest)
  )
    throw new Error("Invalid or stale vegetation mask");
  if (mask.exclusions.length > 64) throw new RangeError("Vegetation mask exceeds rectangle limit");
  // Detach small host data before the first await, not after asynchronous pin checks.
  const exclusions = mask.exclusions.map((zone) => ({ ...zone }));
  const domain = terrainDomain();
  const inDomain = (cell: SurfaceCell): boolean =>
    Number.isInteger(cell.x) &&
    Number.isInteger(cell.z) &&
    cell.x >= domain.min.x &&
    cell.x < domain.maxExclusive.x &&
    cell.z >= domain.min.z &&
    cell.z < domain.maxExclusive.z;
  const relief = await terrainSampler(seed, catalog, pin);
  const [distribution, known] = await Promise.all([
    VegetationDistribution.prepare({
      frame: domain.frame,
      seed,
      featureKey: "reference/upland/trees",
      minRadiusMm: 350,
      maxRadiusMm: 650,
      minSpacingMm: 6200,
      maxSlopePermille: 1100,
    }),
    ReliefVegetationGround.prepare(relief, {
      min: domain.min,
      max: { x: domain.maxExclusive.x - 1, z: domain.maxExclusive.z - 1 },
      attemptsPerCell,
      exclusions,
    }),
  ]);
  const groundDigest = await canonicalHash([policy, catalog, sourceDigest, known.digest]);
  const mm = surfaceCellMetres * 1000;
  const ground: VegetationGround = {
    frame: domain.frame,
    digest: groundDigest,
    attempts: (cell) => (inDomain(cell) ? known.attempts(cell) : 0),
    sample: (xM, zM, radiusMm) => {
      // The declared domain does not grant a tree trunk permission to protrude
      // into an adjacent unknown area. Reject edge-straddlers as a design rule;
      // do not fill unknown external ground or fabricate a terrain sample.
      if (
        xM * 1000 - radiusMm < domain.min.x * mm ||
        xM * 1000 + radiusMm > domain.maxExclusive.x * mm ||
        zM * 1000 - radiusMm < domain.min.z * mm ||
        zM * 1000 + radiusMm > domain.maxExclusive.z * mm
      )
        return { kind: "Protected" };
      return known.sample(xM, zM, radiusMm);
    },
  };
  const expected = (cell: SurfaceCell): TerrainVegetationBinding => {
    if (!inDomain(cell)) throw new RangeError("Vegetation owner outside committed terrain");
    return Object.freeze({
      frame: domain.frame,
      owner: Object.freeze({ x: cell.x || 0, z: cell.z || 0 }),
      recipeDigest: distribution.digest,
      groundDigest,
    });
  };
  return Object.freeze({
    expected,
    build(cell: SurfaceCell, options?: VegetationOptions): VegetationTile {
      return distribution.distribute(expected(cell).owner, ground, options);
    },
  });
}
