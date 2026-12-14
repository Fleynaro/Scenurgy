import { signedNoise } from "../terrain/relief";
import { climate, ramp } from "./climate";

/** One home or frontier station. No row number or resident buffer is a seed. */
export interface HabitatQuery {
  /** Bounded integer stream word, independently salted for each proposal. */
  readonly seed: number;
  /** Signed station column, not a block-local X coordinate. */
  readonly x: number;
  /** Signed station row, not a block-local Z coordinate. */
  readonly z: number;
  /** Physical spacing in metres, inclusive [1,10]. */
  readonly pitch: number;
  /** Original survey extent per side in metres. Never the padded frontier block size. */
  readonly extent: number;
  /** Allowed free uplift in metres, inclusive [0,40]. */
  readonly relief: number;
  /** Authored propensity of woody cover in [0,1]. Paint overrides this field. */
  readonly vegetation: number;
  /** Distance to the closest admitted water in stations; +Infinity on a dry inland run. */
  readonly shore: number;
}
/** Proposal at one station, never authority to edit a survey. */
export interface HabitatStation {
  /** Absolute height over basin datum in metres. */ readonly y: number;
  /** Fractional woody propensity. */ readonly vegetation: number;
  /** Fractional exposed lithology. */ readonly rock: number;
}
const unit = (x: number) => Math.max(0, Math.min(1, x));

/** @param q - Complete metric habitat input.
 * @returns A dry-field proposal prior to pinned heights, excavation, clearings
 * and road work. Wet stations are imposed by the caller's solved hydrograph.
 * Four-corner signed bands include high address bits and never use block size.
 * This short-scale field intentionally does not impose the open world's separate
 * absolute river course on an already surveyed or explicitly drawn watershed. */
export function habitatStation(q: HabitatQuery): HabitatStation {
  const { seed, pitch, relief, shore } = q;
  const x = q.x * pitch,
    z = q.z * pitch;
  // Corrugations need several samples per crest. The frequency floor prevents
  // an unrecognisable one-cell spike when the author picks a sparse survey.
  const width = Math.max(pitch * 6, q.extent * 0.32);
  const dx = width * 0.27 * signedNoise(seed, 101, x, z, width * 0.73);
  const dz = width * 0.27 * signedNoise(seed, 102, x, z, width * 0.73);
  const u = x + dx,
    v = z + dz;
  const province = 0.5 + 0.5 * signedNoise(seed, 103, x, z, width * 1.85);
  const fold = 1 - Math.abs(signedNoise(seed, 104, u, v, width));
  const spur = 1 - Math.abs(signedNoise(seed, 105, v, -u, width * 0.48));
  const crags = signedNoise(seed, 106, u, v, Math.max(pitch * 2.5, width * 0.28));
  // Squared and cubed signed-distance ridges keep broad foothills between
  // crests. Secondary spurs are masked by their parent mountain mass.
  const ridge = fold * fold * (0.5 + 0.5 * fold);
  const uplift = Math.max(
    0,
    0.04 +
      0.3 * province +
      (0.33 + 0.34 * province) * ridge +
      (0.06 + 0.17 * ridge) * spur * spur +
      0.052 * crags,
  );
  // A hard clamp would truncate many ridges into identical plateaux.
  // Roll the final quarter of the range into the remaining headroom with
  // a continuous unit derivative at the knee. Paint can still reach 100%.
  const high = uplift <= 0.75 ? uplift : 1 - 0.25 / (1 + 4 * (uplift - 0.75));
  // A short wet-to-dry shoulder, not a pedestrian path everywhere on
  // dry land. Wider floodplains form in steep runs and fine surveys.
  const wetReach = Math.max(3.4 * pitch, 0.52 * relief);
  const bank = ramp(0, wetReach, Math.max(0, shore - 0.65) * pitch);
  const y = relief * high * bank;
  const weather = climate(seed, x, z, y, Math.min(y + shore * pitch * 0.25, 16), 0, 0);
  const patch = 0.5 + 0.5 * signedNoise(seed, 107, x, z, Math.max(pitch * 3.3, width * 0.46));
  const shade = unit(0.12 + 0.55 * weather.treeDensity + 0.72 * patch - 0.38 * high);
  // Keep zero vegetation an exact zero. Wet-bank and tundra controls change
  // the weight smoothly; a forest requirement is resolved by the owner later.
  const vegetation = unit((shade * 0.86 + 0.14) * q.vegetation * 1.65);
  const rock = unit((high - 0.43) * 1.32 + crags * 0.25) * ramp(0, 9, relief);
  return { y, vegetation, rock };
}

/** @param q - An absolute survey address, before authored pins or earthwork.
 * @returns A new, versioned free-land profile. Share the warped catchment
 * and its nine keyed bands with the basin profile rather than layering a
 * second unrelated mountain texture over it. The response is strictly
 * increasing: a saddle stays a saddle and crests do not turn into plateaux.
 * Only broad uplift requests open up the full range between valley and ridge. */
export function highlandStation(q: HabitatQuery): HabitatStation {
  const basin = habitatStation(q);
  const strength = ramp(4, 18, q.relief);
  if (!strength) return basin;
  const t = basin.y / q.relief;
  const uplift = t + strength * 0.72 * (ramp(0.15, 0.87, t) - t);
  // Bare shoulders emerge in wide contiguous bands. This multiplier must
  // never put a tree into an authored zero-density field, even at the coast.
  const exposure = strength * ramp(0.61, 0.94, uplift);
  return {
    y: q.relief * uplift,
    vegetation: basin.vegetation * (1 - 0.88 * exposure),
    rock: basin.rock + (1 - basin.rock) * 0.91 * exposure,
  };
}
