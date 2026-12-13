import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";

/** Shared finish recipe. Tuple order is minimum, maximum, step, stock,
 * editor label, editor group. Colours are packed, unlit sRGB8. The glass
 * channels are removed, not hidden, when the lift imports these controls. */
export const metals = {
  shellTint: [0, 0xffffff, 1, 0x727883, "Panel alloy", "Palette"],
  ribTint: [0, 0xffffff, 1, 0x3b404a, "Structural frame", "Palette"],
  deckTint: [0, 0xffffff, 1, 0x676b74, "Deck plate", "Palette"],
  panelTint: [0, 0xffffff, 1, 0x2c3139, "Instrument housings", "Palette"],
  trimTint: [0, 0xffffff, 1, 0xa5adb6, "Exposed edges", "Palette"],
  lampTint: [0, 0xffffff, 1, 0xf4f7ff, "Light lenses", "Palette"],
  screenTint: [0, 0xffffff, 1, 0x6cafff, "Display lenses", "Palette"],
  signalTint: [0, 0xffffff, 1, 0xff4c36, "Indicator lenses", "Palette"],
  glow: [0, 2.5, 0.05, 1.15, "Lamp emission", "Surface"],
  roughness: [0.22, 0.96, 0.01, 0.61, "Plate roughness", "Surface"],
  seed: [0, 65535, 1, 203, "Plate grain seed", "Surface"],
  wear: [0, 1, 0.01, 0.29, "Metre-scale abrasion", "Surface"],
  grainPitch: [0.25, 4, 0.05, 1.4, "Abrasion frequency", "Surface"],
  polish: [0, 1, 0.01, 0.16, "Clear finish", "Surface"],
} as const;
const glass = {
  glassTint: [0, 0xffffff, 1, 0x819ec5, "Viewport tint", "Palette"],
  opacity: [0.05, 0.7, 0.01, 0.14, "Viewport opacity", "Visor"],
} as const;
/** Finished apertures are shared with companions but are not automatically
 * stretched to an incompatible neighbour. Fit a Levels adapter in that case. */
export const common = {
  ...metals,
  portalWidth: [1.8, 3.2, 0.05, 2.4, "Entry width (m)", "Passage"],
  portalHeight: [2.2, 3.1, 0.05, 2.8, "Entry height (m)", "Passage"],
  lod: [0, 2, 1, 0, "Detail level", "Inspection"],
} as const;
const ranges = {
  ...common,
  ...glass,
  width: [18, 30, 0.1, 20, "Pressure shell width (m)", "Deck"],
  depth: [20, 34, 0.1, 22, "Pressure shell length (m)", "Deck"],
  height: [4.5, 6, 0.05, 4.6, "Shell to roof (m)", "Deck"],
  aisle: [2.4, 4.2, 0.05, 3.1, "Command walkway width (m)", "Deck"],
  wellWidth: [2.7, 4.2, 0.05, 3.5, "Each pit width (m)", "Deck"],
  wellDepth: [1.7, 2.4, 0.05, 2.15, "Recess below deck (m)", "Deck"],
  stairWidth: [1, 1.6, 0.05, 1.25, "Pit stair width (m)", "Deck"],
  stairCount: [12, 15, 1, 13, "Pit treads", "Deck"],
  deckPitch: [1.1, 3.5, 0.05, 2.1, "Panel spacing (m)", "Deck"],
  panes: [5, 13, 1, 9, "Forward window count", "Visor"],
  sill: [0.7, 1.1, 0.05, 0.8, "Window sill datum (m)", "Visor"],
  transom: [0.8, 1.3, 0.05, 0.9, "Window head setback (m)", "Visor"],
  splay: [0, 0.25, 0.01, 0.18, "Alternating mullion rake", "Visor"],
  glassInset: [0.16, 0.5, 0.01, 0.3, "Window recess (m)", "Visor"],
  frame: [0.06, 0.14, 0.01, 0.11, "Frame width / pane pitch", "Visor"],
  stations: [2, 8, 1, 5, "Instrument panels per pit", "Stations"],
  switches: [3, 10, 1, 7, "Keys per panel", "Stations"],
  flankBays: [3, 9, 1, 5, "Service bays per wall", "Stations"],
  plinthRadius: [0.7, 1.4, 0.01, 1.02, "Chart plinth radius (m)", "Stations"],
  plinthHeight: [0.8, 1.25, 0.05, 1.05, "Chart plinth height (m)", "Stations"],
  ribs: [1, 4, 1, 2, "Portal frames", "Overhead"],
  beamRake: [0.3, 1.1, 0.05, 0.85, "Portal rake (m)", "Overhead"],
  lampRows: [2, 8, 1, 4, "Overhead lamp banks", "Overhead"],
  lampCount: [4, 12, 1, 8, "Light bars per bank", "Overhead"],
  pipeRadius: [0.1, 0.32, 0.01, 0.21, "Service conduit radius (m)", "Overhead"],
} as const;
type Ranges = Readonly<Record<string, readonly [number, number, number, number, string, string]>>;
export type Channels<R extends Ranges> = { readonly [K in keyof R]: number };
export type Finish = Channels<typeof metals> & Partial<Channels<typeof glass>>;
export type VenatorBridgeControls = Channels<typeof ranges> & {
  readonly chartPlinth: boolean;
  readonly conduits: boolean;
};
/** Use one range declaration for both the public numeric solver and controls. */
export function controls<R extends Ranges>(r: R) {
  const fields = Object.entries(r).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    kind: "range",
    min,
    max,
    step,
    label,
    group,
    ...(max === 0xffffff ? { display: "color" } : {}),
  }));
  const defaults = Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v[3]])) as Channels<R>;
  return { fields, defaults };
}
const channels = controls(ranges);
export const venatorBridgeFields: readonly GalleryField[] = [
  ...channels.fields,
  { key: "chartPlinth", kind: "toggle", label: "Integrated chart plinth", group: "Stations" },
  { key: "conduits", kind: "toggle", label: "Overhead conduits", group: "Overhead" },
];
export const venatorBridgeDefaults: VenatorBridgeControls = {
  ...channels.defaults,
  chartPlinth: true,
  conduits: true,
};
/** Reject unknown keys and out-of-schema values even on the non-UI path. */
export function bridgeControls(edits: Partial<VenatorBridgeControls>) {
  return checkedGalleryValues(
    { fields: venatorBridgeFields },
    { ...venatorBridgeDefaults, ...edits },
  ) as VenatorBridgeControls;
}
