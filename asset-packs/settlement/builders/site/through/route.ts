import type { SitePoint } from "../stream";
import { noise } from "../stream";

/** Both editions keep the same opposed station leases. The latter
 * also owes a traversable lateral shelf under the ridge. */
export type ThroughEdition = "opposed/v1" | "alcove/v1";

/** @param edition - Optional surface contract.
 * @returns False for the historical internal return. No unknown string
 * may downgrade to the simpler single-mouth proof. */
export function twoCourts(edition: unknown) {
  if (edition === undefined) return false;
  if (edition !== "opposed/v1" && edition !== "alcove/v1")
    throw RangeError("Unsupported passage edition");
  return true;
}

/** Hard, metric constraints of one installed light-to-light service.
 * They do not authorise a second public road on a neighbouring station. */
export interface ThroughDemand {
  /** Depth of the covered traverse below both exterior landings. */ readonly fallMm: number;
  /** Maximum ascent or descent, in millimetres per horizontal metre. */ readonly gradePermille: number;
  /** Required transverse excursion on either side of the portal line. */ readonly bowMm: number;
  /** Minimum width of the surveyed walking bed normal to the route. */ readonly bedMm: number;
  /** First bend relative to the outward-facing (+Z) public entrance. */ readonly bank:
    | "west"
    | "east"
    | "either";
}

/** Metres of open sky inside the far end of the owned pad. */
export const apron = 2.4;
/** Depth of the sloping cut between the top of the arch and inner sill. */
export const collar = 2.6;
const lead = 1.4;

/** @param q - Installed exact mechanical constraints.
 * @returns A conservative odd-grid reservation in metres. Protect one
 * missing outer pitch (at most 10 m), both inclines, the return landing,
 * two shoulders per bend and at least two opposed excursions. */
export function throughParcel(q: ThroughDemand) {
  const { fallMm, gradePermille, bowMm, bedMm, bank } = q;
  if (
    ![fallMm, gradePermille, bowMm, bedMm].every(Number.isSafeInteger) ||
    fallMm < 4100 ||
    fallMm > 4500 ||
    gradePermille < 185 ||
    gradePermille > 245 ||
    bowMm < 2250 ||
    bowMm > 5000 ||
    bedMm < 1100 ||
    bedMm > 1600 ||
    !["west", "east", "either"].includes(bank)
  )
    throw RangeError("Invalid underground traverse");
  const bow = bowMm / 1000;
  const run = Math.max(((4.7 / 4.94) * fallMm) / gradePermille, collar + lead + 4 * bow);
  return {
    widthM: Math.ceil(10 + 2 * Math.max(8, bow + 4)),
    depthM: Math.ceil(10 + 4 * run + apron),
  };
}

/** @param q - Installed tolerances. @param depth - Half-depth between
 * the graded rim stations, in metres. @param seed - Stable owner key.
 * @returns A bounded non-cardinal route. The derivative of a half sine
 * over at least four times its amplitude is at most pi/4. Its chords
 * therefore fit an independently checkable swept strip. A wider required
 * excursion can reduce the number of bends in the same footprint. */
export function traverse(q: ThroughDemand, depth: number, seed: number) {
  const run = (2 * depth - apron) / 4;
  const y = -q.fallMm / 1000;
  // Nature rejects a canonical drop above 4.7 m. Avoid rounding back to
  // 4.700000000000001 when it removes this scale; do not relax its check.
  const scale = q.fallMm / 4940;
  const vertical = (4.7 * scale) / scale > 4.7 ? scale - Number.EPSILON : scale;
  const bow = q.bowMm / 1000;
  const length = 2 * (run - collar - lead);
  const waves = Math.min(4, Math.floor(length / (4 * bow)));
  if (waves < 2 || 4.7 * vertical > (run * q.gradePermille) / 1000)
    throw Error("Insufficient traverse");
  const side = q.bank === "west" ? -1 : q.bank === "east" ? 1 : noise(seed, 1, 743) < 0.5 ? -1 : 1;
  const rail: SitePoint[] = [];
  for (let i = 0; i <= 4 * waves; i++) {
    const x = i % 4 === 0 ? 0 : side * bow * Math.sin((i * Math.PI) / 4);
    rail.push([x, y, apron / 2 + length * (0.5 - i / (waves * 4))]);
  }
  return { run, vertical, rail };
}
