import { isSurfaceCell, parseLocalId, surfaceCellMetres } from "@scenurgy/contracts";
import {
  buildLakeMesh,
  DrainageField,
  lakeMeshRequest,
  traceSpillLake,
} from "@scenurgy/nature-pack";
import type {
  DrainageOutlet,
  LakeBank,
  LakeMeshOptions,
  LakeMeshRequest,
  ReliefSampler,
  VegetationExclusion,
  WaterMesh,
} from "@scenurgy/nature-pack";
import type { SurfaceCell } from "@scenurgy/contracts";
import { terrainDomain, terrainFrame } from "@scenurgy/nature-pack/elevation/terrain-design";

export type TerrainWater =
  | WaterMesh
  | {
      readonly kind: "NoLocalLake";
      readonly reason: "NoDepression" | "DifferentOwner" | "DrySeed" | "OpenShore";
    }
  | {
      readonly kind: "Unknown";
      readonly reason: "UnpinnedBank" | "OutsideDomain" | "MissingEvidence";
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: string };
/** The profile explores one authorized three-cell region, independently of camera ordering. */
const step = 4,
  side = surfaceCellMetres;
/** @param w - Source-grid columns. @param h - Source-grid rows.
 * @returns All boundary nodes, each an explicitly unresolved frontier. No surrounding World is implied. */
function frontier(w: number, h: number): DrainageOutlet[] {
  const out: DrainageOutlet[] = [];
  for (let z = 0; z < h; z++)
    for (let x = 0; x < w; x++)
      if (x === 0 || z === 0 || x + 1 === w || z + 1 === h)
        out.push({
          id: parseLocalId("border-" + String(z * w + x), "/outlet"),
          x,
          z,
          kind: "frontier",
        });
  return out;
}

export type TerrainWaterPlan =
  | { readonly kind: "Planned"; readonly owner: SurfaceCell; readonly request: LakeMeshRequest }
  | Exclude<TerrainWater, WaterMesh>;
/** Only the tiny immutable plan is retained for the lifetime of the prepared source.
 * No mesh, World, diagnostics session or terrain sample array is kept alive by the cache. */
const plans = new WeakMap<ReliefSampler, TerrainWaterPlan>();

/** @param sampler - Immutable source already admitted by the edition's catalog/authority check.
 * @returns Region-level design candidate, not evidence that this LOD actually has a closed wet bank.
 * Callers preparing multiple LOD masks need only build banks for the owning cell. */
export function planTerrainWater(sampler: ReliefSampler): TerrainWaterPlan {
  if (sampler.frame !== terrainFrame) return { kind: "Unknown", reason: "UnpinnedBank" };
  const prior = plans.get(sampler);
  if (prior) return prior;
  const result = Object.freeze(choose(sampler));
  plans.set(sampler, result);
  return result;
}
function choose(sampler: ReliefSampler): TerrainWaterPlan {
  const domain = terrainDomain();
  const columns = ((domain.maxExclusive.x - domain.min.x) * side) / step + 1,
    rows = ((domain.maxExclusive.z - domain.min.z) * side) / step + 1;
  const grid = {
    frame: terrainFrame,
    originXM: domain.min.x * side,
    originZM: domain.min.z * side,
    columns,
    rows,
    spacingM: step,
  };
  const field = DrainageField.plan(sampler, grid, frontier(columns, rows), {
    maxCells: 1024,
    maxNeighborVisits: 4096,
  });
  if (field.kind === "BudgetExceeded") return field;
  if (field.kind !== "Routed") return { kind: "Unknown", reason: "MissingEvidence" };
  // Select by deepest positive sampled depression, then stable row-major address. The chosen
  // seed and level are region-relative and never depend on the displayed tile or its LOD.
  let bestDepth = 0,
    seed = -1;
  for (let i = 0; i < field.size; i++) {
    const n = field.sample(i),
      depth = n.spillMm - n.baseMm;
    if (depth > bestDepth) {
      bestDepth = depth;
      seed = i;
    }
  }
  if (seed < 0) return { kind: "NoLocalLake", reason: "NoDepression" };
  const lake = traceSpillLake(field, seed, { maxWetCells: 1024, maxRouteNodes: 1024 });
  if (lake.kind === "BudgetExceeded") return lake;
  if (lake.kind !== "Lake") return { kind: "Unknown", reason: "MissingEvidence" };
  const request = lakeMeshRequest(lake);
  // This still-water edition keeps one quarter of the sampled depth as freeboard below
  // the spill. The passive stage is a design choice, not a simulated fill; it is identical
  // for both LODs and never reseeded to force a visible pool.
  const waterLevelMm = request.waterLevelMm - Math.ceil(bestDepth / 4);
  return {
    kind: "Planned",
    owner: Object.freeze({
      x: Math.floor(request.seedXM / side),
      z: Math.floor(request.seedZM / side),
    }),
    request: Object.freeze({ ...request, waterLevelMm }),
  };
}

/** @param sampler - Already admitted upland relief returned by terrainSampler; not an arbitrary world.
 * @param bank - Exact terrain triangles selected for this cell/LOD, with their authority and source pins.
 * @param observe - Optional aggregate observation passed to water clipping, never one span per grid cell.
 * @returns One bounded closed-lake projection in the chosen seed cell. Another cell will never fill
 * the rest of a rejected open lake. No action, durable water or collision readiness is implied. */
export function composeTerrainWater(
  sampler: ReliefSampler,
  bank: LakeBank,
  observe?: LakeMeshOptions["observe"],
): TerrainWater {
  if (
    sampler.frame !== terrainFrame ||
    bank.frame !== sampler.frame ||
    bank.samplerDigest !== sampler.digest
  )
    return { kind: "Unknown", reason: "UnpinnedBank" };
  const domain = terrainDomain(),
    c = bank.cell;
  if (
    !isSurfaceCell(c) ||
    c.x < domain.min.x ||
    c.x >= domain.maxExclusive.x ||
    c.z < domain.min.z ||
    c.z >= domain.maxExclusive.z
  )
    return { kind: "Unknown", reason: "OutsideDomain" };
  const planned = planTerrainWater(sampler);
  if (planned.kind !== "Planned") return planned;
  if (planned.owner.x !== c.x || planned.owner.z !== c.z)
    return { kind: "NoLocalLake", reason: "DifferentOwner" };
  const mesh = buildLakeMesh(bank, planned.request, observe ? { observe } : {});
  if (mesh.kind === "BudgetExceeded") return mesh;
  if (mesh.kind === "Unknown") return { kind: "Unknown", reason: "MissingEvidence" };
  if (mesh.kind === "Dry") return { kind: "NoLocalLake", reason: "DrySeed" };
  // D4 spill evidence is not a proof of a continuous shore on a different triangulation.
  // Reject even if one outer vertex allows positive-depth continuation into an unknown tile.
  return mesh.touchesTileBoundary ? { kind: "NoLocalLake", reason: "OpenShore" } : mesh;
}

/** @param water - Complete projection for a cell; the caller must withhold placements on Unknown/BudgetExceeded.
 * @returns Conservative closed wet exclusion in frame millimetres, absent for intentionally dry cells.
 * Vegetation's disc/rectangle contact will reject trunks that merely graze the bounding shoreline.
 * Enclose masks for all bank LODs that might be visible before admitting a persistent placement. */
export function terrainWaterExclusion(water: TerrainWater): VegetationExclusion | undefined {
  if (water.kind === "NoLocalLake") return undefined;
  if (water.kind !== "WaterMesh") throw new Error("Water coverage is unresolved");
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < water.positions.length; i += 3) {
    const x = Number(water.positions[i]),
      z = Number(water.positions[i + 2]);
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const dx = water.cell.x * side * 1000,
    dz = water.cell.z * side * 1000;
  return {
    kind: "Wet",
    minXMm: dx + Math.floor(minX * 1000),
    minZMm: dz + Math.floor(minZ * 1000),
    maxXMm: dx + Math.ceil(maxX * 1000),
    maxZMm: dz + Math.ceil(maxZ * 1000),
  };
}

/** @param water - A complete tile result. Unknown and BudgetExceeded throw instead of pretending to be dry.
 * @param localXM - Tile-local horizontal metres. @param localZM - Tile-local depth-axis metres.
 * @returns Whether the point lies on an emitted water triangle (including its shoreline). */
export function containsTerrainWater(
  water: TerrainWater,
  localXM: number,
  localZM: number,
): boolean {
  if (!Number.isFinite(localXM) || !Number.isFinite(localZM))
    throw new RangeError("Invalid water query point");
  if (water.kind === "NoLocalLake") return false;
  if (water.kind !== "WaterMesh") throw new Error("Water coverage is unresolved");
  const p = water.positions;
  for (let i = 0; i < water.indices.length; i += 3) {
    const a = Number(water.indices[i]) * 3,
      b = Number(water.indices[i + 1]) * 3,
      c = Number(water.indices[i + 2]) * 3;
    const insideEdge = (j: number, k: number) =>
      (Number(p[k + 2]) - Number(p[j + 2])) * (localXM - Number(p[j])) -
        (Number(p[k]) - Number(p[j])) * (localZM - Number(p[j + 2])) >=
      0;
    if (insideEdge(a, b) && insideEdge(b, c) && insideEdge(c, a)) return true;
  }
  return false;
}
