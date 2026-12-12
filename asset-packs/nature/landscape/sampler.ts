import {
  canonicalHash,
  ContractFault,
  deriveSeedDigest,
  isSurfaceCell,
  isSurfaceIndex,
  surfaceCellMetres,
} from "@scenurgy/contracts";
import type { WorldSeed, DurableId, SurfaceCell } from "@scenurgy/contracts";
import type { TerrainHeightSource } from "../builders/tile";
import { ReliefSampler, signedNoise } from "../terrain/relief";
import type { ReliefRecipe } from "../terrain/relief";
import { climate, ramp } from "./climate";
import type { LandscapeClimate } from "./climate";

/** Any geometry, stage, climate or transition-policy change needs a new edition. */
export const landscapeVersion = "nature:drainage-landscape/v2";
/** Optional previously solved domain. No coordinates from a particular scene are built in. */
export interface PreservedLandscape {
  /** First included cell, signed XZ. */ readonly min: SurfaceCell;
  /** First excluded cell in each dimension. */ readonly maxExclusive: SurfaceCell;
}
/** Immutable numeric controls. These are authored solution values, never interpreted as hard constraints. */
export interface LandscapeControls {
  /** Offset from the regional heat field, [-1,1]. */ readonly heat?: number;
  /** Offset from the regional rainfall field, [-1,1]. */ readonly moisture?: number;
  /** Multiplier for tectonic displacement, [0,2]. */ readonly uplift?: number;
}
/** Surface query at a single shared lattice node. */
export interface LandscapeSample extends LandscapeClimate {
  /** Signed elevation in frame millimetres. */ readonly heightMm: number;
  /** Actual water only where strictly above bed. */ readonly waterLevelMm?: number;
  /** Hydraulic potential for clipping mixed triangles; not permission to flood dry land. */ readonly stageMm: number;
  /** Dominant wet feature where applicable. */ readonly waterKind?:
    | "estuary"
    | "river"
    | "lake"
    | "cascade";
}
type Section = Pick<LandscapeSample, "heightMm" | "stageMm" | "waterKind">;
const W = surfaceCellMetres;

/** Validate and detach the protected cell rectangle before any await.
 * @param domain - Optional fixed half-open footprint. @returns A deeply immutable snapshot. */
function preserve(domain?: PreservedLandscape): PreservedLandscape | undefined {
  if (!domain) return;
  const { min, maxExclusive: max } = domain;
  if (
    !isSurfaceCell(min) ||
    !isSurfaceIndex(max.x, true) ||
    !isSurfaceIndex(max.z, true) ||
    min.x >= max.x ||
    min.z >= max.z
  )
    throw new ContractFault(
      "InvalidRequirement",
      "/preserve",
      "Expected a positive signed cell rectangle",
    );
  return Object.freeze({
    min: Object.freeze({ x: min.x, z: min.z }),
    maxExclusive: Object.freeze({ x: max.x, z: max.z }),
  });
}

/** Stateless worker-local procedural drainage. Warp coordinates, not a tile: cross-channel
 * displacement is independent of residency, and longitudinal grade descends toward the
 * same outlet on either side of a cell edge. Unknown or authored civil works must be
 * solved separately, never inferred from this surface. */
export class LandscapeSampler implements TerrainHeightSource {
  /** @param seed - Validated world seed for companion distributions.
   * @param frame - Surface frame. @param digest - Pin includes inherited base, controls and prior ownership.
   * @param base - Exact inherited sampler. @param word - Independent landscape stream.
   * @param datum - Signed sea-level millimetres. @param controls - Resolved authored settings.
   * @param preserved - Optional legacy cells left untouched including their normal halos. */
  private constructor(
    public readonly seed: WorldSeed,
    public readonly frame: DurableId,
    public readonly digest: string,
    private readonly base: ReliefSampler,
    private readonly word: number,
    private readonly datum: number,
    private readonly controls: Required<LandscapeControls>,
    public readonly preserved: PreservedLandscape | undefined,
  ) {}
  /** Eight extra four-corner fields are charged even inside the protected core. */
  public get bandCount(): number {
    return this.base.bandCount + 8;
  }
  /** @param input - Existing bounded relief recipe; its datum also fixes the sea plane.
   * @param domain - Optional retained domain; blending starts outside its normal halo.
   * @param controls - Optional normalized climate and uplift choices.
   * @returns Frozen reconstruction with no tiles, journals or renderer objects retained. */
  public static async prepare(
    input: ReliefRecipe,
    domain?: PreservedLandscape,
    controls: LandscapeControls = {},
  ): Promise<LandscapeSampler> {
    const retained = preserve(domain),
      { seed, frame, datumMm: datum, featureKey: feature } = input;
    const settings = Object.freeze({
      heat: controls.heat ?? 0,
      moisture: controls.moisture ?? 0,
      uplift: controls.uplift ?? 1,
    });
    if (
      !Object.values(settings).every(Number.isFinite) ||
      Math.abs(settings.heat) > 1 ||
      Math.abs(settings.moisture) > 1 ||
      settings.uplift < 0 ||
      settings.uplift > 2
    )
      throw new ContractFault("InvalidRequirement", "/climate", "Invalid climate or uplift factor");
    // Allow 300 m of extra headroom for the valley envelope. Refuse, never clamp a source pin.
    if (input.bands.length > 8)
      throw new ContractFault("BudgetExceeded", "/bands", "At most eight relief bands");
    if (Math.abs(datum) + input.bands.reduce((sum, b) => sum + b.amplitudeMm, 0) > 3_700_000)
      throw new ContractFault(
        "InvalidRequirement",
        "/datumMm",
        "Landscape exceeds the elevation envelope",
      );
    const base = await ReliefSampler.prepare(input);
    const [key, digest] = await Promise.all([
      deriveSeedDigest(seed, {
        feature,
        providerVersion: landscapeVersion,
        purpose: "catchment",
        candidate: "regional",
      }),
      canonicalHash([landscapeVersion, base.digest, retained ?? null, settings]),
    ]);
    const sampler = new LandscapeSampler(
      seed,
      frame,
      digest,
      base,
      Number.parseInt(key.slice(0, 8), 16),
      datum,
      settings,
      retained,
    );
    Object.freeze(sampler);
    return sampler;
  }
  /** @param x - Frame X metres. @param z - Frame Z metres.
   * @returns Non-negative Euclidean distance to retained terrain; infinity if nothing is retained. */
  public distanceToPreserved(x: number, z: number): number {
    if (!this.preserved) return Infinity;
    const { min, maxExclusive: max } = this.preserved;
    return Math.hypot(
      Math.max(0, min.x * W - x, x - max.x * W),
      Math.max(0, min.z * W - z, z - max.z * W),
    );
  }
  /** @param x - Whole frame X metres. @param z - Whole frame Z metres.
   * @returns Final elevation only, omitting climate draws on all normal halo reads. */
  public heightMm(x: number, z: number): number {
    return this.section(x, z).heightMm;
  }
  /** @param x - Whole frame X metres. @param z - Whole frame Z metres.
   * @returns Unclipped water potential for two-sided normals without climate draws. */
  public stageMm(x: number, z: number): number {
    return this.section(x, z).stageMm;
  }
  /** @param x - Whole frame X metres. @param z - Whole frame Z metres.
   * @returns Geometry and climate from one calculation, so ecological and water masks cannot drift. */
  public sample(x: number, z: number): LandscapeSample {
    const section = this.section(x, z),
      { heightMm, stageMm } = section;
    return {
      ...section,
      ...climate(
        this.word,
        x,
        z,
        (heightMm - this.datum) / 1000,
        (heightMm - stageMm) / 1000,
        this.controls.heat,
        this.controls.moisture,
      ),
      ...(stageMm > heightMm ? { waterLevelMm: stageMm } : {}),
    };
  }

  /** @param x - Frame metres. @param z - Frame metres.
   * @returns One section of a warped valley, its incision and potential water stage (mm).
   * Repeated reads have constant cost and require neither upstream residency nor an unbounded cache. */
  private section(x: number, z: number): Section {
    const base = this.base.heightMm(x, z);
    // Retain the one metre square halo (sqrt(2) covers diagonal corner reads). A collar fades both
    // displacement and water depth. No new wet placement may cross a prior survey boundary.
    const distance = this.distanceToPreserved(x, z);
    const blend = ramp(Math.SQRT2, 60, distance);
    if (blend === 0) return { heightMm: base, stageMm: base - 3000 };
    const word = this.word;
    // A 3:4:5 basis gives a unit rotation without trigonometric drift. Seed offsets break
    // the correlation of the origin with a drainage divide, mouth or channel centre.
    const u = (4 * x - 3 * z) / 5 + (word & 1023),
      v = (3 * x + 4 * z) / 5 + ((word >>> 10) & 2047);
    // Maximum transverse derivative of the warps together is below one
    // (3*46/390 + 3*24*0.26/83; fine ripples depend only on v), so adjacent flow lines cannot fold into one another.
    const cross =
      u +
      46 * signedNoise(word, 0, u, v, 390) +
      24 * signedNoise(word, 1, u * 0.26, v, 83) +
      4.5 * signedNoise(word, 9, 0, v, 27);
    const station = v + 158 * signedNoise(word, 2, cross, v / 4, 480);
    // Opposite hillsides meet at a divide. The sea band spans +/-64 m. Beyond it
    // level rises 18 mm per horizontal metre, with a shelf for a widening reservoir
    // and a 12 m escarpment over four metres. Downhill traversal never gains level.
    const inland = Math.abs(station - 2048 * Math.round(station / 2048)) - 64;
    const drop = ramp(498, 502, inland);
    const stage =
      18 * (Math.min(190, Math.max(0, inland)) + Math.max(0, inland - 345)) + 12000 * drop;
    const lake = ramp(192, 240, inland) * (1 - ramp(290, 342, inland));
    // Radius is never below the coarse 8 m grid scale until the spring tapers out.
    const axis = Math.abs(cross - 448 * Math.round(cross / 448));
    const radius =
      (14 + lake * 47 + (5 + lake * 12) * signedNoise(word, 3, u, v, 41)) *
      (1 - ramp(805, 936, inland));
    const rigidity = ramp(-0.45, 0.54, signedNoise(word, 4, x, z, 340));
    const crest = 1 - Math.abs(signedNoise(word, 5, x, z, 103));
    const detail = 750 * signedNoise(word, 6, x, z, 18);
    // Weak strata form wide floodplains. Resistant ridges leave a narrow incised
    // ravine; dry undulation cannot lower a remote hill beneath the same water plane.
    const valley = ramp(0, 100, axis);
    const uplift = rigidity * this.controls.uplift;
    const hills = Math.max(
      1800,
      4800 +
        detail +
        (base - this.datum) * (0.23 + 0.61 * rigidity) +
        uplift * (12000 + 76000 * crest * crest) * valley,
    );
    const shore = 165 * inland + 2.8 * detail;
    const bank = ramp(radius, radius + 10 + 55 * (1 - rigidity), axis);
    const plain = shore + (hills - shore) * ramp(5, 102, inland);
    // The negative bowl meets both banks continuously; discharge dwindles near
    // a spring. The shore remains submerged beyond the mouth, not a dry river cap.
    const bed = -Math.max(0, radius - axis) * 190;
    const inlandBed = axis < radius ? bed : Math.min(plain, (axis - radius) * 155 + bank * hills);
    // A rock step belongs at the channel, not an endless straight cliff cut across
    // every hill. Smooth the drop over a shoulder as we leave the banks; maintain
    // positive freeboard over the channel stage on all dry land.
    const lift = 12000 * (ramp(341, 660, inland) - drop) * ramp(radius + 8, 130, axis);
    const incision = Math.min(plain, inlandBed + 1800 * ramp(805, 936, inland));
    const depth = incision + Math.max(-Math.max(0, incision - 1800), lift);
    // Transition in two non-overlapping phases. First match *dry* banks to the
    // hydraulic potential. Only then lower a bed into it. Interpolating water
    // directly toward the retained heights produced uphill lakes at the collar.
    const freeboard = Math.max(1800, depth);
    const cut = freeboard + (depth - freeboard) * ramp(60, 96, distance);
    const heightMm = Math.round(base + blend * (this.datum + stage + cut - base)) || 0;
    const stageMm = Math.round((base - 3000) * (1 - blend) + blend * (this.datum + stage)) || 0;
    if (heightMm >= stageMm) return { heightMm, stageMm };
    const waterKind =
      inland <= 0 ? "estuary" : drop > 0 && drop < 1 ? "cascade" : lake > 0 ? "lake" : "river";
    return { heightMm, stageMm, waterKind };
  }
}
