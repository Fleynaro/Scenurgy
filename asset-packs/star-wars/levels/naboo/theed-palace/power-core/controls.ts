import { checkedGalleryValues } from "@scenurgy/asset-sdk";
import type { GalleryField, GalleryPreset } from "@scenurgy/asset-sdk";
import { profiles } from "@scenurgy/levels-pack";
import type { Profile } from "@scenurgy/levels-pack";

/**
 * The card and the typed API admit the same independent channels. Numeric rows
 * are [min, max, grid step, default, label, inspector group]. Metres refer to
 * finished faces; a column is a light effect, not a solid cylinder. Limiting
 * radii to 26 keeps the enclosing reservation within Levels' 52 m room budget.
 */
const dimensions = {
  radius: [21, 26, 0.25, 25, "Hall radius (m)", "Shell"],
  height: [10, 20, 0.5, 16, "Ceiling above bridge (m)", "Shell"],
  depth: [18, 44, 0.5, 27, "Well below bridge (m)", "Shell"],
  subdivisions: [1, 4, 1, 2, "Panels per facet", "Shell"],
  stacks: [0, 4, 2, 4, "Silver service stacks", "Shell"],
  rackPitch: [1.5, 4, 0.1, 2.4, "Service bands (m)", "Shell"],
  litFraction: [0, 1, 0.01, 0.72, "Light occupancy", "Shell"],
  seed: [0, 65535, 1, 40, "Light & streak variation", "Shell"],
  shaftCount: [4, 12, 2, 8, "Luminous axes", "Light shafts"],
  orbit: [0.5, 0.63, 0.01, 0.58, "Orbit / shell radius", "Light shafts"],
  beamRadius: [0.3, 1.25, 0.05, 0.75, "Beam radius (m)", "Light shafts"],
  opacity: [0.05, 0.95, 0.01, 0.64, "Beam opacity", "Light shafts"],
  glow: [0.25, 3, 0.05, 0.85, "Radiance multiplier", "Light shafts"],
  filaments: [0, 32, 1, 20, "Streaks per column", "Light shafts"],
  lowerTiers: [0, 4, 1, 2, "Lower ring galleries", "Walkways"],
  upperTiers: [0, 2, 1, 1, "Upper ring galleries", "Walkways"],
  spacing: [3.5, 6, 0.1, 4.8, "Floor spacing (m)", "Walkways"],
  ringRadius: [1.6, 3.2, 0.05, 2.2, "Ring centreline (m)", "Walkways"],
  ringWidth: [1, 2.2, 0.05, 1.55, "Ring band (m)", "Walkways"],
  linkWidth: [0.8, 2.2, 0.05, 1.45, "Orbit links (m)", "Walkways"],
  bridgeWidth: [1.4, 3.6, 0.05, 2.45, "Axial bridge (m)", "Walkways"],
  deskOffset: [0, 1.05, 0.01, 1.01, "Desk setback (m)", "Walkways"],
  deskAngle: [-25, 25, 1, 12, "Desk toe-in (°)", "Walkways"],
  portalWidth: [2.6, 5.4, 0.1, 4.2, "Portal width (m)", "Levels interface"],
  portalHeight: [2.8, 5, 0.1, 3.8, "Portal height (m)", "Levels interface"],
  corridorLength: [6, 22, 0.25, 9, "Approach (m)", "Levels interface"],
  bend: [-45, 45, 1, 0, "Approach bend (°)", "Levels interface"],
  outerWidth: [2.6, 6, 0.1, 3.8, "Approach outer width (m)", "Levels interface"],
  wallColor: [0, 0xffffff, 1, 0x384e6a, "Wall panels", "Palette"],
  stoneColor: [0, 0xffffff, 1, 0xd1a579, "Vestibule", "Palette"],
  deckColor: [0, 0xffffff, 1, 0x282b33, "Deck", "Palette"],
  gridColor: [0, 0xffffff, 1, 0xd2af6a, "Deck stencil", "Palette"],
  lightColor: [0, 0xffffff, 1, 0xefeded, "Deck lamps", "Palette"],
  beamColor: [0, 0xffffff, 1, 0xec78be, "Light shafts", "Palette"],
  lod: [0, 2, 1, 0, "LOD · near to far", "Inspection"],
} as const;
const options = {
  beams: [true, "Show luminous columns", "Light shafts"],
  consoles: [true, "Console balconies", "Walkways"],
  desks: [true, "Install desks on balconies", "Walkways"],
  approach: [true, "Build Levels approach", "Levels interface"],
  departure: [false, "Build Levels departure", "Levels interface"],
  cutaway: [true, "Open roof and viewing side", "Inspection"],
} as const;
export type HallControls = { readonly [K in keyof typeof dimensions]: number } & {
  readonly [K in keyof typeof options]: boolean;
} & { readonly endProfile: Profile };
export type HallDetail = 0 | 1 | 2;
/** The first preset shows a survey, while a direct builder call defaults to a
 * sealed shell. Neither inspection nor detail is a physical recipe parameter. */
export const hallFields: GalleryField[] = [
  ...Object.entries(dimensions).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    min,
    max,
    step,
    label,
    group,
    kind: "range",
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(options).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
  {
    key: "endProfile",
    label: "Approach outer section",
    group: "Levels interface",
    kind: "select",
    options: profiles.map((value) => ({ value, label: value })),
  },
];
const defaults = {
  ...Object.fromEntries(Object.entries(dimensions).map(([k, row]) => [k, row[3]])),
  ...Object.fromEntries(Object.entries(options).map(([k, row]) => [k, row[0]])),
  endProfile: "chamfer",
};
/** @param changes - Optional independent controls, including typed API overrides.
 * @returns Only validated complete values. Cross-field impossibilities are explicit
 * refusals: never clip a hard rail width or silently remove a requested floor. */
export function admitHall(changes: Partial<HallControls> = {}): HallControls {
  const c = checkedGalleryValues(
    { fields: hallFields },
    { ...defaults, cutaway: false, ...changes },
  ) as HallControls;
  // Even counts and a half-bay phase leave both door axes between shafts.
  const pitch = 2 * c.radius * c.orbit * Math.sin(Math.PI / c.shaftCount);
  if (2 * c.ringRadius + c.ringWidth + 0.25 > pitch)
    throw new RangeError("Adjacent rings need clear space for their link");
  if (c.beams && c.beamRadius * 1.17 + 0.05 > c.ringRadius - c.ringWidth / 2)
    throw new RangeError("Light envelope must fit the ring opening");
  if (c.upperTiers * c.spacing + 2.3 > c.height || c.lowerTiers * c.spacing + 1 > c.depth)
    throw new RangeError("Keep tier headroom and sump clearance");
  if (c.linkWidth >= 2 * c.ringRadius - c.ringWidth)
    throw new RangeError("Link too wide for the annular junction");
  return c;
}
/** @param name - Inspector label. @param description - Visible intent.
 * @param changes - Pure data. @returns A complete bounded editor snapshot. */
function preset(
  name: string,
  description: string,
  changes: Partial<HallControls> = {},
): GalleryPreset {
  return { name, description, values: admitHall({ cutaway: true, ...changes }) };
}
export const hallPresets = [
  preset(
    "Theed • Plasma gallery",
    "Cutaway · paired consoles, striped concentric decks and rose light.",
  ),
  preset("Through the gates", "Intact hall · two real Levels runs with opposite bearings.", {
    cutaway: false,
    departure: true,
    bend: 24,
    endProfile: "round",
  }),
  preset(
    "Ice column exchange",
    "Six cool columns above a broader bridge and four concentric decks.",
    {
      shaftCount: 6,
      upperTiers: 2,
      lowerTiers: 2,
      beamRadius: 1.05,
      beamColor: 0x64ebff,
      wallColor: 0x374253,
      stoneColor: 0xa6acb6,
      lightColor: 0x92eeff,
      gridColor: 0x6bdadb,
      bridgeWidth: 3.25,
      bend: -34,
      endProfile: "vault",
      stacks: 2,
      seed: 87,
    },
  ),
  preset("Silent lower galleries", "Deactivated shafts, open sockets, no console platforms.", {
    beams: false,
    approach: false,
    consoles: false,
    litFraction: 0.12,
    lowerTiers: 3,
    upperTiers: 0,
    spacing: 4.2,
    shaftCount: 10,
    ringWidth: 1.2,
    linkWidth: 1,
    ringRadius: 1.85,
    radius: 23,
    depth: 21,
    seed: 177,
  }),
];
