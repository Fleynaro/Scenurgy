import { covers } from "@scenurgy/generation/routes/coverage";
import {
  clippedPatchElevation,
  isClosedIndexedShell,
  type Face,
  type HorizontalPatch,
  type RouteMesh,
} from "@scenurgy/generation/routes/mesh";
import { literalFaces, literalScale, literalTick } from "./literal-faces";

/** Authoritative original terrain stays in place. This opt-in section only
 * permits an independently verified shallow solid embedded into dry ground.
 * Neither this finite physical bound nor an approval is a geotechnical load rating. */
export interface EmbeddedBearingLimits {
  /** Maximum rise of the finished surface above the lowest observed ground. */
  readonly maxExposedMm: number;
  /** Maximum depth of the sole below the highest observed ground. */
  readonly maxBuriedMm: number;
}

/** Independently measured continuous source height band, in exact local ticks.
 * Retain the two source streams' coverage; this is never a replacement mesh. */
export interface ObservedGroundBand {
  readonly lower: number;
  readonly upper: number;
}

/** The real flat provider section and the source band used to choose it. */
export interface EmbeddedSection extends ObservedGroundBand {
  readonly topMm: number;
  readonly soleMm: number;
}

// Native road stock accepts depths through 1.5 m. Keep this first shallow
// retaining contribution no greater than one metre exposed or buried, with
// at least 125 mm of actual solid on either side of the original surface.
const eighthMm = 125;
const eighthTick = literalScale / 8;
const maxDepthMm = 1500;
const maxSideMm = 1000;
// Match the locally indexed native stock's 64 m span and the small
// pieces used for complete-face coverage elsewhere (not a wider cap).
const maxSpan = 64 * literalScale;
const coverStep = 4 * literalScale;
const axes = { normal: 1, u: 0, v: 2 } as const;

/** @param value - Untrusted option in an explicit review or archived demand.
 * @returns A copied numeric authorization ceiling, or an unknown profile. */
export function readEmbeddedBearingLimits(value: unknown): EmbeddedBearingLimits | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).length !== 2 ||
    !("maxExposedMm" in value) ||
    !("maxBuriedMm" in value)
  )
    return;
  const { maxExposedMm, maxBuriedMm } = value;
  const valid = (v: unknown): v is number =>
    typeof v === "number" &&
    Number.isSafeInteger(v) &&
    v >= eighthMm &&
    v <= maxSideMm &&
    v % eighthMm === 0;
  return valid(maxExposedMm) && valid(maxBuriedMm) ? { maxExposedMm, maxBuriedMm } : undefined;
}

/** Explicit separate terrain-bearing and walking-grade ceilings for one lot.
 * The prior road approval cannot be reused as an approval of a new terrace. */
export interface RaisedLotLimits extends EmbeddedBearingLimits {
  readonly gradePermille: number;
}

/** @param data - The explicit review or cold stored profile.
 * @returns Finite construction limits only, not placement, ground, or permission. */
export function readRaisedLotLimits(data: unknown): RaisedLotLimits | undefined {
  if (
    data === null ||
    typeof data !== "object" ||
    Array.isArray(data) ||
    Object.keys(data).length !== 3 ||
    !("maxExposedMm" in data) ||
    !("maxBuriedMm" in data) ||
    !("gradePermille" in data)
  )
    return;
  const { maxExposedMm, maxBuriedMm, gradePermille } = data;
  const bounds = readEmbeddedBearingLimits({ maxExposedMm, maxBuriedMm });
  // This profile only certifies the short pedestrian access supported by
  // the existing static Site controller; it is not a carriageway grade.
  return bounds &&
    typeof gradePermille === "number" &&
    Number.isSafeInteger(gradePermille) &&
    gradePermille >= 1 &&
    gradePermille <= 150
    ? { ...bounds, gradePermille }
    : undefined;
}

/** Keep projected topology separate from elevation evidence. Only the
 * independently clipped original triangles participate; a sample at each
 * corner, equal aggregate area, or an upward range box cannot hide a hole.
 * @param faces - One original optical or collision terrain stream.
 * @param rect - Closed finite XZ window in dyadic native ticks.
 * @returns Exact conservative extrema with complete coverage, or a refusal. */
export function observeGroundBand(
  faces: readonly Face[],
  rect: HorizontalPatch,
): ObservedGroundBand | "BudgetExceeded" | "IncompleteContext" {
  const { x0, x1, z0, z1 } = rect;
  if (![x0, x1, z0, z1].every(Number.isSafeInteger) || x0 >= x1 || z0 >= z1)
    return "IncompleteContext";
  let lower = Infinity,
    upper = -Infinity;
  const projected = [];
  const flat = ([x, , z]: Face["min"]) => [x, 0, z] as const;
  for (const f of faces) {
    if (f.max[0] < x0 || f.min[0] > x1 || f.max[2] < z0 || f.min[2] > z1) continue;
    const range = clippedPatchElevation(f, rect);
    if (!range) continue;
    if (f.normal[1] <= 0) return "IncompleteContext";
    lower = Math.min(lower, range.min);
    upper = Math.max(upper, range.max);
    const [a, b, c] = f.points;
    projected.push({
      ...f,
      points: [flat(a), flat(b), flat(c)] as const,
      min: flat(f.min),
      max: flat(f.max),
    });
  }
  const cover = covers(projected, { ...axes, sign: 1, plane: 0, u0: x0, u1: x1, v0: z0, v1: z1 });
  if (cover !== "Covered") return cover === "Budget" ? "BudgetExceeded" : "IncompleteContext";
  return { lower, upper };
}

/** @param band - Measured whole-projection union of both original streams.
 * @param limits - Explicit reviewed maximums. @param section - Proposed real slab axes.
 * @returns Whether the unmodified substrate lies *inside* the shallow section everywhere.
 * No safety epsilon or rounded source heights are substituted for measured vertices. */
export function fitsEmbeddedBand(
  band: ObservedGroundBand,
  limits: EmbeddedBearingLimits,
  { soleMm, topMm }: Pick<EmbeddedSection, "soleMm" | "topMm">,
) {
  return fitsEmbeddedEnvelope(band, limits, soleMm / 1000, topMm / 1000, topMm / 1000);
}

/** @param band - Coverage and extrema of the actual continuous original ground.
 * @param limits - Explicit maximum exposure and burial from the reviewed profile.
 * @param soleM - Horizontal structural base. @param lowestTopM - Lowest actual finished endpoint.
 * @param highestTopM - Highest actual finished endpoint. Between them a planar ramp is affine.
 * This deliberately uses the worst independent corners. It proves the whole uneven source
 * is embedded continuously with no unsupported gaps while conservative slopes may refuse. */
export function fitsEmbeddedEnvelope(
  band: ObservedGroundBand,
  limits: EmbeddedBearingLimits,
  soleM: number,
  lowestTopM: number,
  highestTopM: number,
) {
  const sole = literalTick(soleM),
    low = literalTick(lowestTopM),
    high = literalTick(highestTopM),
    expose = literalTick(limits.maxExposedMm / 1000),
    bury = literalTick(limits.maxBuriedMm / 1000);
  return (
    sole !== undefined &&
    low !== undefined &&
    high !== undefined &&
    expose !== undefined &&
    bury !== undefined &&
    low <= high &&
    high - sole <= (maxDepthMm / 1000) * literalScale &&
    band.lower <= band.upper &&
    band.lower >= Math.max(sole + eighthTick, high - expose) &&
    band.upper <= Math.min(low - eighthTick, sole + bury)
  );
}

/** @param band - Original continuous ground, not a derived flat replacement.
 * @returns The highest compatible lattice sole at least 125 mm below the ground.
 * A deeper base only increases maximum burial and cannot rescue a failed fit. */
export function minimumEmbeddedSoleMm(band: ObservedGroundBand) {
  return (Math.floor(band.lower / eighthTick) - 1) * eighthMm;
}

/** @param band - Continuous rectangular bearing evidence.
 * @param limits - Explicit section bounds. @param atMm - Required finished deck level on the section lattice.
 * @returns The minimal-depth real section at that level, or no verified fit. */
export function embeddedSectionAt(
  band: ObservedGroundBand,
  limits: EmbeddedBearingLimits,
  atMm: number,
) {
  if (
    !readEmbeddedBearingLimits(limits) ||
    !Number.isSafeInteger(band.lower) ||
    !Number.isSafeInteger(band.upper) ||
    band.lower > band.upper ||
    !Number.isSafeInteger(atMm) ||
    atMm % eighthMm
  )
    return;
  const soleMm = minimumEmbeddedSoleMm(band);
  if (!fitsEmbeddedBand(band, limits, { soleMm, topMm: atMm })) return;
  return { ...band, soleMm, topMm: atMm } satisfies EmbeddedSection;
}

/** @param band - Continuous signed source band read before stock is generated.
 * @param limits - The Director's explicit section tolerances.
 * @returns An exact dyadic finished level and buried sole, or no viable seated section.
 * The closest safe eighth-metre levels minimize the solid's depth; the world
 * is not made to fit that level by grading or flattening any of its triangles. */
export function selectEmbeddedSection(band: ObservedGroundBand, limits: EmbeddedBearingLimits) {
  const topMm = (Math.ceil(band.upper / eighthTick) + 1) * eighthMm;
  return embeddedSectionAt(band, limits, topMm);
}

/** @param mesh - One entire real bounded slab in a local metric frame.
 * @param region - Bounded requested footprint. It must contain every triangle.
 * @param section - The chosen exact sole and surface elevations in millimetres.
 * @param signal - Lifetime of the native verification.
 * @returns Independent proof of a closed, positive solid with a complete top and bottom
 * at the expected levels. A visual-only overlay or a missing side/bottom cannot retain. */
export function verifyEmbeddedSlab(
  mesh: RouteMesh,
  region: HorizontalPatch,
  section: EmbeddedSection,
  signal: AbortSignal,
): boolean {
  signal.throwIfAborted();
  const sole = literalTick(section.soleMm / 1000),
    top = literalTick(section.topMm / 1000);
  const { x0, x1, z0, z1 } = region;
  if (
    sole === undefined ||
    top === undefined ||
    top <= sole ||
    ![x0, x1, z0, z1].every(Number.isSafeInteger) ||
    x0 >= x1 ||
    z0 >= z1 ||
    x1 - x0 > maxSpan ||
    z1 - z0 > maxSpan
  )
    return false;
  const stock = literalFaces(mesh, region, 8192);
  if (
    typeof stock === "string" ||
    stock.faces.length !== stock.examined ||
    stock.faces.some(
      (f) =>
        f.min[1] < sole ||
        f.max[1] > top ||
        f.min[0] < region.x0 ||
        f.max[0] > region.x1 ||
        f.min[2] < region.z0 ||
        f.max[2] > region.z1,
    ) ||
    !isClosedIndexedShell(stock.faces)
  )
    return false;
  // One owner, one complete closed shell. Tiling only bounds the exact
  // per-piece coverage work; callers cannot omit difficult parts of a roof.
  for (let x = x0; x < x1; x += coverStep)
    for (let z = z0; z < z1; z += coverStep) {
      signal.throwIfAborted();
      const patch = {
        ...axes,
        u0: x,
        u1: Math.min(x + coverStep, x1),
        v0: z,
        v1: Math.min(z + coverStep, z1),
      };
      if (
        covers(stock.faces, { ...patch, sign: 1, plane: top }) !== "Covered" ||
        covers(stock.faces, { ...patch, sign: -1, plane: sole }) !== "Covered"
      )
        return false;
    }
  return true;
}
