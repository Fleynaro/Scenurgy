import { surfaceCellMetres } from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { LakeWitness } from "../hydrology/lake";
import { clipWet, face, readBank, twiceArea, WetSets } from "../hydrology/water-bank";
import type { BankPoint, LakeBank } from "../hydrology/water-bank";

export type { LakeBank } from "../hydrology/water-bank";
/** A declared lake level and seed in frame space. A request alone is not a water right
 * or flow proof; a caller can bind it to a sampled spill witness or other trusted design. */
export interface LakeMeshRequest {
  readonly frame: DurableId;
  readonly surfaceDigest: string;
  readonly seedXM: number;
  readonly seedZM: number;
  readonly waterLevelMm: number;
}
export interface WaterMesh {
  readonly kind: "WaterMesh";
  readonly cell: SurfaceCell;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint32Array;
  /** Metrics from the projected, clipped triangles; units are square metres and cubic metres. */
  readonly areaM2: number;
  readonly volumeM3: number;
  /** True means continuation is unresolved. This output never extrapolates to a neighboring cell. */
  readonly touchesTileBoundary: boolean;
}
export type LakeMeshResult =
  | WaterMesh
  | { readonly kind: "Dry"; readonly reason: "SeedNotSubmerged" }
  | {
      readonly kind: "Unknown";
      readonly reason: "StaleBank" | "SeedOutsideBank" | "BelowMeshPrecision";
    }
  | { readonly kind: "BudgetExceeded"; readonly reason: "InputMesh" | "OutputTriangles" };
export interface LakeMeshOptions {
  /** Input index triples. Costs are also hard-capped at 32,768 faces and 65,536 source vertices. */
  readonly maxInputTriangles?: number;
  /** Output triangles actually emitted, at most two per input face. Refusal publishes no partial mesh. */
  readonly maxOutputTriangles?: number;
  readonly observe?: (phase: "nature.hydrology.water_mesh") => Pick<OperationObservation, "finish">;
}

/** @param lake - Successful local priority-flood depression. @returns A sampling request, not a
 * promise that the coarser D4 footprint agrees with a differently tessellated terrain mesh. */
export function lakeMeshRequest(lake: LakeWitness): LakeMeshRequest {
  const g = lake.grid;
  return {
    frame: lake.frame,
    surfaceDigest: lake.surfaceDigest,
    seedXM: g.originXM + (lake.seed % g.columns) * g.spacingM,
    seedZM: g.originZM + Math.floor(lake.seed / g.columns) * g.spacingM,
    waterLevelMm: lake.waterLevelMm,
  };
}

/** @param bank - The exact terrain index and position buffers being displayed (not the ideal height sampler).
 * @param request - Seed and level pinned to the same frame and sampler.
 * @param options - Per-call caps and aggregate observation; no vertex-level tracing.
 * @returns A transferable horizontal sheet above just the seed-connected wet terrain, or a typed refusal.
 * GPU positions are local like the terrain: translate by cell times surfaceCellMetres, never by seed. */
export function buildLakeMesh(
  bank: LakeBank,
  request: LakeMeshRequest,
  options: LakeMeshOptions = {},
): LakeMeshResult {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("nature.hydrology.water_mesh");
  } catch {
    /* An absent exporter cannot change the shoreline. */
  }
  let result: LakeMeshResult | undefined;
  try {
    result = solve(bank, request, options);
    return result;
  } finally {
    try {
      span?.finish(
        result ? "ok" : "error",
        result?.kind === "WaterMesh" ? "WaterMesh" : (result?.reason ?? "InvalidBank"),
        result?.kind === "WaterMesh"
          ? { "scenurgy.hydrology.water_triangles": result.indices.length / 3 }
          : {},
      );
    } catch {
      /* Preserve the original geometry result or error. */
    }
  }
}

function solve(bank: LakeBank, request: LakeMeshRequest, options: LakeMeshOptions): LakeMeshResult {
  const inputLimit = options.maxInputTriangles ?? 32768,
    outputLimit = options.maxOutputTriangles ?? 65536;
  if (
    ![inputLimit, outputLimit].every((n) => Number.isSafeInteger(n) && n >= 0) ||
    !Number.isFinite(request.seedXM) ||
    !Number.isFinite(request.seedZM) ||
    !Number.isSafeInteger(request.waterLevelMm)
  )
    throw new RangeError("Invalid lake mesh request or budget");
  if (bank.frame !== request.frame || bank.samplerDigest !== request.surfaceDigest)
    return { kind: "Unknown", reason: "StaleBank" };
  if (bank.indices.length / 3 > Math.min(32768, inputLimit) || bank.positions.length / 3 > 65536)
    return { kind: "BudgetExceeded", reason: "InputMesh" };
  // Terrain elevations are already Float32 metres. Comparing a decimal millimetre
  // level as a JS double can accidentally connect pockets across an exactly level saddle.
  const level = Math.fround(request.waterLevelMm / 1000);
  const points = readBank(bank, level),
    sets = new WetSets(points.length);
  const seed = {
    x: request.seedXM - bank.cell.x * surfaceCellMetres,
    z: request.seedZM - bank.cell.z * surfaceCellMetres,
  };
  let covered = false,
    seeded: number | undefined;
  for (let i = 0; i < bank.indices.length; i += 3) {
    const tri = face(points, bank.indices, i),
      [a, b, c] = tri;
    const wet = tri.filter((p) => p.depth > 0);
    const first = wet[0];
    if (first) for (const other of wet) sets.join(first.key, other.key);
    const wa = twiceArea(b, c, seed),
      wb = twiceArea(c, a, seed),
      wc = twiceArea(a, b, seed);
    // Barycentric numerators sum to the face area. Strict positive depth prevents
    // joining basins through a shoreline seed or over a zero-width contact.
    if (wa >= 0 && wb >= 0 && wc >= 0) {
      covered = true;
      if (first && wa * a.depth + wb * b.depth + wc * c.depth > 0) seeded = first.key;
    }
  }
  if (!covered) return { kind: "Unknown", reason: "SeedOutsideBank" };
  if (seeded === undefined) return { kind: "Dry", reason: "SeedNotSubmerged" };
  const component = sets.root(seeded),
    lookup = new Map<number, number>();
  const positions: number[] = [],
    indices: number[] = [];
  let volumeM3 = 0,
    areaM2 = 0,
    touchesTileBoundary = false;
  const vertex = (p: BankPoint): number => {
    const existing = lookup.get(p.key);
    if (existing !== undefined) return existing;
    const idx = positions.length / 3;
    positions.push(p.x, level, p.z);
    lookup.set(p.key, idx);
    return idx;
  };
  for (let i = 0; i < bank.indices.length; i += 3) {
    const tri = face(points, bank.indices, i);
    if (!tri.some((p) => p.depth > 0 && sets.root(p.key) === component)) continue;
    // A positive-depth exterior vertex proves that the water reaches the bounded tile's edge;
    // an isolevel contact alone does not authorize a cross-tile continuation.
    touchesTileBoundary ||= tri.some(
      (p) =>
        p.depth > 0 &&
        (p.x === 0 || p.z === 0 || p.x === surfaceCellMetres || p.z === surfaceCellMetres),
    );
    const polygon = clipWet(tri),
      a = polygon[0];
    if (!a) continue;
    for (let j = 2; j < polygon.length; j++) {
      const b = polygon[j - 1],
        c = polygon[j];
      if (!b || !c) throw new Error("Incomplete clipped polygon");
      const area = twiceArea(a, b, c) / 2;
      if (area <= 0) continue; // Coincident shoreline endpoints can collapse after Float32 conversion.
      if (indices.length / 3 >= outputLimit)
        return { kind: "BudgetExceeded", reason: "OutputTriangles" };
      indices.push(vertex(a), vertex(b), vertex(c));
      areaM2 += area;
      // The depth over one planar triangle is affine, so its integral is area times
      // mean vertex depth. Only a rounded shoreline coordinate incurs Float32 error.
      volumeM3 += (area * (a.depth + b.depth + c.depth)) / 3;
    }
  }
  if (!indices.length) return { kind: "Unknown", reason: "BelowMeshPrecision" };
  const normals = new Float32Array(positions.length);
  for (let j = 1; j < normals.length; j += 3) normals[j] = 1;
  return {
    kind: "WaterMesh",
    cell: { ...bank.cell },
    positions: Float32Array.from(positions),
    normals,
    indices: Uint32Array.from(indices),
    areaM2,
    volumeM3,
    touchesTileBoundary,
  };
}
