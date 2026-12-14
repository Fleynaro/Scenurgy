import { canonicalHash, isSurfaceCell, surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { TerrainTileBuilder, terrainMeshVersion } from "../builders/tile";
import type { TerrainTile } from "../builders/tile";
import { VegetationDistribution } from "../vegetation/distribution";
import type {
  VegetationGround,
  VegetationOptions,
  VegetationTile,
  VegetationTileBinding,
} from "../vegetation/contract";
import type { LandscapeSampler } from "./sampler";

const W = surfaceCellMetres;
const spacing = 6200; // mm; also reserve against an independently seeded retained forest.
const detail = 16; // flight edition: four metres per interior quad, metre-sampled edge fans.

/** @param s - Authorised final relief and climate.
 * @returns A bounded per-owner worker projection and a host-reconstructible transport pin.
 * Both sides prepare the same digest without keeping a list of resident or historical sites. */
export async function prepareLandscapeVegetation(s: LandscapeSampler) {
  const distribution = await VegetationDistribution.prepare({
    seed: s.seed,
    frame: s.frame,
    featureKey: "landscape/woody",
    minRadiusMm: 290,
    maxRadiusMm: 655,
    minSpacingMm: spacing,
    maxSlopePermille: 720,
  });
  const ground: VegetationGround = {
    frame: s.frame,
    digest: await canonicalHash([
      "nature:landscape-forest/v1",
      s.digest,
      terrainMeshVersion,
      detail,
    ]),
    attempts: (cell) => {
      // Four quadrant reads keep an isolated marsh or dry corner from dictating
      // the entire cell. One world-space distribution owns each signed cell.
      let sum = 0;
      for (const dx of [W / 4, (3 * W) / 4])
        for (const dz of [W / 4, (3 * W) / 4])
          sum += s.sample(cell.x * W + dx, cell.z * W + dz).treeDensity;
      return Math.round(12 * sum); // At most 48 sites before 3x3 halo thinning.
    },
    sample: (x, z, radius) => {
      // A retained region owns its own forest. Never guess its seedlings, or
      // allow a neighbouring root disc to extend into an unsurveyed owner.
      if (s.distanceToPreserved(x, z) * 1000 < spacing + radius || x % W === 0 || z % W === 0)
        return { kind: "Protected" };
      const p = s.sample(x, z);
      if (p.heightMm - p.stageMm <= radius) return { kind: "Wet" };
      if (p.treeDensity < 0.11) return { kind: "Unsupported" };
      const dx = s.heightMm(x + 1, z) - s.heightMm(x - 1, z),
        dz = s.heightMm(x, z + 1) - s.heightMm(x, z - 1);
      return {
        kind: "Supported",
        heightMm: p.heightMm,
        slopePermille: Math.ceil(Math.hypot(dx, dz) / 2),
      };
    },
  };
  /** @param cell - Cell identity, not residency. @returns Detached transport expectation. */
  const expected = (cell: SurfaceCell): VegetationTileBinding => {
    if (!isSurfaceCell(cell)) throw RangeError("Invalid landscape forest owner");
    return {
      frame: s.frame,
      owner: { x: cell.x, z: cell.z },
      recipeDigest: distribution.digest,
      groundDigest: ground.digest,
      featureScope: distribution.featureScope,
    };
  };
  return Object.freeze({
    expected,
    /** @param cell - Requested signed owner. @param options - Existing scatter budgets and telemetry.
     * @param supplied - Same worker's pinned flight bank; omitted only for independent reproduction.
     * @returns A detached projection with no unsupported, wet or floating trunk centres. */
    build(cell: SurfaceCell, options?: VegetationOptions, supplied?: TerrainTile): VegetationTile {
      const tile = supplied ?? new TerrainTileBuilder(s).build(cell, detail);
      if (
        tile.detail !== detail ||
        tile.frame !== s.frame ||
        tile.samplerDigest !== s.digest ||
        tile.cell.x !== cell.x ||
        tile.cell.z !== cell.z
      )
        throw Error("Stale landscape tree bank");
      const sites = distribution.distribute(cell, ground, options);
      if (!sites.candidates.length) return sites;
      return seat(s, sites, tile);
    },
  });
}

/** Re-read the actual indexed reference mesh. A trunk is accepted only if every
 * potentially intersecting triangle has all vertices dry. Since clearance is affine,
 * this excludes even a sliver of the clipped surface under the closed root disc.
 * @param s - Same prepared stage as the water projection. @param sites - Spaced sites.
 * @param tile - Covered owner mesh. @returns Grounded proposals, preserving original slot keys. */
function seat(s: LandscapeSampler, sites: VegetationTile, tile: TerrainTile): VegetationTile {
  const { positions: p, indices: ix } = tile.geometry;
  const ox = W * tile.cell.x,
    oz = W * tile.cell.z;
  const wet = new Int8Array(p.length / 3);
  /** @param k - XYZ buffer offset. @returns Cached wet status only for a visited corner. */
  const submerged = (k: number): boolean => {
    if (!wet[k / 3])
      wet[k / 3] =
        s.stageMm(ox + Number(p[k]), oz + Number(p[k + 2])) >= 1000 * Number(p[k + 1]) ? 1 : -1;
    return wet[k / 3] === 1;
  };
  const candidates = sites.candidates.flatMap((site) => {
    const x = site.xM - ox,
      z = site.zM - oz,
      r = site.radiusMm / 1000;
    let y: number | undefined;
    for (let i = 0; i < ix.length; i += 3) {
      const a = 3 * Number(ix[i]),
        b = 3 * Number(ix[i + 1]),
        c = 3 * Number(ix[i + 2]);
      const ax = Number(p[a]),
        az = Number(p[a + 2]),
        bx = Number(p[b]),
        bz = Number(p[b + 2]),
        cx = Number(p[c]),
        cz = Number(p[c + 2]);
      if (
        x + r < Math.min(ax, bx, cx) ||
        x - r > Math.max(ax, bx, cx) ||
        z + r < Math.min(az, bz, cz) ||
        z - r > Math.max(az, bz, cz)
      )
        continue;
      if (submerged(a) || submerged(b) || submerged(c)) return [];
      if (y !== undefined) continue;
      // Barycentric coordinates of the vertical ray. Accept a shared edge on
      // either incident face; its two endpoint heights are bit-identical.
      const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      const u = ((z - az) * (cx - ax) - (x - ax) * (cz - az)) / area;
      const v = ((bz - az) * (x - ax) - (bx - ax) * (z - az)) / area;
      if (u >= 0 && v >= 0 && u + v <= 1)
        y = (1 - u - v) * Number(p[a + 1]) + u * Number(p[b + 1]) + v * Number(p[c + 1]);
    }
    // Avoid explicit floating-point nudges in the geometry; quantize into the
    // surface by less than one millimetre, matching vegetation coordinates.
    return y === undefined ? [] : [Object.freeze({ ...site, heightMm: Math.floor(y * 1000) })];
  });
  return Object.freeze({ ...sites, candidates: Object.freeze(candidates) });
}
