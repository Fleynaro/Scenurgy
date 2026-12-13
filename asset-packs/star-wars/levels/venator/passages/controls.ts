import { checkedGalleryValues, type GalleryField, type GalleryValues } from "@scenurgy/asset-sdk";
export type Detail = 0 | 1 | 2;
/** Min, max, edit increment, initial, display caption, group. Nominal dimensions
 * describe an authored reference ship in metres, not canon specifications. The
 * smallest shell always has room for a full aperture plus both return flanges. */
const shell = {
  width: [5, 9, 0.1, 6, "Outside beam (m)", "Shell"],
  length: [3, 128, 0.01, 18, "Outside run (m)", "Shell"],
  height: [3.6, 6, 0.1, 4, "Headroom (m)", "Shell"],
  doorWidth: [1.6, 3, 0.05, 2.4, "Hatch span (m)", "Interfaces"],
  doorHeight: [2.2, 3, 0.05, 2.8, "Hatch clearance (m)", "Interfaces"],
  pitch: [3, 8, 0.1, 4.8, "Panel pitch (m)", "Plating"],
  chamfer: [0.15, 0.65, 0.01, 0.48, "Web corner (m)", "Plating"],
  rail: [0.06, 0.28, 0.01, 0.18, "Web depth (m)", "Plating"],
  enamel: [0, 0xffffff, 1, 0x9ba5ae, "Enamel", "PBR"],
  floor: [0, 0xffffff, 1, 0x576574, "Deck coat", "PBR"],
  edge: [0, 0xffffff, 1, 0x343e48, "Structure", "PBR"],
  wear: [0, 1, 0.01, 0.38, "Mill grain", "PBR"],
  roughness: [0.22, 0.85, 0.01, 0.41, "Paint roughness", "PBR"],
  lamp: [0, 0xffffff, 1, 0xe1f6ff, "Diffusers", "Fixtures"],
  signal: [0, 0xffffff, 1, 0xff802f, "Panel notices", "Fixtures"],
  gain: [0, 2, 0.05, 0.95, "Emitter gain", "Fixtures"],
  iris: [0.5, 1.28, 0.01, 1.05, "Ceiling lens radius (m)", "Fixtures"],
} as const;
const glass = {
  opacity: [0.08, 0.8, 0.01, 0.26, "Window opacity", "Glazing"],
  sill: [0.56, 1.45, 0.01, 0.86, "Sill height (m)", "Glazing"],
  tint: [0, 0xffffff, 1, 0x68bada, "Glazing tint", "Glazing"],
} as const;
const room = {
  ...shell,
  width: [12, 21, 0.1, 16, "Outside beam (m)", "Shell"],
  length: [14, 26, 0.1, 20, "Outside run (m)", "Shell"],
  height: [5, 9, 0.1, 6.5, "Headroom (m)", "Shell"],
} as const;
const flags = { cutaway: [false, "Hide removable lids", "View"] } as const;
type Limits = Record<string, readonly [number, number, number, number, string, string]>;
type Flags = Record<string, readonly [boolean, string, string]>;
/** The same wire validator guards Gallery and direct calls. Hidden parameters
 * never leak in, e.g. window controls have no business on a relay column. */
export function schema<N extends Limits, F extends Flags>(ranges: N, toggles: F) {
  type T = { [K in keyof N]: number } & { [K in keyof F]: boolean };
  const fields: GalleryField[] = [
    { key: "lod", kind: "range", min: 0, max: 2, step: 1, label: "Detail level", group: "View" },
    ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
      key,
      min,
      max,
      step,
      label,
      group,
      kind: "range",
      ...(max === 0xffffff ? { display: "color" } : {}),
    })),
    ...Object.entries(toggles).map<GalleryField>(([key, [, label, group]]) => ({
      key,
      label,
      group,
      kind: "toggle",
    })),
  ];
  const defaults = Object.fromEntries([
    ...Object.entries(ranges).map(([k, v]) => [k, v[3]]),
    ...Object.entries(toggles).map(([k, v]) => [k, v[0]]),
  ]) as T;
  const read = (lod: Detail, edits: Partial<T> = {}) => {
    if (Object.hasOwn(edits, "lod")) throw RangeError("Choose deck detail once");
    return checkedGalleryValues({ fields }, {
      ...defaults,
      ...edits,
      lod,
    } as GalleryValues) as T & { lod: Detail };
  };
  return { defaults, fields, read };
}
export const passage = schema(
  {
    ...shell,
    ...glass,
    frequency: [0, 6, 1, 3, "Inspection cabinet spacing (bays; 0 off)", "Fixtures"],
    tracks: [0, 4, 1, 2, "Paired service tracks", "Plating"],
  },
  {
    ...flags,
    portGlass: [false, "Port windows", "Glazing"],
    starboardGlass: [false, "Starboard windows", "Glazing"],
    vaults: [true, "Circular overheads", "Fixtures"],
  },
);
export const junction = schema(
  {
    ...shell,
    width: [5, 10, 0.1, 6, "Outside beam (m)", "Shell"],
    length: [5, 10, 0.1, 7, "Outside run (m)", "Shell"],
  },
  {
    ...flags,
    fore: [true, "Forward route", "Interfaces"],
    aft: [true, "Aft route", "Interfaces"],
    port: [true, "Port route", "Interfaces"],
    starboard: [true, "Starboard route", "Interfaces"],
  },
);
export const briefing = schema(
  {
    ...room,
    ...glass,
    seats: [0, 6, 1, 3, "Seats per side", "Briefing"],
    table: [3, 7, 0.1, 5.8, "Table length (m)", "Briefing"],
    monitors: [1, 5, 1, 3, "Display bays", "Briefing"],
  },
  { ...flags, displayGlass: [true, "Glazed display wall", "Glazing"] },
);
export const relay = schema(
  {
    ...room,
    radius: [0.72, 1.75, 0.01, 1.25, "Trunk radius (m)", "Data core"],
    tiers: [2, 9, 1, 6, "Induction bands", "Data core"],
    ribs: [8, 22, 1, 14, "Pedestal lights", "Data core"],
  },
  flags,
);
export const escape = schema(
  {
    ...room,
    berths: [1, 4, 1, 3, "Hatch pairs", "Evacuation"],
    collar: [0.8, 1.35, 0.01, 1.08, "Hatch radius (m)", "Evacuation"],
    fasteners: [4, 12, 1, 8, "Radial locks", "Evacuation"],
  },
  flags,
);
export const stairs = schema(
  {
    ...room,
    rise: [1.3, 2.2, 0.05, 1.9, "Upper deck rise (m)", "Companionway"],
    treads: [13, 18, 1, 14, "Stair treads", "Companionway"],
    spread: [2.4, 4.8, 0.1, 3.4, "Clear stair width (m)", "Companionway"],
  },
  flags,
);
export type Cabin =
  | typeof passage.defaults
  | typeof junction.defaults
  | typeof briefing.defaults
  | typeof relay.defaults
  | typeof escape.defaults
  | typeof stairs.defaults;
