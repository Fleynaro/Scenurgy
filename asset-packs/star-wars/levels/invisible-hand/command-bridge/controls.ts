import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import { profiles, type Profile } from "@scenurgy/levels-pack";

/** [minimum, maximum, UI increment, initial value, label, group]. Linear distances
 * are metres, fractions are dimensionless. Relative values are inferred from the
 * five supplied views, not shipyard specifications. A larger room can retain
 * human-scale openings and controls without non-uniformly stretching meshes. */
export const ranges = {
  width: [18, 38, 0.25, 24, "Beam at deck (m)", "Hull"],
  depth: [14, 30, 0.25, 18, "Deck length (m)", "Hull"],
  height: [4.6, 8, 0.05, 5.4, "Crown elevation (m)", "Hull"],
  nose: [0.52, 0.82, 0.01, 0.61, "Bow / beam", "Hull"],
  shoulder: [0.16, 0.33, 0.005, 0.215, "Shoulder Z / length", "Hull"],
  flaring: [0.04, 0.2, 0.005, 0.14, "Window belt flare", "Visor"],
  taper: [0.015, 0.15, 0.005, 0.065, "Brow contraction", "Visor"],
  belt: [0.34, 0.64, 0.005, 0.49, "Belt elevation fraction", "Visor"],
  sill: [0.12, 0.84, 0.01, 0.35, "Lower sill (m)", "Visor"],
  rail: [0.1, 0.36, 0.005, 0.29, "Belt section (m)", "Visor"],
  mullion: [0.13, 0.48, 0.005, 0.305, "Rake bars (m)", "Visor"],
  forward: [1, 6, 1, 3, "Front bays", "Visor"],
  corners: [1, 4, 1, 1, "Oblique bays per side", "Visor"],
  sides: [1, 6, 1, 3, "Beam bays per side", "Visor"],
  ticks: [0, 18, 1, 9, "Status marks per bar", "Visor"],
  doorWidth: [2.35, 5.45, 0.05, 3.5, "Finished width (m)", "Passage"],
  doorHeight: [2.4, 5.5, 0.05, 3.3, "Finished height (m)", "Passage"],
  jamb: [0.06, 0.38, 0.01, 0.27, "Reveal (m)", "Passage"],
  surround: [0.18, 0.84, 0.01, 0.49, "Collar width (m)", "Passage"],
  locks: [3, 14, 1, 8, "Lock segments per cheek", "Passage"],
  pylon: [0.13, 0.52, 0.01, 0.31, "Raking pylon thickness (m)", "Services"],
  pierDepth: [0.35, 1.4, 0.01, 1.07, "Aft pylon projection (m)", "Services"],
  conduits: [0, 6, 1, 3, "Service runs per side", "Services"],
  vents: [2, 16, 1, 6, "Slots per fitting", "Services"],
  // The public aft corridor datum is fixed. Rise lowers the forward watch
  // instead of raising the threshold; zero retains a single flush deck.
  rise: [0, 1.4, 0.01, 0.86, "Command deck rise (m)", "Deck"],
  landing: [3, 14, 0.05, 7.6, "Aft landing length (m)", "Deck"],
  rampRun: [1.4, 5, 0.05, 2.7, "Ramp horizontal run (m)", "Deck"],
  rampWidth: [1.1, 3.8, 0.05, 1.8, "Ramp width with nosings (m)", "Deck"],
  rampTreads: [4, 32, 1, 21, "Anti-slip bars", "Deck"],
  panels: [4, 16, 1, 10, "Fore–aft deck plate rows", "Deck"],
  across: [4, 18, 1, 12, "Deck plate columns", "Deck"],
  grillePairs: [0, 3, 1, 2, "Pairs of guide lanes", "Deck"],
  tracks: [2, 16, 1, 7, "Grilles per lane", "Deck"],
  slats: [4, 24, 1, 13, "Slots per grille", "Deck"],
  aisle: [0.065, 0.17, 0.005, 0.085, "Inner track offset / beam", "Deck"],
  ribWidth: [0.095, 0.4, 0.005, 0.235, "Ceiling beams (m)", "Overhead"],
  boss: [0.28, 1.25, 0.01, 0.92, "Radial crown radius (m)", "Overhead"],
  roofLines: [1, 6, 1, 3, "Interior ceiling seams", "Overhead"],
  lamps: [0, 10, 1, 4, "Spine lamps per half", "Overhead"],
  paint: [0, 0xffffff, 1, 0x858e90, "Enamel", "Finish"],
  iron: [0, 0xffffff, 1, 0x495562, "Window frames", "Finish"],
  lightMetal: [0, 0xffffff, 1, 0xa0acb2, "Bare edges", "Finish"],
  paving: [0, 0xffffff, 1, 0x858388, "Deck plating", "Finish"],
  cap: [0, 0xffffff, 1, 0x3f454a, "Ceiling", "Finish"],
  guide: [0, 0xffffff, 1, 0x8feb58, "Guide lenses", "Finish"],
  light: [0, 0xffffff, 1, 0xf2faff, "Pylon lenses", "Finish"],
  signal: [0, 0xffffff, 1, 0xffb856, "Status lenses", "Finish"],
  tint: [0, 0xffffff, 1, 0x4f6589, "Glazing tint", "Finish"],
  opacity: [0.02, 0.74, 0.005, 0.095, "Glass opacity", "Finish"],
  glow: [0, 3, 0.01, 1.24, "Lamp gain", "Finish"],
  bounce: [0, 0.6, 0.01, 0.24, "Metal reflectance", "Finish"],
  wear: [0, 1, 0.01, 0.39, "Panel grain", "Finish"],
  roughness: [0.18, 0.88, 0.01, 0.53, "Paint roughness", "Finish"],
  seed: [0, 65535, 1, 681, "Surface seed", "Finish"],
  lod: [0, 2, 1, 0, "Detail", "Inspect"],
} as const;
const flags = {
  sealed: [false, "Engage circular pressure seal", "Passage"],
  cutaway: [false, "Remove roof and visor in preview", "Inspect"],
  spaceView: [true, "Preview starfield", "Inspect"],
} as const;
/** The same coordinates are used by the empty room, its cartridges and the
 * assembled gallery. These are physical parts, not alternative decor styles. */
export type BridgeShellPart = "shell" | "visor" | "bulkhead";
export type BridgeLod = 0 | 1 | 2;
export type BridgeShellControls = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
} & { readonly profile: Profile };
export type BridgeEdits = Partial<BridgeShellControls>;
export const bridgeShellDefaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
  profile: "chamfer",
} as BridgeShellControls;
/** Packed RGB controls share the standard Models colour picker. */
export const bridgeShellFields: GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    kind: "toggle",
    label,
    group,
  })),
  {
    key: "profile",
    kind: "select",
    label: "Crew opening",
    group: "Passage",
    options: profiles.map((value) => ({ value, label: value })),
  },
];
/** @param edits - Sparse low-level choices. All dimensional checks precede
 * allocation. A high doorway cannot cut a roof beam, even when its shutter
 * is closed. A wide jamb must leave space for both equipment alcoves. */
export function admitBridge(edits: BridgeEdits) {
  const c = checkedGalleryValues(
    { fields: bridgeShellFields },
    { ...bridgeShellDefaults, ...edits },
  ) as BridgeShellControls;
  if (
    c.height - 0.36 < c.doorHeight + c.surround + 0.17 ||
    c.width / 2 - c.doorWidth / 2 - c.surround < 4.5
  )
    throw RangeError("Bridge passage needs more headroom or shoulder width");
  if (
    c.mullion * 2.15 >
    Math.min(
      (c.width * c.nose) / c.forward,
      (c.depth * (c.shoulder + 0.5)) / c.sides,
      Math.hypot((c.width * (1 - c.nose)) / 2, c.depth * (0.5 - c.shoulder)) / c.corners,
    )
  )
    throw RangeError("Bridge glazing division pinches a window");
  // The head of the ramp belongs in the parallel-sided hull, not in a
  // clipped bow cheek. Leave a metre of level arrival past the toe and
  // reject pitches steeper than 1:2 rather than silently changing the run.
  if (
    c.rise &&
    (c.landing + c.rampRun > c.depth - 1 ||
      c.landing > c.depth * (0.5 + c.shoulder) - 0.2 ||
      c.rise * 2 > c.rampRun)
  )
    throw RangeError("Bridge ramp requires a longer hull or a gentler grade");
  return c;
}
