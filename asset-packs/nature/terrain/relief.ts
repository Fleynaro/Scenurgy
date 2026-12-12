import {
  canonicalHash,
  ContractFault,
  deriveSeedDigest,
  parseDurableId,
  parseWorldSeed,
} from "@scenurgy/contracts";
import type { DurableId, WorldSeed } from "@scenurgy/contracts";

/** The input lattice, rounding, band order and integer mixer all belong to this version. */
export const reliefVersion = "nature:surface-relief/v1";

/** Wavelength in whole metres and peak displacement in integer millimetres. */
export interface ReliefBand {
  readonly kind: "smooth" | "ridge";
  readonly wavelengthM: number;
  readonly amplitudeMm: number;
}

/** Stable world-relative feature address is independent of its World-local frame identity. */
export interface ReliefRecipe {
  readonly seed: WorldSeed;
  readonly frame: DurableId;
  readonly featureKey: string;
  readonly datumMm: number;
  readonly bands: readonly ReliefBand[];
}

/** Avalanche one signed 32-bit word; all additions and products explicitly wrap to 32 bits. */
function mix(word: number): number {
  let v = Math.imul(word ^ (word >>> 16), 0x85ebca6b);
  v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
  return (v ^ (v >>> 16)) >>> 0;
}

/** Hash the *entire* signed coordinate; dropping the high word would repeat relief every 2^32 corners. */
function corner(seed: number, band: number, x: number, z: number): number {
  const xLow = mix(mix(seed ^ band) ^ (x >>> 0));
  const xHigh = mix(xLow ^ Math.floor(x / 0x1_0000_0000));
  const zLow = mix(xHigh ^ (z >>> 0));
  return mix(zLow ^ Math.floor(z / 0x1_0000_0000)) / 0x1_0000_0000;
}
const smooth = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/**
 * Worker-private C1 noise shared by relief and climate. Form remainders before dividing:
 * a far signed lattice point must round like the same sample on its neighbour's halo.
 * @param seed - Prepared unsigned stream word, not an identity.
 * @param lane - Independent draw index within this stream.
 * @param xM - Frame abscissa or a bounded warped coordinate in metres.
 * @param zM - Frame ordinate or a bounded warped coordinate in metres.
 * @param w - Positive validated wavelength in metres.
 * @returns Smooth signed field in [-1,1], four hashed corners, no cache or allocation.
 */
export function signedNoise(seed: number, lane: number, xM: number, zM: number, w: number): number {
  const x = Math.floor(xM / w),
    z = Math.floor(zM / w);
  const u = smooth((xM - x * w) / w),
    v = smooth((zM - z * w) / w);
  const near = lerp(corner(seed, lane, x, z), corner(seed, lane, x + 1, z), u);
  const far = lerp(corner(seed, lane, x, z + 1), corner(seed, lane, x + 1, z + 1), u);
  return 2 * lerp(near, far, v) - 1;
}

/** Immutable worker-local sampler. Preparation pins complete input; sampling is synchronous and side-effect free. */
export class ReliefSampler {
  private constructor(
    public readonly frame: DurableId,
    public readonly digest: string,
    private readonly seedWord: number,
    private readonly datum: number,
    private readonly bands: readonly ReliefBand[],
  ) {}

  /** Number of bands charged per height sample by bounded terrain materialization. */
  public get bandCount(): number {
    return this.bands.length;
  }

  /**
   * Detach and validate the recipe before hashing it. Reusing coordinates under a different
   * pack version or changing a band changes the evidence pin, never a neighboring tile's RNG state.
   * @param input - Bounded recipe from trusted host or validated provider assignment.
   * @returns A prepared sampler for the frame (no generated mesh or realized World facts).
   */
  public static async prepare(input: ReliefRecipe): Promise<ReliefSampler> {
    if (input.bands.length > 8)
      throw new ContractFault("BudgetExceeded", "/bands", "At most eight relief bands");
    if (input.seed.length > 4096)
      throw new ContractFault("BudgetExceeded", "/seed", "Relief seed exceeds its budget");
    if (input.featureKey.length > 192)
      throw new ContractFault(
        "BudgetExceeded",
        "/featureKey",
        "Relief feature key exceeds its budget",
      );
    const seed = parseWorldSeed(input.seed);
    const frame = parseDurableId(input.frame, "/frame");
    const feature = input.featureKey;
    if (!feature.length)
      throw new ContractFault("InvalidRequirement", "/featureKey", "Expected stable feature key");
    const datum = input.datumMm;
    if (!Number.isSafeInteger(datum))
      throw new ContractFault("InvalidRequirement", "/datumMm", "Expected integer millimetres");
    let envelope = Math.abs(datum);
    const bands = input.bands.map((b, i) => {
      if (
        !Number.isInteger(b.wavelengthM) ||
        b.wavelengthM < 2 ||
        b.wavelengthM > 4096 ||
        !Number.isSafeInteger(b.amplitudeMm) ||
        b.amplitudeMm < 0 ||
        !["smooth", "ridge"].includes(b.kind)
      )
        throw new ContractFault("InvalidRequirement", "/bands/" + String(i), "Invalid relief band");
      envelope += b.amplitudeMm;
      return Object.freeze({
        kind: b.kind,
        wavelengthM: b.wavelengthM,
        amplitudeMm: b.amplitudeMm,
      });
    });
    if (envelope > 4_000_000)
      throw new ContractFault(
        "InvalidRequirement",
        "/datumMm",
        "Relief exceeds supported vertical envelope",
      );
    const [stream, digest] = await Promise.all([
      deriveSeedDigest(seed, {
        feature,
        providerVersion: reliefVersion,
        purpose: "relief-corners",
        candidate: "frame-lattice",
      }),
      canonicalHash([reliefVersion, seed, frame, feature, datum, bands]),
    ]);
    const result = new ReliefSampler(
      frame,
      digest,
      Number.parseInt(stream.slice(0, 8), 16),
      datum,
      Object.freeze(bands),
    );
    Object.freeze(result);
    return result;
  }

  /**
   * Sample a frame-space location, not a tile-local coordinate. Integer interpolation remainders
   * are formed before division to retain precision at remote origins and across negative seams.
   * @param xM - Whole metres in the declared frame.
   * @param zM - Whole metres in the declared frame.
   * @returns Millimetre-quantized elevation, rounded once after all band contributions.
   */
  public heightMm(xM: number, zM: number): number {
    // This contains both extreme int32 cells, plus a one-metre normal-sampling halo.
    const limit = 2 ** 31 * 64 + 1;
    if (
      !Number.isSafeInteger(xM) ||
      Math.abs(xM) > limit ||
      !Number.isSafeInteger(zM) ||
      Math.abs(zM) > limit
    )
      throw new ContractFault(
        "InvalidRequirement",
        "/point",
        "Outside supported integer metre lattice",
      );
    let value = this.datum;
    for (let i = 0; i < this.bands.length; i++) {
      const b = this.bands[i];
      if (!b) throw new Error("Missing prepared relief band");
      const centered = signedNoise(this.seedWord, i, xM, zM, b.wavelengthM);
      value += (b.kind === "smooth" ? centered : 1 - Math.abs(centered)) * b.amplitudeMm;
    }
    return Math.round(value) || 0;
  }
}
