import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import { TerrainTileBuilder } from "@scenurgy/nature-pack";
import type { ReliefSampler } from "@scenurgy/nature-pack";
import { terrainDomain } from "./terrain-design";

/** The query names the fixed reference triangulation. Renderer choice never changes its truth. */
export const reliefDetail = 8;
const width = surfaceCellMetres,
  pitch = width / reliefDetail;
/** Summary over one exact, closed reference cell, in Float32 metres as emitted by actual terrain. */
export interface ReliefRange {
  readonly lowM: number;
  readonly highM: number;
}
/** Bounded specialist port. Absence means missing coverage, not flat terrain. The planning result is
 * never publication authority: positive and negative decisions both get independent geometry checks. */
export type TerrainSurvey = (
  sampler: ReliefSampler,
  cell: SurfaceCell,
  signal: AbortSignal,
) => Promise<ReliefRange | undefined>;

/** The only finite cell domain authorized by the installed reference design. */
export function reliefCells(): SurfaceCell[] {
  const d = terrainDomain(),
    out: SurfaceCell[] = [];
  for (let z: number = d.min.z; z < d.maxExclusive.z; z++)
    for (let x: number = d.min.x; x < d.maxExclusive.x; x++) out.push({ x, z });
  return out;
}
/** @param sampler - Exact seed/design/feature reconstruction for this attempt.
 * @param cell - One signed cell in the authoritatively scoped domain.
 * @param signal - A retired solve cannot run another row of sample work.
 * @returns Predicted extrema of the mesh's 333 distinct source samples. Do not assume that a band
 * amplitude envelope is reachable. A piecewise-affine face has extrema at its vertices. */
export const surveyReferenceRelief: TerrainSurvey = async (sampler, cell, signal) => {
  let lowM = Infinity,
    highM = -Infinity;
  // Enumerate the closed native mesh's support set without constructing triangle buffers.
  // Regular grid corners, one-metre perimeter and boundary-fan centres are all necessary.
  for (let z = 0; z <= width; z++) {
    signal.throwIfAborted();
    for (let x = 0; x <= width; x++) {
      const edge = x === 0 || x === width || z === 0 || z === width;
      const corner = x % pitch === 0 && z % pitch === 0;
      const fan =
        x % pitch === pitch / 2 &&
        z % pitch === pitch / 2 &&
        (x === pitch / 2 || x === width - pitch / 2 || z === pitch / 2 || z === width - pitch / 2);
      if (!edge && !corner && !fan) continue;
      const height = Math.fround(sampler.heightMm(cell.x * width + x, cell.z * width + z) / 1000);
      lowM = Math.min(lowM, height);
      highM = Math.max(highM, height);
    }
  }
  return Promise.resolve({ lowM, highM });
};
/** @param sampler - Exact installed recipe, never an alleged maximum from a specialist.
 * @param signal - Verify bounded cells only on a live attempt.
 * @returns Independent measurement of *referenced* vertices of actual indexed triangles. This does
 * not enumerate the planner's formula; it will catch a missing boundary-fan or changed tessellation.
 * GPU upload, approximate DEMs and visual material readiness are not needed for static evidence. */
export function measureEmittedRelief(sampler: ReliefSampler, signal: AbortSignal): ReliefRange {
  let lowM = Infinity,
    highM = -Infinity;
  const builder = new TerrainTileBuilder(sampler);
  for (const c of reliefCells()) {
    signal.throwIfAborted();
    const { geometry } = builder.build(c, reliefDetail, {
      maxBandEvaluations: 20000,
      maxOutputBytes: 65536,
    });
    for (const index of geometry.indices) {
      const h = geometry.positions[index * 3 + 1];
      if (h === undefined || !Number.isFinite(h))
        throw new Error("Invalid terrain reference triangle");
      lowM = Math.min(lowM, h);
      highM = Math.max(highM, h);
    }
  }
  return { lowM, highM };
}
