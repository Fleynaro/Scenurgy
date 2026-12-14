import {
  canonicalHash,
  ContractFault,
  deriveSeedDigest,
  isSurfaceCell,
  parseDurableId,
  parseWorldSeed,
  surfaceCellMetres,
  surfaceGridVersion,
} from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import { VegetationContextMissing, vegetationVersion } from "./contract";
import type {
  VegetationCandidate,
  VegetationGround,
  VegetationOptions,
  VegetationRecipe,
  VegetationTile,
} from "./contract";

/** Murmur3's 32-bit finalizer; unsigned output is a draw, never a feature identifier. */
function mix(word: number): number {
  let v = Math.imul(word ^ (word >>> 16), 0x85ebca6b);
  v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
  return (v ^ (v >>> 16)) >>> 0;
}
const wordRange = 0x1_0000_0000;

/** Internal competition includes raw eligible candidates even when those candidates would not survive. */
interface Eligible extends Omit<VegetationCandidate, "key"> {
  readonly cell: SurfaceCell;
}

/** Compare priority first, then the numeric logical address. Hash collisions cannot merge candidates. */
function ranksBefore(a: Eligible, b: Eligible): boolean {
  return (
    (a.priority - b.priority ||
      a.cell.x - b.cell.x ||
      a.cell.z - b.cell.z ||
      a.ordinal - b.ordinal) < 0
  );
}

/** Immutable prepared recipe. Invoke per explicit owner cell from a bounded worker context. */
export class VegetationDistribution {
  private constructor(
    private readonly recipe: VegetationRecipe,
    private readonly word: number,
    /** Stable namespace of the feature keys, distinct from the versioned recipe digest.
     * An independent receiver uses this value, never a worker's first candidate. */
    public readonly featureScope: string,
    public readonly digest: string,
  ) {}

  /** @param input - Seeded distribution policy; all measurements in mm except gradient.
   * @returns Prepared sampler with pinned logical scope and versioned recipe, no surface reads.
   */
  public static async prepare(input: VegetationRecipe): Promise<VegetationDistribution> {
    if (input.seed.length > 4096 || input.featureKey.length > 192)
      throw new ContractFault("BudgetExceeded", "/recipe", "Scatter key or seed exceeds budget");
    if (
      !input.featureKey.length ||
      !Number.isSafeInteger(input.minRadiusMm) ||
      !Number.isSafeInteger(input.maxRadiusMm) ||
      input.minRadiusMm < 1 ||
      input.maxRadiusMm < input.minRadiusMm ||
      input.maxRadiusMm > 32_000 ||
      !Number.isSafeInteger(input.minSpacingMm) ||
      input.minSpacingMm < 0 ||
      input.minSpacingMm > 64_000 ||
      !Number.isSafeInteger(input.maxSlopePermille) ||
      input.maxSlopePermille < 0
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/recipe",
        "Invalid scatter footprint, spacing, slope or feature",
      );
    const recipe = Object.freeze({
      frame: parseDurableId(input.frame, "/frame"),
      seed: parseWorldSeed(input.seed),
      featureKey: input.featureKey,
      minRadiusMm: input.minRadiusMm,
      maxRadiusMm: input.maxRadiusMm,
      minSpacingMm: input.minSpacingMm,
      maxSlopePermille: input.maxSlopePermille,
    });
    // Read and detach all parameters before hashing. A job, camera, LOD or mutable plan revision
    // never determines the sequence of draws; a changed surface re-filters the same raw sites.
    const [stream, scope, digest] = await Promise.all([
      deriveSeedDigest(recipe.seed, {
        feature: recipe.featureKey,
        providerVersion: vegetationVersion,
        purpose: "candidate",
        candidate: "surface-grid",
      }),
      canonicalHash([vegetationVersion, surfaceGridVersion, recipe.frame, recipe.featureKey]),
      canonicalHash([vegetationVersion, surfaceGridVersion, recipe]),
    ]);
    const result = new VegetationDistribution(
      recipe,
      Number.parseInt(stream.slice(0, 8), 16),
      scope,
      digest,
    );
    Object.freeze(result);
    return result;
  }

  /** @param cell - One half-open surface owner; neighbors are read-only.
   * @param ground - Immutable snapshot; absent context is not evidence of free space.
   * @param options - Bounded host work limits and optional OpenTelemetry operation.
   * @returns Accepted owned proposals only, in stable source-ordinal order; throws on incomplete context.
   */
  public distribute(
    cell: SurfaceCell,
    ground: VegetationGround,
    options: VegetationOptions = {},
  ): VegetationTile {
    let span: Pick<OperationObservation, "finish"> | undefined;
    try {
      span = options.observe?.("nature.vegetation.distribute");
    } catch {
      /* Exporters have no generation authority. */
    }
    const stats = {
      "scenurgy.scatter.attempts": 0,
      "scenurgy.scatter.ineligible": 0,
      "scenurgy.scatter.comparisons": 0,
      "scenurgy.scatter.emitted": 0,
    };
    let outcome = "InternalError";
    try {
      if (
        !isSurfaceCell(cell) ||
        ground.frame !== this.recipe.frame ||
        !/^[a-f0-9]{64}$/u.test(ground.digest) ||
        ground.digest.length !== 64
      )
        throw new ContractFault(
          "InvalidRequirement",
          "/ground",
          "Invalid cell, frame or snapshot digest",
        );
      const maxAttempts = options.maxAttempts ?? 576,
        maxComparisons = options.maxComparisons ?? 36_864;
      if (![maxAttempts, maxComparisons].every((n) => Number.isSafeInteger(n) && n >= 0))
        throw new RangeError("Invalid vegetation work budget");
      const owner = Object.freeze({ x: cell.x || 0, z: cell.z || 0 }),
        batch: { cell: SurfaceCell; count: number }[] = [];
      const countFor = (source: SurfaceCell): number => {
        const n = ground.attempts(source);
        if (n === undefined) throw new VegetationContextMissing({ kind: "Density", cell: source });
        if (!Number.isSafeInteger(n) || n < 0 || n > 64)
          throw new ContractFault(
            "InvalidRequirement",
            "/ground/density",
            "Density must be 0..64 attempts per cell",
          );
        return n;
      };
      const own = countFor(owner);
      if (own > 0) {
        // Maximum pair influence is 64 m. Whole-metre anchors in a non-touching cell
        // are at least 65 m away; the entire relevant halo fits in eight neighbors.
        for (let dx = -1; dx <= 1; dx++)
          for (let dz = -1; dz <= 1; dz++) {
            const source = Object.freeze({ x: owner.x + dx, z: owner.z + dz });
            if (!isSurfaceCell(source)) continue; // Only the shared grid's absolute limits imply known absence.
            const count = dx === 0 && dz === 0 ? own : countFor(source);
            stats["scenurgy.scatter.attempts"] += count;
            batch.push({ cell: source, count });
          }
      }
      if (stats["scenurgy.scatter.attempts"] > maxAttempts)
        throw new ContractFault(
          "BudgetExceeded",
          "/attempts",
          "Scatter sampling exceeds host work budget",
        );
      const all: Eligible[] = [],
        owned: Eligible[] = [];
      for (const source of batch)
        for (let ordinal = 0; ordinal < source.count; ordinal++) {
          const candidate = this.eligible(source.cell, ordinal, ground);
          if (!candidate) {
            stats["scenurgy.scatter.ineligible"]++;
            continue;
          }
          all.push(candidate);
          if (source.cell.x === owner.x && source.cell.z === owner.z) owned.push(candidate);
        }
      if (owned.length * all.length > maxComparisons)
        throw new ContractFault(
          "BudgetExceeded",
          "/comparisons",
          "Scatter competition exceeds host work budget",
        );
      const candidates: VegetationCandidate[] = [];
      for (const point of owned) {
        const blocked = all.some((other) => {
          stats["scenurgy.scatter.comparisons"]++;
          if (!ranksBefore(other, point)) return false;
          // Subtract exact frame metres BEFORE converting to millimetres. Squaring an
          // absolute position at a remote origin would lose precision and is unnecessary.
          const dx = (point.xM - other.xM) * 1000,
            dz = (point.zM - other.zM) * 1000;
          const spacing = Math.max(this.recipe.minSpacingMm, point.radiusMm + other.radiusMm);
          return dx * dx + dz * dz < spacing * spacing;
        });
        if (!blocked)
          candidates.push(
            Object.freeze({
              key: [this.featureScope, point.cell.x, point.cell.z, point.ordinal].join("/"),
              ordinal: point.ordinal,
              xM: point.xM,
              zM: point.zM,
              heightMm: point.heightMm,
              radiusMm: point.radiusMm,
              priority: point.priority,
            }),
          );
      }
      stats["scenurgy.scatter.emitted"] = candidates.length;
      outcome = "Distributed";
      return Object.freeze({
        version: vegetationVersion,
        grid: surfaceGridVersion,
        frame: this.recipe.frame,
        owner,
        recipeDigest: this.digest,
        groundDigest: ground.digest,
        candidates: Object.freeze(candidates),
      });
    } catch (error) {
      if (error instanceof ContractFault) outcome = error.code;
      if (error instanceof VegetationContextMissing) outcome = "MissingContext";
      throw error;
    } finally {
      try {
        span?.finish(outcome === "Distributed" ? "ok" : "error", outcome, stats);
      } catch {
        /* Diagnostics must not hide a completed or failed job. */
      }
    }
  }

  /** @param cell - Canonical signed source cell. @param ordinal - Density channel draw index.
   * @param ground - Final support and exclusion read projection. @returns Eligible raw site or known rejection.
   */
  private eligible(
    cell: SurfaceCell,
    ordinal: number,
    ground: VegetationGround,
  ): Eligible | undefined {
    // Two's-complement int32 X then Z; priority, X, Z and radius each have their own fixed lane.
    const h = mix(mix(mix(this.word ^ cell.x) ^ cell.z) ^ ordinal);
    const xM =
        cell.x * surfaceCellMetres + Math.floor((mix(h ^ 1) / wordRange) * surfaceCellMetres),
      zM = cell.z * surfaceCellMetres + Math.floor((mix(h ^ 2) / wordRange) * surfaceCellMetres);
    const radiusMm =
      this.recipe.minRadiusMm +
      Math.floor(
        (mix(h ^ 3) / wordRange) * (this.recipe.maxRadiusMm - this.recipe.minRadiusMm + 1),
      );
    const s = ground.sample(xM, zM, radiusMm);
    if (!s) throw new VegetationContextMissing({ kind: "Footprint", xM, zM, radiusMm });
    if (s.kind !== "Supported") {
      if (["Protected", "Wet", "Unsupported"].includes(s.kind)) return;
      throw new ContractFault(
        "InvalidRequirement",
        "/ground/sample",
        "Invalid ground classification",
      );
    }
    if (
      !Number.isSafeInteger(s.heightMm) ||
      !Number.isSafeInteger(s.slopePermille) ||
      s.slopePermille < 0
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/ground/sample",
        "Invalid finalized surface sample",
      );
    if (s.slopePermille > this.recipe.maxSlopePermille) return;
    return { cell, ordinal, xM, zM, radiusMm, heightMm: s.heightMm, priority: mix(h) };
  }
}
