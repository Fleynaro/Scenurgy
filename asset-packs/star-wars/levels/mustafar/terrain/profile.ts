import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";
import type { Socket } from "@scenurgy/levels-pack";

/** Cross sections run from the extraction works (−X) to the far rim (+X).
 * +Z is downstream; Y=0 is the attached facility deck, not the river surface.
 * Each tuple is [minimum, maximum, editing increment, default, label, section].
 * The dimensions are model metres fitted to the walking kit, not canon surveys. */
const ranges = {
  lavaDrop: [6, 24, 0.25, 11, "Deck to lava (m)", "Channel"],
  width: [34, 44, 0.25, 39, "Wetted width (m)", "Channel"],
  meander: [0, 1, 0.01, 0.86, "Bank sinuosity", "Channel"],
  falls: [12, 38, 0.5, 29, "Cascade height (m)", "Channel"],
  turbulence: [0, 1, 0.01, 0.72, "Flow displacement", "Channel"],
  relief: [0.6, 1.6, 0.01, 1, "Ridge height multiplier", "Basalt"],
  erosion: [0, 1, 0.01, 0.68, "Outcrop fracture", "Basalt"],
  veinPitch: [1, 12, 0.25, 5, "Mineral vein repeat (m)", "Basalt"],
  rockSeed: [1, 65535, 1, 410, "Rock & current seed", "Basalt"],
  basaltColor: [0, 0xffffff, 1, 0x796459, "Basalt tint", "Basalt"],
  flowHeat: [0, 1, 0.01, 0.82, "Incandescence", "Surface"],
  crust: [0.04, 0.72, 0.01, 0.35, "Cooling crust", "Surface"],
  pitch: [12, 72, 0.25, 36, "Flow repeat (m)", "Surface"],
  visibility: [50, 450, 5, 220, "Haze range (m)", "View"],
  lod: [0, 2, 1, 1, "Resident detail", "View"],
} as const;
/** All controls are numeric and finite, including the packed sRGB tint.
 * Range tuples above are the source for defaults, editor and admission. */
export type TerrainParams = { readonly [K in keyof typeof ranges]: number };
/** 0 near, 1 middle, 2 far. Never used to choose surface quality. */
export type Lod = 0 | 1 | 2;
/** Build the editor directly from the same intervals used by resolveTerrain. */
export const fields = Object.entries(ranges).map<GalleryField>(
  ([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  }),
);
/** Independent baseline; presets are deltas, not opaque scene switches. */
export const defaults = Object.fromEntries(
  Object.entries(ranges).map(([name, row]) => [name, row[3]]),
) as TerrainParams;
/** Check explicit zeroes and reject unsupported keys just as the gallery does.
 * @param edits - Partial public profile (including an optional mesh level).
 * @returns Fully admitted numeric controls, never clamped or inferred from presets. */
export function resolveTerrain(edits: Partial<TerrainParams> = {}): TerrainParams {
  return checkedGalleryValues({ fields }, { ...defaults, ...edits }) as TerrainParams;
}

/** Genuine dry route, shared across all grades. The bridge approaches from −Z.
 * Its bed ends before the flat [1…9] × [48…60] shelf, not above the lava. */
export const bankSocket: Socket = {
  via: "bank",
  at: [6, -2, 48],
  yaw: -Math.PI / 2,
  width: 3.2,
  height: 3,
  profile: "square",
};

/** Independently address a metre-space sample. Counter-based noise keeps the
 * rock pattern stable when cards are built out of order or at another LOD.
 * @param seed - Admitted recipe seed + a bounded stream offset.
 * @param x - Integer column (or private index for a profile band).
 * @param z - Integer row; negative upstream addresses are valid.
 * @returns Signed, dimensionless value in [−1,1]. */
export function noise(seed: number, x: number, z: number) {
  // Integer avalanche: odd multipliers permute the 32-bit input; folded
  // high bits decorrelate adjacent cells. Divide by (2³²−1)/2 so that
  // both endpoints map exactly to −1 and +1.
  let h = seed ^ Math.imul(x, 0x1f123bb5) ^ Math.imul(z, 0x5491333);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return ((h ^ (h >>> 16)) >>> 0) / 2147483647.5 - 1;
}

/** Three solid finishes and two current charts; the latter share pixels.
 * Independently editable tint and heat must not move the seam rings. */
export type Finish = "basalt" | "ash" | "slag" | "flow" | "spill";
/** Construction roles. Repeated occurrences additionally carry an address. */
export type Landform =
  | "ridge"
  | "escarpment"
  | "terrace"
  | "landing"
  | "shore"
  | "stream"
  | "island"
  | "cascade"
  | "feeder";
/** One terrain knot and the interval extending from it to the next knot. */
export type Section = {
  /** Position at the start of this cross-section span, in map metres. */ readonly p: Vec3;
  /** Physical and visual role until the next station along +X. */ readonly role: Landform;
  /** Shared optical stock for the span. */ readonly finish: Finish;
  /** Optional macro feature ID, local to one shore or channel. */ readonly feature: string;
};
/** @param f - Optical stock. @returns Whether it belongs to the wet survey. */
export function molten(f: Finish) {
  return f === "flow" || f === "spill";
}

/** The course bends away from the facility, curls around its dry shoulder
 * and forks over the lip into the downstream void. Restrict amplitude rather
 * than clipping against the landing: at width 44 the west shore is >9.9 m.
 * @param z - Downstream station in facility metres.
 * @param p - Admitted low-level profile.
 * @returns Nominal X before widening the collector cove. */

export function centre(z: number, p: TerrainParams) {
  return 36 + p.meander * (2.1 * Math.sin(z / 19) + 0.8 * Math.sin(z / 8.5));
}

/** @param z - Downstream station.
 * @param p - Edited geological profile, validated by resolveTerrain.
 * @returns Conforming geological cross-section. Every span has positive X
 * length by construction. Neighbouring spans use the same knot for optical
 * and physical boundaries; the step at the end of a spill is not a decal. */
export function course(z: number, p: TerrainParams): Section[] {
  const cells: Section[] = [];
  const add = (x: number, y: number, role: Landform, finish: Finish, feature: string) => {
    cells.push({ p: [x, y, z], role, finish, feature });
  };
  // Coarse strata survive all three representations. Finer terms refine
  // the exposed rock at 2 m and 1 m rather than moving a peak at every edit.
  const unit = (k: number) => {
    const band = (period: number) => {
      const i = Math.floor(z / period),
        u = z / period - i,
        t = u * u * (3 - 2 * u);
      return noise(p.rockSeed, k, i) * (1 - t) + noise(p.rockSeed, k, i + 1) * t;
    };
    return 0.55 * band(11) + 0.26 * band(4) + 0.13 * band(2) + 0.06 * band(1);
  };
  // Broad, medium and fine bands above sum to one. Cliff widths are
  // bounded for the worst possible |unit|=1, not just for a preview seed.
  // The 96 m lip is beyond both the collection arm and walkable landing.
  // Four metres of horizontal travel avoid a folded vertical height field.
  const drop = p.falls * Math.min(1, Math.max(0, (z - 96) / 4));
  const level = -p.lavaDrop - drop;
  const mid = centre(z, p);
  // The extraction banks are asymmetric. The western arc has two
  // natural coves, while the eastern site requires a 60 m wet reach
  // under the approach. Both can change independently of crest erosion.
  const sat = (x: number) => Math.min(1, Math.max(0, x));
  const smooth = (t: number) => {
    const q = sat(t);
    return q * q * (3 - 2 * q);
  };
  const bell = (c: number, r: number) => Math.exp(-(((z - c) / r) ** 2));
  const rough = (k: number) => p.erosion * unit(k);
  const west = Math.max(
    10.4,
    mid - p.width / 2 + 1.05 * rough(31) - p.meander * (3.55 * bell(-63, 14) + 2.9 * bell(31, 8)),
  );
  // From −60 to +56 the eastern shelf covers the larger extraction plant,
  // where the waterline must stay east of the maximum collector reach.
  // A short soft shoulder returns the river to its natural width outside.
  const bench = smooth((80 - Math.abs(z + 2)) / 22);
  const natural = mid + p.width / 2;
  const east =
    natural +
    (60.7 + 0.67 * rough(32) + p.meander * (1.5 * bell(-32, 10) + 1.2 * bell(22, 7)) - natural) *
      bench;
  // A ridge is a superposition of unequal overlapping volcanic shoulders.
  // The first harmonic shapes a broad saddle. A second, independently
  // seeded field incises ravines. No station shares the same peak profile:
  // old constant multiples of one height produced stacked parallel stripes.
  const peak = (side: number, station: number) => {
    const t = z + (station - 1) * 4.9 + 4 * rough(115 + station);
    const high = Math.exp(-(((t + side * 32) / 22) ** 2));
    const shoulder = Math.exp(-(((t - side * 65) / 30) ** 2));
    return (
      p.relief *
      (15 +
        22 * high +
        16 * shoulder +
        4.9 * Math.sin(t / 14 + side) +
        3.8 * Math.sin(t / 5.7 - side * 0.7) +
        6.4 * rough(101 + station + side))
    );
  };
  const h = peak(-1, 1);
  // Vary the shoulder and toe laterally. Absolute offsets are signed
  // metres; the gaps between stations exceed both neighbours' offsets.
  add(-90, peak(-1, 0) * 0.79, "ridge", "basalt", "west");
  add(-80 + 3.3 * rough(1), peak(-1, 3) * 0.9, "ridge", "ash", "west");
  add(-71 + 3.4 * rough(2), h, "ridge", "basalt", "west");
  add(-61 + 4.2 * rough(3), peak(-1, 5) * 0.78, "escarpment", "basalt", "west");
  add(-52 + 4.3 * rough(5), peak(-1, 2) * 0.56 + 5 * rough(33), "escarpment", "ash", "west");
  add(-44 + 3.2 * rough(6), peak(-1, 6) * 0.41 + 4.7 * rough(34), "escarpment", "basalt", "west");
  add(-37 + 3 * rough(7), peak(-1, 4) * 0.26 + 3.2 * rough(35), "escarpment", "ash", "west");
  add(-31.8 + 2.1 * rough(8), h * 0.09 + 3.5 * rough(36), "terrace", "basalt", "works");
  // The entire dry collar is lower than both the pad and the new elevated
  // branch, exactly from X=−26, Z=−100 to +40. The last four metres before
  // the landing stay low so the first rise is beyond every facility wall.
  const raised = smooth((Math.abs(z + 28) - 72) / 20);
  const terrace = (k: number) =>
    -4.25 + rough(k) * 1.35 + raised * (h * 0.33 + 2.3 * rough(k + 20)) - 0.87 * drop;
  add(-26, terrace(9), "terrace", "slag", "works");
  add(-15 + 4 * rough(81), terrace(10), "terrace", "basalt", "works");
  add(-5 + 3 * rough(82), terrace(11), "terrace", "ash", "works");
  const dry = z >= 48 && z <= 60;
  // Keep the flat landing in the continuous survey; avoid any duplicate
  // coplanar mesh or an unsupported extension across the wet boundary.
  add(1, dry ? -2 : terrace(12), "landing", "basalt", "bank");
  add(9, dry ? -2 : terrace(13), "shore", "slag", "west");
  const tide = (x: number, k: number) =>
    level * (1 - x) + (-4.75 + rough(k) * 0.65 - drop * 0.85) * x;
  add(
    9 + (west - 9) * (0.36 + 0.13 * rough(17)),
    tide(0.78, 14) + 1.2 * rough(37),
    "shore",
    "basalt",
    "west",
  );
  add(
    9 + (west - 9) * (0.74 + 0.16 * rough(16)),
    tide(0.29, 15) + 1.6 * rough(38),
    "shore",
    "slag",
    "west",
  );

  // The illustrated basalt tongue downstream divides the river into two
  // channels that tip over the lip. The tongue grows from the same knots as
  // the liquid; there is no plane of hot material under dry walk surfaces.
  // Keep a positive width even upstream, where the same rings are wet.
  // This avoids collapsing the middle three cells into overlapping faces.
  // Beyond Z=64 m the divide widens for about 20 m before reaching 16 m.
  const halfFork =
    Math.max(1.2, Math.min(8, 1.2 + (z - 64) * 0.35)) +
    rough(18) * (0.65 + 1.55 * Math.min(1, Math.max(0, (z - 64) / 12)));
  const islandRise = Math.min(1, Math.max(0, (z - 64) / 12));
  const tongue = mid + 0.07 * p.width + 1.15 * Math.sin(z / 5);
  const ripple = (i: number) =>
    level + p.turbulence * (0.17 * unit(40 + i) + 0.09 * Math.cos(z * 0.45 + i));
  const stream = (x: number, y: number, feature: string) => {
    add(x, y, "stream", "flow", feature);
  };
  stream(west, level, "west");
  stream((west + tongue - halfFork) / 2, ripple(1), "west");
  const ledge = islandRise * p.relief * (6.5 + 1.9 * rough(19)) + drop * 0.74;
  add(tongue - halfFork, level, "island", "slag", "tongue");
  add(
    tongue - 0.7 * halfFork,
    level + ledge * (0.79 + 0.21 * rough(39)),
    "island",
    "basalt",
    "tongue",
  );
  add(tongue + 0.53 * halfFork, level + ledge * (1 + 0.28 * rough(49)), "island", "slag", "tongue");
  stream(tongue + halfFork, level, "east");
  stream((tongue + halfFork + east) / 2, ripple(2), "east");
  // The final span of the channel shares vertices with the far bank.
  // At X=74.5 the lower bench meets the incised outer rim. Min/max
  // grade arithmetic matters here: at Z=−60…56 the bench is exactly one,
  // so even an oblique coarse triangle cannot enter the plant's volume.
  // Beyond it, a tapered transition restores the unaffected taller cliff.
  const e = peak(1, 1);
  const escarpment = (naturalY: number, k: number) => {
    const bed = -4.4 + 1.25 * rough(k);
    return naturalY + (bed - naturalY) * bench;
  };
  const cliff = 74.5 + rough(86) * 0.35;
  const cutX = (q: number) => east + (cliff - east) * q;
  const lip = (q: number, k: number) => level + q * (escarpment(-1.4 + rough(k), k) - level);
  add(east, level, "shore", "slag", "east");
  add(cutX(0.12 + 0.05 * rough(20)), lip(0.34, 22), "shore", "basalt", "east");
  add(cutX(0.34 + 0.05 * rough(21)), lip(0.9, 23), "escarpment", "basalt", "east");
  add(
    cutX(0.63 + 0.11 * rough(24)),
    escarpment(e * 0.17 + 3.3 * rough(25) - drop * 0.45, 71),
    "escarpment",
    "ash",
    "east",
  );
  add(
    cliff,
    escarpment(e * 0.25 + 4.3 * rough(50) - drop * 0.25, 72),
    "escarpment",
    "basalt",
    "east",
  );
  const overhang = (elevation: number, k: number) => p.relief * (elevation + 2.9 * rough(k));
  add(
    76.7 + 1.13 * rough(26),
    overhang(3.6, 61) + 0.13 * e - drop * 0.36,
    "escarpment",
    "ash",
    "east",
  );
  add(
    79.5 + 1.15 * rough(27),
    peak(1, 4) * 0.37 + overhang(1.2, 51) - drop * 0.29,
    "escarpment",
    "basalt",
    "east",
  );
  add(
    82 + 0.76 * rough(28),
    peak(1, 8) * 0.62 + overhang(1.3, 52) - drop * 0.11,
    "escarpment",
    "ash",
    "east",
  );
  add(84.4 + 1.13 * rough(29), peak(1, 2) * 0.8 + overhang(0.6, 54), "ridge", "basalt", "east");
  add(87 + 0.97 * rough(30), e, "ridge", "ash", "east");
  add(90, peak(1, 3) * 0.84, "ridge", "basalt", "east");

  // Fold the upper 20 m of the survey into a headwall. A short tilted
  // throat spills between its dry shoulders; a river ending at the map
  // boundary would leave a straight sky-coloured gap directly upstream.
  // The walkable rig never reaches upstream of −100 m, so no building
  // moves with this relief. Use the existing ring, not an overlapping cap.
  if (z < -100) {
    const rise = smooth((-100 - z) / 20);
    for (const [i, cell] of cells.entries()) {
      const [x, y] = cell.p;
      const saddle = Math.exp(-(((x - (west + 9)) / 7) ** 2));
      const crest =
        p.relief *
        (36 +
          8 * Math.sin(x * 0.19 + z * 0.09) +
          6 * Math.cos(x * 0.37 + z * 0.25) +
          9 * rough(i + 59) -
          22 * saddle);
      cells[i] = { ...cell, p: [x, y + rise * (Math.max(8, crest) - y), z] };
    }
  }
  return cells;
}
