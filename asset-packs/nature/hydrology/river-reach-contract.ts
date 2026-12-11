import {
  ContractFault,
  isSurfaceCell,
  parseDurableId,
  surfaceCellMetres,
} from "@scenurgy/contracts";
import type { DurableId, SurfaceCell } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { RiverProfile } from "./river-level";
import type { PatchDomain } from "./river-patch";
import type { LakeBank } from "./water-bank";

/** Pin the algorithm and its conservative, open-ended, single-tile evidence semantics. */
export const riverReachVersion = "nature:conforming-river-reach/v1";

/** One passive, cardinal, straight, constant-width reach on a pinned final terrain. */
export interface RiverReachRequest {
  /** The ordered source-to-outlet guide in signed frame millimetres. Its digest identifies the bank. */
  readonly profile: RiverProfile;
  /** Horizontal distance from centreline to each actual terrain/water contact. No rounded end caps. */
  readonly halfWidthMm: number;
  /** Positive minimum vertical water depth along the entire centreline, not an average. */
  readonly minCenterDepthMm: number;
  /** Positive width of dry terrain that must flank each shoreline. Defaults to one half-width. */
  readonly bankMarginMm?: number;
}

/** Closed frame-space horizontal projection of the verified water, including either open end's section. */
export interface RiverFootprint {
  readonly minXmm: number;
  readonly maxXmm: number;
  readonly minZmm: number;
  readonly maxZmm: number;
}

/** Data-only, transferable water geometry. X/Z are tile-local metres; Y is in the shared frame. */
export interface RiverReachMesh {
  readonly frame: DurableId;
  readonly sourceDigest: string;
  readonly cell: SurfaceCell;
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly indices: Uint16Array;
}
export type ReachPhase = "nature.hydrology.build_reach" | "nature.hydrology.verify_reach";
export interface RiverReachOptions {
  /** Actual indexed terrain triangles, checked before touching its vertex buffer. */
  readonly maxBankTriangles?: number;
  /** Guide knots, checked before copying geometry or allocating the two-rail strip. */
  readonly maxStations?: number;
  /** One best-effort aggregate observation; no per-station or per-face telemetry. */
  readonly observe?: (phase: ReachPhase) => Pick<OperationObservation, "finish">;
}

/** None of these outcomes carries a partial reservation; geometric rejection is assignment-local. */
export type RiverReachRefusal =
  | { readonly kind: "BudgetExceeded"; readonly reason: "Stations" | "BankMesh" }
  | {
      readonly kind: "Unknown";
      readonly reason:
        | "IncompletePath"
        | "MissingHeightWindow"
        | "StaleBank"
        | "UnsupportedGuide"
        | "BankCoverage"
        | "MeshPrecision";
    }
  | {
      readonly kind: "Rejected";
      readonly reason: "Profile" | "WaterGeometry" | "BedDepth" | "Shoreline" | "OpenBank";
    };
export type RiverReachVerification =
  | RiverReachRefusal
  | { readonly kind: "Verified"; readonly footprint: RiverFootprint };
export type RiverReachResult =
  | RiverReachRefusal
  | { readonly kind: "Witness"; readonly footprint: RiverFootprint; readonly mesh: RiverReachMesh };

/** Bounded, validated conversion from the signed frame guide to bank-local millimetres. */
export interface ReachLayout {
  readonly kind: "Layout";
  readonly wet: PatchDomain;
  readonly collar: PatchDomain;
  readonly footprint: RiverFootprint;
  readonly centreV: number;
  /** Local along-axis coordinates in original source-to-outlet order. */
  readonly knots: readonly number[];
}

const tileMm = 1000 * surfaceCellMetres;
const height = (n: number): boolean => Number.isInteger(n) && n >= -(2 ** 31) && n < 2 ** 31;
const nonnegative = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;
function invalid(message: string): never {
  throw new ContractFault("InvalidRequirement", "/river/reach", message);
}

/** @param bank - Concrete tile addressed by a frame and source version.
 * @param request - Exact grant; a bend or open/incomplete survey is not a dry-ground proof.
 * @param options - Host work ceilings, clamped by this edition's absolute maxima.
 * @returns A plan local to the signed tile, or a typed refusal before large reads/allocations.
 */
export function locateReach(
  bank: LakeBank,
  request: RiverReachRequest,
  options: RiverReachOptions,
): ReachLayout | RiverReachRefusal {
  const { profile: p, halfWidthMm: w, minCenterDepthMm } = request,
    m = request.bankMarginMm ?? w;
  const maxStations = options.maxStations ?? 128,
    maxFaces = options.maxBankTriangles ?? 16_384;
  if (!nonnegative(maxStations) || !nonnegative(maxFaces))
    throw new RangeError("Invalid reach limits");
  if (p.stations.length > Math.min(128, maxStations))
    return { kind: "BudgetExceeded", reason: "Stations" };
  if (bank.indices.length > 3 * Math.min(16_384, maxFaces) || bank.positions.length > 3 * 65_536)
    return { kind: "BudgetExceeded", reason: "BankMesh" };
  parseDurableId(p.frame, "/river/frame");
  if (!isSurfaceCell(bank.cell) || !/^[0-9a-f]{64}$/u.test(p.sourceDigest))
    invalid("Invalid bank identity");
  if (bank.frame !== p.frame || bank.samplerDigest !== p.sourceDigest)
    return { kind: "Unknown", reason: "StaleBank" };
  if (
    ![w, m, minCenterDepthMm].every((n) => height(n) && n > 0) ||
    !height(p.sourceMm) ||
    !height(p.outletMm) ||
    !nonnegative(p.minGradePermille) ||
    !nonnegative(p.maxGradePermille) ||
    p.minGradePermille > p.maxGradePermille ||
    p.maxGradePermille > 1_000_000
  )
    invalid("Invalid river width, bank collar, depth or grade");
  if (!p.complete) return { kind: "Unknown", reason: "IncompletePath" };
  const a = p.stations[0],
    b = p.stations.at(-1);
  if (!a || !b || p.stations.length < 2)
    invalid("A complete river needs distinct source and outlet stations");
  for (const s of p.stations) {
    if (!Number.isSafeInteger(s.xMm) || !Number.isSafeInteger(s.zMm))
      invalid("Invalid guide coordinate");
    if (!s.window) return { kind: "Unknown", reason: "MissingHeightWindow" };
    if (!height(s.window.minMm) || !height(s.window.maxMm) || s.window.minMm > s.window.maxMm)
      invalid("Invalid local water window");
  }
  const axis =
    b.xMm === a.xMm && b.zMm !== a.zMm ? "z" : b.zMm === a.zMm && b.xMm !== a.xMm ? "x" : undefined;
  if (!axis) return { kind: "Unknown", reason: "UnsupportedGuide" };
  const ox = bank.cell.x * tileMm,
    oz = bank.cell.z * tileMm;
  const alongOrigin = axis === "x" ? ox : oz,
    acrossOrigin = axis === "x" ? oz : ox;
  const centreV = (axis === "x" ? a.zMm : a.xMm) - acrossOrigin;
  const dir = Math.sign(axis === "x" ? b.xMm - a.xMm : b.zMm - a.zMm);
  const knots: number[] = [];
  for (const s of p.stations) {
    const u = (axis === "x" ? s.xMm : s.zMm) - alongOrigin;
    const v = (axis === "x" ? s.zMm : s.xMm) - acrossOrigin;
    if (v !== centreV || (knots.length && dir * (u - Number(knots.at(-1))) <= 0))
      return { kind: "Unknown", reason: "UnsupportedGuide" };
    if (u < 0 || u > tileMm || v - w - m < 0 || v + w + m > tileMm)
      return { kind: "Unknown", reason: "BankCoverage" };
    knots.push(u);
  }
  const minU = Math.min(...knots),
    maxU = Math.max(...knots),
    minV = centreV - w,
    maxV = centreV + w;
  const wet = { axis, minU, maxU, minV, maxV } as const;
  const footprint =
    axis === "x"
      ? { minXmm: ox + minU, maxXmm: ox + maxU, minZmm: oz + minV, maxZmm: oz + maxV }
      : { minXmm: ox + minV, maxXmm: ox + maxV, minZmm: oz + minU, maxZmm: oz + maxU };
  return {
    kind: "Layout",
    wet,
    collar: { ...wet, minV: minV - m, maxV: maxV + m },
    footprint,
    centreV,
    knots,
  };
}
