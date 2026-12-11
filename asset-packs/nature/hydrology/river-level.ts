import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";

/** Finite admissible water elevations; these are measured/supplied restrictions, not inferred from terrain color. */
export interface WaterWindow {
  readonly minMm: number;
  readonly maxMm: number;
}
/** Ordered, exact planar centreline vertex in a single frame. A missing height window is not unlimited clearance. */
export interface RiverStation {
  readonly xMm: number;
  readonly zMm: number;
  readonly window: WaterWindow | null;
}
export interface RiverProfile {
  readonly frame: DurableId;
  /** Trusted provenance for the accepted path/window evidence, not a digest computed or certified by this solver. */
  readonly sourceDigest: string;
  readonly complete: boolean;
  readonly stations: readonly RiverStation[];
  readonly sourceMm: number;
  readonly outletMm: number;
  /** Millimetres of drop per 1000 mm of horizontal run; both bounds are inclusive. */
  readonly minGradePermille: number;
  readonly maxGradePermille: number;
}
export type RiverLevelResult =
  | {
      readonly kind: "Witness";
      readonly frame: DurableId;
      readonly sourceDigest: string;
      readonly levelsMm: readonly number[];
    }
  | {
      readonly kind: "IncompatibleProfile";
      readonly station: number;
      readonly reason: "Endpoint" | "GradeWindow" | "NoLatticeDrop";
    }
  | { readonly kind: "Unknown"; readonly reason: "IncompletePath" | "MissingHeightWindow" }
  | { readonly kind: "BudgetExceeded"; readonly reason: "Stations" };
export interface RiverLevelOptions {
  readonly maxStations?: number;
  readonly observe?: (
    phase: "nature.hydrology.river_levels",
  ) => Pick<OperationObservation, "finish">;
}

/** Exact integer square root. Newton iterates from an upper power-of-two bound.
 * Coordinates have at most 53 bits and grades at most 20, so work per segment is bounded. */
function isqrt(n: bigint): bigint {
  if (n < 2n) return n;
  let x = 1n << BigInt(Math.ceil(n.toString(2).length / 2));
  for (;;) {
    const next = (x + n / x) / 2n;
    if (next >= x) return x;
    x = next;
  }
}
const max = (a: bigint, b: bigint): bigint => (a > b ? a : b);
const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);
const validHeight = (n: number): boolean =>
  Number.isSafeInteger(n) && n >= -(2 ** 31) && n <= 2 ** 31 - 1;

/** @param path - Complete measured sample polyline and known allowable station heights.
 * @param options - Station cap and optional aggregate host telemetry.
 * @returns A non-rising integer-mm profile, or a failure strictly scoped to this fixed path and grid.
 * This neither excavates a channel nor certifies bed/clearance between sampled stations. */
export function solveRiverLevels(
  path: RiverProfile,
  options: RiverLevelOptions = {},
): RiverLevelResult {
  let span: Pick<OperationObservation, "finish"> | undefined;
  try {
    span = options.observe?.("nature.hydrology.river_levels");
  } catch {
    /* Diagnostics do not change feasibility. */
  }
  let r: RiverLevelResult | undefined;
  try {
    r = solve(path, options.maxStations ?? 4096);
    return r;
  } finally {
    try {
      span?.finish(
        r ? "ok" : "error",
        r?.kind === "Witness" ? "Witness" : (r?.reason ?? "InvalidInput"),
        {
          "scenurgy.hydrology.stations": path.stations.length,
        },
      );
    } catch {
      /* Preserve result on exporter failure. */
    }
  }
}

interface Row {
  lo: bigint;
  hi: bigint;
  /** Inclusive drop bounds FROM the previous station; zero/zero at the head. */
  dLo: bigint;
  dHi: bigint;
}

function solve(p: RiverProfile, cap: number): RiverLevelResult {
  if (!Number.isSafeInteger(cap) || cap < 0) throw new RangeError("Invalid river station budget");
  const n = p.stations.length;
  if (n > Math.min(16384, cap)) return { kind: "BudgetExceeded", reason: "Stations" };
  parseDurableId(p.frame, "/frame");
  if (!/^[0-9a-f]{64}$/u.test(p.sourceDigest))
    throw new ContractFault("InvalidRequirement", "/sourceDigest", "Expected pinned path evidence");
  if (
    !validHeight(p.sourceMm) ||
    !validHeight(p.outletMm) ||
    !Number.isSafeInteger(p.minGradePermille) ||
    !Number.isSafeInteger(p.maxGradePermille) ||
    p.minGradePermille < 0 ||
    p.maxGradePermille < p.minGradePermille ||
    p.maxGradePermille > 1_000_000
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/profile",
      "Invalid endpoint heights or passive grade bounds",
    );
  if (!p.complete) return { kind: "Unknown", reason: "IncompletePath" };
  if (n < 2)
    throw new ContractFault(
      "InvalidRequirement",
      "/stations",
      "A complete river path needs two endpoints",
    );
  if (p.stations.some((s) => s.window === null))
    return { kind: "Unknown", reason: "MissingHeightWindow" };
  const rows: Row[] = [];
  const minGrade = BigInt(p.minGradePermille),
    maxGrade = BigInt(p.maxGradePermille);
  for (let i = 0; i < n; i++) {
    const v = p.stations[i];
    if (
      !v ||
      !v.window ||
      !Number.isSafeInteger(v.xMm) ||
      !Number.isSafeInteger(v.zMm) ||
      !validHeight(v.window.minMm) ||
      !validHeight(v.window.maxMm) ||
      v.window.minMm > v.window.maxMm
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/stations/" + String(i),
        "Invalid measured station",
      );
    let lo = BigInt(v.window.minMm),
      hi = BigInt(v.window.maxMm);
    if (i === 0 || i === n - 1) {
      const pin = BigInt(i === 0 ? p.sourceMm : p.outletMm);
      if (pin < lo || pin > hi)
        return { kind: "IncompatibleProfile", station: i, reason: "Endpoint" };
      lo = pin;
      hi = pin;
    }
    let dLo = 0n,
      dHi = 0n;
    if (i > 0) {
      const parent = p.stations[i - 1],
        prior = rows[i - 1];
      if (!parent || !prior) throw new Error("River station sequence lost its predecessor");
      const dx = BigInt(v.xMm) - BigInt(parent.xMm),
        dz = BigInt(v.zMm) - BigInt(parent.zMm),
        d2 = dx * dx + dz * dz;
      if (d2 === 0n)
        throw new ContractFault(
          "InvalidRequirement",
          "/stations/" + String(i),
          "Zero horizontal segment",
        );
      // Drop d must satisfy (1000d)^2 >= minGrade² * (dx²+dz²) and the
      // symmetric upper bound. Squared integers avoid rounding a diagonal
      // across a hard one-millimetre boundary or losing bits before subtraction.
      const lowerSquared = minGrade * minGrade * d2;
      dLo = isqrt(lowerSquared) / 1000n;
      if ((1000n * dLo) ** 2n < lowerSquared) dLo++;
      dHi = isqrt(maxGrade * maxGrade * d2) / 1000n;
      if (dLo > dHi) return { kind: "IncompatibleProfile", station: i, reason: "NoLatticeDrop" };
      // Every INTEGER in this interval is reachable: the difference of two
      // contiguous integer intervals has no holes. Retain it for reconstruction.
      lo = max(lo, prior.lo - dHi);
      hi = min(hi, prior.hi - dLo);
      if (lo > hi) return { kind: "IncompatibleProfile", station: i, reason: "GradeWindow" };
    }
    rows.push({ lo, hi, dLo, dHi });
  }

  const levels = Array<number>(n);
  let current = BigInt(p.outletMm);
  for (let i = n - 1; i >= 0; i--) {
    levels[i] = Number(current);
    if (i === 0) break;
    const here = rows[i],
      up = rows[i - 1];
    if (!here || !up) throw new Error("Incomplete river reconstruction");
    // Use the lowest feasible upstream elevation for an unpinned station.
    // Choosing the lowest provisional station during the forward pass would
    // discard viable levels needed by a pinned downstream height.
    current = max(up.lo, current + here.dLo);
    if (current > up.hi || current > BigInt(levels[i] ?? 0) + here.dHi)
      throw new Error("Lost feasible river interval");
  }
  return Object.freeze({
    kind: "Witness",
    frame: p.frame,
    sourceDigest: p.sourceDigest,
    levelsMm: Object.freeze(levels),
  });
}
