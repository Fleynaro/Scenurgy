import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import {
  shared,
  type Ranges,
  type Numeric,
  type HallDetail,
  type HallControls,
} from "../../../levels/jedi-temple/halls/controls";

/** [minimum, maximum, increment, default, label, group]. Metres in right-handed +Y up,
 * ratios dimensionless and pigments packed sRGB. Dimensions approximate the five
 * views, not a published survey. The 5% forecourt accommodates the longest stair
 * even at minimum depth (34m available versus 30.9m needed). */
export const templeExteriorDomains = {
  width: [620, 1200, 1, 840, "Plaza width (m)", "Terraces"],
  depth: [680, 1200, 1, 840, "Plaza depth (m)", "Terraces"],
  height: [220, 465, 1, 358, "Parapet height (m)", "Terraces"],
  taper: [0.45, 0.61, 0.01, 0.52, "Roof / plaza width", "Terraces"],
  dado: [0.1, 0.23, 0.01, 0.15, "Foundation / wall height", "Terraces"],
  tiers: [2, 6, 1, 4, "Roof terraces", "Terraces"],
  flutes: [1, 4, 1, 2, "Paired ribs per face", "Terraces"],
  bays: [5, 14, 1, 8, "Arcade bays per side", "Terraces"],
  setback: [0.42, 0.67, 0.01, 0.54, "Spire spacing / roof", "Towers"],
  tower: [210, 455, 1, 348, "Central spire height (m)", "Towers"],
  satellite: [0.56, 0.84, 0.01, 0.73, "Corner / central height", "Towers"],
  radius: [13, 27, 0.5, 23, "Central root radius (m)", "Towers"],
  slenderness: [0.5, 0.82, 0.01, 0.68, "Corner / central radius", "Towers"],
  flare: [1.14, 1.95, 0.01, 1.52, "Crown reach / root radius", "Towers"],
  prongs: [3, 7, 1, 4, "Finials per arcade", "Towers"],
  steps: [5, 10, 1, 8, "Steps per flight", "Gateway"],
  riser: [0.13, 0.18, 0.005, 0.165, "Riser (m)", "Gateway"],
  tread: [0.32, 0.48, 0.01, 0.39, "Going (m)", "Gateway"],
  flightWidth: [5, 8, 0.1, 6.4, "Central flight width (m)", "Gateway"],
  runner: [0.8, 2.4, 0.1, 1.8, "Runner width (m)", "Gateway"],
  guardian: [4, 9, 0.25, 7, "Sculpture height (m)", "Gateway"],
  sleeve: [8, 18, 0.25, 12, "Vestibule depth (m)", "Gateway"],
  portalWidth: shared.portalWidth,
  portalHeight: shared.portalHeight,
  wall: [0, 0xffffff, 1, 0xbbb8b4, "Quarried stone", "Finishes"],
  trim: [0, 0xffffff, 1, 0xeae8e5, "Limestone coping", "Finishes"],
  stone: [0, 0xffffff, 1, 0xd9d6d0, "Tower marble", "Finishes"],
  floor: [0, 0xffffff, 1, 0xe2e1de, "Paving", "Finishes"],
  inlay: [0, 0xffffff, 1, 0x636a72, "Slate recess", "Finishes"],
  // `gold` remains the saved key for fine metal leaf. An independent stock
  // gives the large crowns and sculptures a less reflective satin finish.
  metal: [0, 0xffffff, 1, 0xb2b3b5, "Crown and sculpture alloy", "Finishes"],
  gold: [0, 0xffffff, 1, 0xe1e0dd, "Metal leaf", "Finishes"],
  fabric: [0, 0xffffff, 1, 0x60656b, "Processional textile", "Finishes"],
  softLight: [0, 0xffffff, 1, 0xfffaf1, "Lantern colour", "Lighting"],
  power: [0, 1, 0.01, 0.63, "Fixture power", "Lighting"],
  polish: shared.polish,
  grain: [0, 1, 0.01, 0.11, "Mineral grain", "Finishes"],
  seed: shared.seed,
  lod: shared.lod,
} as const satisfies Ranges;
type Recipe = Numeric<typeof templeExteriorDomains>;
type Origin = { readonly x: number; readonly y: number; readonly z: number };
export type TempleExteriorInput = Partial<Omit<Recipe, "lod"> & Origin> & {
  readonly lod?: HallDetail;
};
export type Design = Recipe & Origin & { readonly lod: HallDetail };
const rows = Object.entries(templeExteriorDomains);
export const templeExteriorFields: GalleryField[] = rows.map(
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
export const templeExteriorDefaults = Object.fromEntries(
  rows.map(([key, r]) => [key, r[3]]),
) as Recipe;
/** @param input - Reject unknown controls, malformed dimensions and unsupported fractions.
 * @returns Admitted recipe. Origins bounded so 4m paving UVs remain inside ±4096 tiles. */
export function resolveExterior({ x = 0, y = 0, z = 0, ...edits }: TempleExteriorInput): Design {
  if (![x, y, z].every((v) => Number.isFinite(v) && Math.abs(v) <= 12000))
    throw RangeError("Invalid Temple origin");
  const p = checkedGalleryValues(
    { fields: templeExteriorFields },
    { ...templeExteriorDefaults, ...edits },
  ) as Recipe & { readonly lod: HallDetail };
  return { ...p, x, y, z };
}
/** @param p - Admitted design. @returns The existing Temple stock with opaque
 * walls, no inspection cutaway, no scenic internals and separate diffusers. */
export function hallStock(p: Design): HallControls {
  return {
    ...p,
    glass: 0x223c55,
    opacity: 0.47,
    coolLight: 0x73dcfa,
    emission: 3 * p.power,
    cutaway: false,
    nightSky: false,
    rearExit: false,
  };
}
export const pavement = 0.16;
/** Only the plaza origin depends on site depth; no scale matrix touches the gate. */
export const threshold = (p: Design) => ({
  floor: pavement + 3 * p.steps * p.riser,
  front: -0.45 * p.depth,
});
/** Each terrace is a masonry ledge and coping course totalling 5.5 metres. */
export const platformHeight = (p: Design) => p.height + p.tiers * 5.5;
