import { surfaceCellMetres } from "@scenurgy/contracts";
import type { SurfaceCell } from "@scenurgy/contracts";
import type { CoverForm } from "../builders/ground/parts";
import { ramp } from "./climate";
import type { LandscapeSample } from "./sampler";
import { signedNoise } from "../terrain/relief";

/** Profile, micro-grid, draws, composition and exact contact rules share
 * this edition. Earlier camera witnesses must never pick up new plants. */
export const coverSurveyVersion = "nature:cover-survey/v1";
const W = surfaceCellMetres;
export const stationCount = 128;
export const stationPitch = W / 16;
/** Candidate address within one signed owner. All coordinates are local. */
export interface Station {
  /** Stable micro-quad, even after thinning. */ readonly ordinal: number;
  /** Metres from the owner's west edge. */ readonly x: number;
  /** Metres from the owner's south edge. */ readonly z: number;
  /** Independent placement draw, never a persistent identity. */ readonly priority: number;
  /** Local ledger offset before admission, in 32-bit words. */ readonly offset: number;
}

/** @param n - One signed 32-bit input. @returns Unsigned avalanche word.
 * All integer wrap is deliberate. Hash signed cell addresses independently
 * before multiplication; never truncate metre coordinates near ±2^37. */
function mix(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

/** @param seed - Parent's landscape stream. @param cell - Signed tile.
 * @returns At most one point per four-metre quad and exactly two per
 * eight-metre block. Uniformly permuting the two chosen quadrants avoids
 * the checkerboard bands obtained by using only the block diagonal.
 *
 * The 0.75 m inset always exceeds the fully scaled tip radius
 * (0.66 × 248/224 < 0.731 m). Therefore a neighbouring tile cannot share
 * an anchor or collide with a root; all support and water checks are
 * strictly owner local. Jitter is an exact binary fraction even when added
 * to the largest signed tile offset. */
export function stations(seed: number, cell: SurfaceCell) {
  const local = mix(mix(seed ^ cell.x) ^ cell.z),
    starts = Array<Station | undefined>(256);
  const jitter = (u: number) => 0.75 + ((u & 1023) * 5) / 2048;
  for (let i = 0; i < stationCount / 2; i++) {
    const draw = mix(local ^ i),
      first = draw & 3;
    for (let k = 0; k < 2; k++) {
      const q = k ? (first + 1 + ((draw >>> 2) % 3)) & 3 : first;
      const u = (i % 8) * 2 + (q & 1),
        v = Math.floor(i / 8) * 2 + (q >> 1);
      const ordinal = u + 16 * v,
        priority = mix(local ^ 0xf854c83d ^ ordinal);
      starts[ordinal] = {
        ordinal,
        x: u * stationPitch + jitter(priority),
        z: v * stationPitch + jitter(priority >>> 10),
        priority: mix(priority),
        offset: 4 + (2 * i + k) * 3,
      };
    }
  }
  return starts;
}

/** @param seed - Landscape-derived stream word. @param priority - Per-site
 * source word. @param x - Absolute frame metres. @param z - Likewise.
 * @param sample - Nearest whole-metre heat/moisture/stage measurement.
 * @param grade - Actual rise/run of the supporting triangle.
 * @returns A communal growth habit and quantised render variation, or no
 * growth. No biome enum switch or per-world scatter table participates.
 *
 * Correlated patches span multiple cells. Moisture and altitude affect
 * continuous weights: sprigs under woody cover, dry tuft gaps in steppe,
 * rushes by wet banks, slabs on steep, cold and exposed ground. A dry
 * upland must not turn into a rush bed just because it happens to be low. */
export function coverChoice(
  seed: number,
  priority: number,
  x: number,
  z: number,
  sample: LandscapeSample,
  grade: number,
) {
  if (sample.heightMm <= sample.stageMm || !(grade >= 0 && grade <= 1.1)) return;
  const { temperature, moisture, saturation, treeDensity } = sample;
  const warm = ramp(0.085, 0.315, temperature);
  const green = warm * ramp(0.1, 0.6, moisture);
  const talus = ramp(0.22, 0.95, grade);
  const patch = 0.7 * signedNoise(seed, 29, x, z, 22) + 0.3 * signedNoise(seed, 31, x, z, 9);
  // Keep small pockets in bare and cold country, but not a uniform
  // lawn. The two independently drawn thresholds vary density and
  // composition separately so changing density does not recolour sites.
  const density = (0.17 + 0.56 * green + 0.19 * talus + 0.14 * saturation) * (0.9 + 0.72 * patch);
  if (priority / 4294967296 >= density) return;
  const rock = 0.06 + 1.25 * talus + 0.47 * (1 - green);
  const fertile = (1 - talus) * warm;
  const reed = fertile * ramp(0.19, 0.61, moisture) * saturation * 2.18;
  const heath = fertile * treeDensity * (0.29 + 0.18 * patch);
  const tuft = fertile * (0.3 + 0.62 * moisture) * (1 - 0.57 * saturation);
  const shape = (mix(priority ^ 0xa1b19e7f) / 4294967296) * (rock + reed + heath + tuft);
  const form: CoverForm =
    shape < rock
      ? "outcrop"
      : shape < rock + reed
        ? "sedge"
        : shape < rock + reed + heath
          ? "heath"
          : "tuft";
  const hue = mix(priority ^ 0xc58f474d);
  const pigment = Math.round(
    255 * (0.68 * moisture + 0.17 * saturation + 0.15 * ((hue & 255) / 255)),
  );
  // The three bytes are used directly in instance assembly. Neither
  // camera height nor render quality participates in these draws.
  const scale = 118 + ((hue >>> 8) % 131);
  const turn = mix(priority ^ 0x5d27fb13) >>> 16;
  return { form, pigment, scale, turn };
}
