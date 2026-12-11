import {
  canonicalHash,
  deriveSeedDigest,
  freezeData,
  parseDurableId,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import {
  buildRiverReach,
  verifyRiverReach,
  TerrainTileBuilder,
  terrainMeshVersion,
} from "@scenurgy/nature-pack";
import type {
  LakeBank,
  RiverReachOptions,
  RiverReachRequest,
  TerrainHeightSource,
  TerrainTile,
  TerrainTileOptions,
} from "@scenurgy/nature-pack";
import type { GroundHeightGrid } from "@scenurgy/settlement-pack";

/** This separate, versioned cross section does not change the existing seed-to-upland mapping. */
export const riverSiteFrame = parseDurableId("site:surface", "");
export const siteGroundProfile = freezeData({
  version: "nature:terraced-reach/v1",
  grid: surfaceGridVersion,
  mesh: terrainMeshVersion,
  frame: riverSiteFrame,
  cell: { x: 0, z: 0 },
  detail: 16,
  centerX: 16,
  halfWidth: 4,
  collarWidth: 4,
  benchJoin: 4,
  startZ: 8,
  endZ: 56,
  zeroDatumWaterAtOriginMm: 7000,
  waterDropMmPerMetre: 125,
  benchAtDatumMm: 8000,
  depthChoicesMm: [1000, 1500, 2000],
  datumStepMm: 500,
  datumSteps: 7,
  quantumMm: 125,
} as const);
const p = siteGroundProfile;
export const referenceBounds = freezeData({
  frame: riverSiteFrame,
  min: [0, -8, 0],
  max: [64, 16, 64],
} as const);

/** The surfaces in this edition are reference geometry, not editable/resident World objects.
 * A future bent or multi-cell reach needs its own versioned inputs, not a change at this pin. */
export async function buildRiverSiteGround(seed: WorldSeed, tileOptions: TerrainTileOptions = {}) {
  const draw = await deriveSeedDigest(seed, {
    feature: "reference/river-terrace",
    providerVersion: p.version,
    purpose: "vertical-section",
    candidate: "single-cell",
  });
  const datum = ((parseInt(draw.slice(0, 2), 16) % p.datumSteps) - 3) * p.datumStepMm;
  const bedDepth = p.depthChoicesMm[parseInt(draw.slice(2, 4), 16) % p.depthChoicesMm.length];
  if (bedDepth === undefined) throw Error("Missing pinned river section");
  const digest = await canonicalHash({ seed, profile: p, datum, bedDepth });
  const level = (z: number) => datum + p.zeroDatumWaterAtOriginMm - p.waterDropMmPerMetre * z;
  const sampler: TerrainHeightSource = {
    frame: p.frame,
    digest,
    bandCount: 1,
    heightMm: (x, z) => {
      const distance = Math.abs(x - p.centerX),
        water = level(z);
      const risingBank = water + 1000;
      const blend = Math.max(
        0,
        Math.min(1, (distance - p.halfWidth - p.collarWidth) / p.benchJoin),
      );
      // Bed, exact sloping contact, dry bank, then a terrace. Quantize only the authored surface;
      // the verifier below will reject unsurveyable Float32 positions rather than rounding them.
      const height =
        distance <= p.halfWidth
          ? water - bedDepth * (1 - distance / p.halfWidth)
          : distance <= p.halfWidth + p.collarWidth
            ? water + (1000 * (distance - p.halfWidth)) / p.collarWidth
            : (1 - blend) * risingBank + blend * (datum + p.benchAtDatumMm);
      return p.quantumMm * Math.round(height / p.quantumMm);
    },
  };
  const tile = new TerrainTileBuilder(sampler).build(p.cell, p.detail, tileOptions);
  if (!(tile.geometry.indices instanceof Uint16Array))
    throw Error("Changed river-site reference index format");
  const bank: LakeBank = {
    frame: tile.frame,
    samplerDigest: tile.samplerDigest,
    cell: tile.cell,
    positions: tile.geometry.positions,
    indices: tile.geometry.indices,
  };
  return { bank, tile, sourceMm: level(p.startZ), outletMm: level(p.endZ) };
}

/** Materialize the passive channel of this installed terrace without choosing a parcel, bridge or
 * semantic graph. The same bank/profile/budgets are used by every composition, and returning the
 * exact request preserves existing edition fingerprints in saved cottage and parcel Worlds.
 * @param ground - The actual terrain and immutable source/outlet elevations from this terrain edition.
 * @param minCenterDepthMm - Required depth over the complete longitudinal channel centreline.
 * @param verify - Independently read back the emitted water triangles; never consult renderer state.
 * @param diagnostics - Optional bounded hydrology observation, not a replacement for a physical check.
 * @returns Owned water geometry, the measured wet exclusion and exact request, or a local refusal. */
export function surveyTerracedReach(
  ground: Pick<Awaited<ReturnType<typeof buildRiverSiteGround>>, "bank" | "sourceMm" | "outletMm">,
  minCenterDepthMm: number,
  verify: boolean,
  diagnostics: Pick<RiverReachOptions, "observe"> = {},
) {
  const { bank, sourceMm, outletMm } = ground;
  const request: RiverReachRequest = {
    profile: {
      frame: bank.frame,
      sourceDigest: bank.samplerDigest,
      complete: true,
      sourceMm,
      outletMm,
      minGradePermille: p.waterDropMmPerMetre,
      maxGradePermille: p.waterDropMmPerMetre,
      stations: [
        {
          xMm: p.centerX * 1000,
          zMm: p.startZ * 1000,
          window: { minMm: sourceMm, maxMm: sourceMm },
        },
        { xMm: p.centerX * 1000, zMm: p.endZ * 1000, window: { minMm: outletMm, maxMm: outletMm } },
      ],
    },
    halfWidthMm: p.halfWidth * 1000,
    bankMarginMm: p.collarWidth * 1000,
    minCenterDepthMm: minCenterDepthMm,
  };
  const limits = { maxBankTriangles: 2048, maxStations: 2, ...diagnostics };
  const reach = buildRiverReach(bank, request, limits);
  if (reach.kind !== "Witness") return reach;
  const proof = verify ? verifyRiverReach(bank, request, reach.mesh, limits) : reach;
  if (proof.kind !== "Verified" && proof.kind !== "Witness") return proof;
  return { kind: "Witness", mesh: reach.mesh, wet: proof.footprint, request } as const;
}

/** Exact closed interior crop. Do not certify the subdivided outer cells as a plain height grid. */
export type SurveyedGrid = Omit<GroundHeightGrid, "protected" | "protectedComplete"> & {
  readonly surface: "triangulatedCells";
};
export interface SiteGroundMeasurements {
  readonly grid: SurveyedGrid;
  /** Full tile range, including every referenced perimeter fan and boundary vertex. */
  readonly lowMm: number;
  readonly highMm: number;
}

const hasReferencePins = (tile: { readonly version: string; readonly grid: string }) =>
  tile.version === p.mesh && tile.grid === p.grid;

/** Read physical evidence out of the indexed faces, not the terrain recipe or a synthetic DEM.
 * An inside triangle must be exactly one of the two upward native triangles in a 4m square.
 * This catches holes, duplicate coverage, disconnected corner heights and encroaching faces.
 * No geometric tolerance is justified for these intentionally exact, dyadic lattice values. */
export function measureRiverSiteGround(tile: TerrainTile): SiteGroundMeasurements | undefined {
  const { positions, indices } = tile.geometry;
  if (
    tile.frame !== p.frame ||
    tile.cell.x !== 0 ||
    tile.cell.z !== 0 ||
    tile.detail !== p.detail ||
    !hasReferencePins(tile) ||
    positions.length > 4096 ||
    indices.length > 8192 ||
    !indices.length ||
    indices.length % 3 ||
    positions.length % 3
  )
    return undefined;
  const spacing = 64 / p.detail,
    count = p.detail - 1,
    first = spacing,
    last = 64 - spacing;
  const heights: (number | null)[] = Array<number | null>(count * count).fill(null);
  const faces = new Uint8Array((count - 1) ** 2);
  let lowMm = Infinity,
    highMm = -Infinity;
  for (let i = 0; i < indices.length; i += 3) {
    const corners: { x: number; z: number; h: number }[] = [];
    for (let j = i; j < i + 3; j++) {
      const index = indices[j];
      if (index === undefined) return undefined;
      const x = positions[3 * index],
        y = positions[3 * index + 1],
        z = positions[3 * index + 2];
      if (
        x === undefined ||
        y === undefined ||
        z === undefined ||
        !Number.isInteger(x) ||
        !Number.isInteger(z) ||
        x < 0 ||
        x > 64 ||
        z < 0 ||
        z > 64 ||
        !Number.isSafeInteger(1000 * y) ||
        y < referenceBounds.min[1] ||
        y > referenceBounds.max[1]
      )
        return undefined;
      const h = 1000 * y;
      lowMm = Math.min(lowMm, h);
      highMm = Math.max(highMm, h);
      corners.push({ x, z, h });
    }
    const x0 = Math.min(...corners.map((v) => v.x)),
      x1 = Math.max(...corners.map((v) => v.x));
    const z0 = Math.min(...corners.map((v) => v.z)),
      z1 = Math.max(...corners.map((v) => v.z));
    if (x1 <= first || x0 >= last || z1 <= first || z0 >= last) continue;
    if (
      x0 < first ||
      z0 < first ||
      x1 > last ||
      z1 > last ||
      x1 - x0 !== spacing ||
      z1 - z0 !== spacing ||
      x0 % spacing ||
      z0 % spacing
    )
      return undefined;
    const codes: number[] = [];
    for (const v of corners) {
      if ((v.x !== x0 && v.x !== x1) || (v.z !== z0 && v.z !== z1)) return undefined;
      const index = (v.z / spacing - 1) * count + v.x / spacing - 1;
      if (heights[index] !== null && heights[index] !== v.h) return undefined;
      heights[index] = v.h;
      // Clockwise on XZ: NW=0, SW=1, SE=2, NE=3. Cyclic index rotations preserve a face;
      // the opposite winding, the other diagonal, or an overlap is not this reference recipe.
      codes.push(v.x === x0 ? (v.z === z0 ? 0 : 1) : v.z === z0 ? 3 : 2);
    }
    const key = codes.join(""),
      a = ["012", "120", "201"].includes(key),
      b = ["023", "230", "302"].includes(key);
    if (!a && !b) return undefined;
    const finger = (z0 / spacing - 1) * (count - 1) + x0 / spacing - 1;
    const mask = faces[finger],
      bit = a ? 1 : 2;
    if (mask === undefined || mask & bit) return undefined;
    faces[finger] = mask | bit;
  }
  if (faces.some((v) => v !== 3) || heights.some((v) => v === null)) return undefined;
  return {
    lowMm,
    highMm,
    grid: {
      frame: p.frame,
      sourceDigest: tile.samplerDigest,
      surface: "triangulatedCells",
      columns: count,
      rows: count,
      originXmm: first * 1000,
      originZmm: first * 1000,
      spacingMm: spacing * 1000,
      heightsMm: heights,
    },
  };
}
