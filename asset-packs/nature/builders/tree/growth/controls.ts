import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryField } from "@scenurgy/asset-sdk";

/** Saved pins identify a numeric growth grammar, never the name of a preset. */
export const growthVersion = "nature:branching/v1";

/** @param group - Editor accordion; has no biological effect.
 * @returns Builders for finite domains. Unless labelled otherwise a control
 * is dimensionless and continuous on the hundredth lattice. The same lower
 * endpoint and pitch drive UI validation and hybrid quantisation. */
function sliders(group: string) {
  return (label: string, initial: number, min = 0, max = 1, step = 0.01, unit = "") =>
    ({ kind: "range", label, initial, min, max, step, unit, group }) as const;
}
const form = sliders("01 · Crown envelope"),
  trunk = sliders("02 · Stem and bark"),
  roots = sliders("03 · Root flare"),
  limb = sliders("04 · Scaffold"),
  leaf = sliders("05 · Leaf architecture"),
  weather = sliders("06 · Age and condition"),
  palette = sliders("07 · Pigments");

/** @param label - Visible pigment role. @param initial - Packed sRGB8.
 * @returns An ordinary integer field with the editor's native swatch. */
const colour = (label: string, initial: number) =>
  ({ ...palette(label, initial, 0, 0xffffff, 1), display: "color" }) as const;

/** All ratios refer to an authored target envelope, not an axis-aligned
 * physical reservation. Overhang and wind drift are intentional. The
 * defaults describe an open-grown deciduous silhouette, not a species. */
const controls = {
  seed: form("Growth seed", 929, 1, 999999, 1),
  height: form("Leader height", 12, 1, 55, 0.1, "m"),
  radius: form("Crown radius", 5.1, 0.3, 18, 0.1, "m"),
  crownBase: form("First branch / height", 0.24, 0.03, 0.95),
  peak: form("Widest tier within crown", 0.53, 0.02, 0.98),
  lower: form("Lower crown taper", 0.28, 0, 2),
  upper: form("Upper crown taper", 0.48, 0, 2),
  depth: form("Back-to-front / width", 0.92, 0.2, 1.5),
  leader: form("Central leader retention", 0.63, 0.05, 1),
  irregularity: form("Crown irregularity", 0.35),
  windsweep: form("Leeward crown drift", 0, -1, 1),
  trunkRadius: trunk("Stem radius above buttress", 0.45, 0.04, 3, 0.01, "m"),
  taper: trunk("Stem taper exponent", 0.78, 0.12, 2),
  lean: trunk("Stem lean to +X", 0.01, -0.4, 0.4),
  bend: trunk("Stem curvature", 0.25),
  fluting: trunk("Longitudinal fluting", 0.43),
  barkGrain: trunk("Fissure contrast", 0.71),
  barkBands: trunk("Horizontal lenticels", 0.07),
  rootCount: roots("Radial roots", 7, 0, 12, 1),
  rootExposure: roots("Above-soil root relief", 0.49),
  rootReach: roots("Reach / stem radius", 2.7, 1.4, 6, 0.1),
  flare: roots("Basal buttress", 0.52),
  tiers: limb("Branch tiers", 9, 1, 14, 1),
  whorl: limb("Shoots per tier", 2, 1, 5, 1),
  branchDensity: limb("Occupied buds", 0.9),
  turn: limb("Successive whorl rotation", 137, 0, 180, 1, "°"),
  lift: limb("Shoot ascent", 0.55, 0, 1),
  arch: limb("Early rise / arch", 0.32, -0.5, 1),
  droop: limb("Tip droop", 0.12),
  limbRadius: limb("Bough / stem girth", 0.47, 0.06, 0.9),
  crooked: limb("Branch sinuosity", 0.43),
  forks: limb("Forks per bough", 5, 0, 7, 1),
  forkSpread: limb("Fork fan width", 0.63),
  twigs: limb("Fine twig density", 0.54),
  leafDensity: leaf("Foliage (zero = bare)", 0.93),
  cluster: leaf("Spray reach", 0.68, 0.12, 1.5),
  leafSize: leaf("Individual blade scale", 0.93, 0.3, 2),
  leafWidth: leaf("Blade breadth", 0.79, 0.04, 1),
  leafPoint: leaf("Pointed tip", 0.21),
  lobes: leaf("Edge lobing", 0.42),
  needle: leaf("Needle sprays", 0),
  pinnate: leaf("Feather fronds", 0),
  pendant: leaf("Hanging sprays", 0.06),
  blossom: leaf("Flowering fraction", 0),
  age: weather("Age and weathering", 0.24),
  infection: weather("Crown dieback / mottling", 0),
  breakage: weather("Snapped limb fraction", 0),
  hollow: weather("Cavity opening", 0),
  hollowHeight: weather("Cavity height on clear stem", 0.52, 0.2, 0.8),
  autumn: weather("Autumn pigment", 0),
  bark: colour("Bark", 0x79624c),
  foliage: colour("Mature leaves", 0x497529),
  flush: colour("Young tips", 0x9bad42),
  flowers: colour("Blossom", 0xffd2de),
  fall: colour("Late leaves", 0xd88327),
  variegation: palette("Leaf colour variation", 0.55),
} as const;

/** Validated field vector. LOD and camera are deliberately *not* here. */
export type Growth = { readonly [K in keyof typeof controls]: number };
/** Object.keys only sees the immutable, local, non-augmented domain above. */
const keys = Object.keys(controls) as (keyof Growth)[];
export const growthFields: readonly GalleryField[] = Object.freeze(
  keys.map((key) => {
    const { initial, ...domain } = controls[key];
    return Object.freeze({ key, ...domain, help: "Default: " + String(initial) });
  }),
);
const defaults = Object.fromEntries(keys.map((key) => [key, controls[key].initial]));

/** @param values - Sparse director pins, or a complete detached recipe.
 * @returns An owned immutable shape. Extra keys, invalid numbers, fractional
 * integer fields and out-of-domain pins fail rather than silently clamp. */
export function growth(values: Partial<Growth> = {}): Growth {
  const checked = checkedGalleryValues({ fields: growthFields }, { ...defaults, ...values });
  // The local schema consists exclusively of required numeric ranges.
  return Object.freeze(checked) as Growth;
}

/** @param left - First growth habit. @param right - Second growth habit.
 * @param weight - Right-hand contribution in [0,1].
 * @param pins - Exact overrides applied last, including the seed if desired.
 * @returns A new ordinary numeric recipe. Packed colours mix per channel,
 * not as integers (otherwise a blue carry could turn a crimson flower green).
 * Seeds choose a parent; interpolating hash seeds has no physical meaning. */
export function graft(
  left: Growth,
  right: Growth,
  weight: number,
  pins: Partial<Growth> = {},
): Growth {
  if (!(Number.isFinite(weight) && weight >= 0 && weight <= 1)) throw Error("Invalid graft weight");
  const a = growth(left),
    b = growth(right);
  const mix = (x: number, y: number) => x + (y - x) * weight;
  const entries = keys.map((key): [keyof Growth, number] => {
    const d = controls[key],
      x = a[key],
      y = b[key];
    if (key === "seed") return [key, weight < 0.5 ? x : y];
    if ("display" in d) {
      const rgb = [16, 8, 0].reduce(
        (acc, shift) => acc | (Math.round(mix((x >> shift) & 255, (y >> shift) & 255)) << shift),
        0,
      );
      return [key, rgb];
    }
    // Snap *only* interpolated dimensions to the declared editor lattice.
    const value = d.min + d.step * Math.round((mix(x, y) - d.min) / d.step);
    return [key, Number(value.toFixed(2))];
  });
  return growth({ ...Object.fromEntries(entries), ...pins });
}
