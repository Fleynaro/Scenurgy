import { checkedGalleryValues, type GalleryField } from "@scenurgy/asset-sdk";
import type { Socket } from "@scenurgy/levels-pack";

/** [minimum, maximum, step, default, display name, group]. Metres, counts,
 * sRGB8 or explicitly dimensionless ratios. Values are design estimates from
 * the rooms, not surveyed locations or canonical building dimensions. */
const seat = {
  seatWidth: [0.72, 1.65, 0.01, 1.06, "Chair width (m)", "Seat"],
  seatDepth: [0.7, 1.6, 0.01, 1.05, "Chair depth (m)", "Seat"],
  seatBack: [0.65, 1.8, 0.01, 1.32, "Chair height (m)", "Seat"],
  seatBase: [0.09, 0.35, 0.01, 0.19, "Plinth rise (m)", "Seat"],
  seatRake: [0, 0.22, 0.01, 0.12, "Back sweep / depth", "Seat"],
  armRise: [0, 0.36, 0.01, 0.19, "Armrest rise (m)", "Seat"],
  armFlare: [0, 0.3, 0.01, 0.08, "Arm flare fraction", "Seat"],
  seatCurve: [0, 1, 0.01, 0.28, "Section roundness", "Seat"],
  upholstery: [0, 0xffffff, 1, 0x822c32, "Upholstery", "Seat"],
  stone: [0, 0xffffff, 1, 0x55585d, "Stone", "Finish"],
  metal: [0, 0xffffff, 1, 0x93989e, "Brushed alloy", "Finish"],
  polish: [0, 1, 0.01, 0.55, "Stone polish", "Finish"],
  // Older settings contain this bounded value. Keep it importable while
  // the editor and all material providers ignore simulated ambient fill.
  ambient: [0, 0.7, 0.01, 0, "Legacy fill (ignored)", "Compatibility"],
  lod: [0, 2, 1, 0, "Detail level", "Inspection"],
} as const;
const ranges = {
  ...seat,
  radius: [4, 12, 0.01, 6.15, "Radius to wall (m)", "Drum"],
  height: [3.8, 13, 0.01, 7.7, "Clear height (m)", "Drum"],
  bays: [5, 14, 1, 8, "Wall bays including passage", "Drum"],
  sill: [0.3, 1.3, 0.01, 0.67, "Window sill (m)", "Drum"],
  crown: [0.05, 0.35, 0.005, 0.075, "Top band / height", "Drum"],
  rail: [0.18, 0.68, 0.005, 0.4, "Lower pane / glass height", "Drum"],
  taper: [0, 0.52, 0.01, 0.28, "Upper pane narrowing", "Drum"],
  pier: [0.18, 0.75, 0.01, 0.49, "Pier half-width (m)", "Drum"],
  flutes: [0, 18, 1, 0, "Flutes per pier", "Drum"],
  doorWidth: [1.2, 5, 0.001, 2.4, "Passage width (m)", "Threshold"],
  doorHeight: [2, 6, 0.001, 2.8, "Passage height (m)", "Threshold"],
  throat: [0.24, 2, 0.01, 0.57, "Passage depth (m)", "Threshold"],
  shield: [0, 1, 0.01, 0.94, "Shield drop", "Threshold"],
  seats: [0, 24, 1, 12, "Number of seats", "Ring"],
  setback: [1, 2.4, 0.01, 1.39, "Seat centre from wall (m)", "Ring"],
  breakAngle: [25, 145, 1, 52, "Entry gap (degrees)", "Ring"],
  lowEvery: [0, 9, 1, 4, "Low chair interval (0 off)", "Ring"],
  wideEvery: [0, 9, 1, 3, "Wing chair interval (0 off)", "Ring"],
  rose: [0.3, 0.84, 0.01, 0.63, "Medallion / room radius", "Inlay"],
  sprigs: [8, 48, 1, 32, "Border leaves", "Inlay"],
  petals: [4, 24, 1, 12, "Rosette divisions", "Inlay"],
  flower: [0.22, 0.6, 0.01, 0.44, "Flower / medallion radius", "Inlay"],
  beams: [0, 16, 1, 8, "Ceiling ribs", "Ceiling"],
  arms: [0, 8, 1, 4, "Central luminaire arms", "Ceiling"],
  projection: [0, 420, 1, 0, "Projected lights", "Projection"],
  spread: [0.2, 0.9, 0.01, 0.66, "Projected field radius", "Projection"],
  seed: [0, 65535, 1, 513, "Projection and sky seed", "Projection"],
  haze: [0, 1, 0.01, 0.96, "Blue horizon strength", "Inspection"],
  horizon: [-30, 30, 0.1, 4, "Horizon elevation (degrees)", "Inspection"],
  paving: [0, 0xffffff, 1, 0x97675c, "Paving", "Finish"],
  field: [0, 0xffffff, 1, 0xe7d0aa, "Medallion field", "Finish"],
  motif: [0, 0xffffff, 1, 0x34373f, "Foliage pattern", "Finish"],
  centre: [0, 0xffffff, 1, 0xbc7864, "Flower ground", "Finish"],
  petalColour: [0, 0xffffff, 1, 0xf3e2d8, "Flower petals", "Finish"],
  fillet: [0, 0xffffff, 1, 0xb88452, "Ring edging", "Finish"],
  cap: [0, 0xffffff, 1, 0x827b77, "Ceiling", "Finish"],
  panel: [0, 0xffffff, 1, 0x854b43, "Entry shield", "Finish"],
  glow: [0, 3, 0.01, 1.08, "Sconce emission", "Finish"],
  opacity: [0.02, 0.68, 0.01, 0.09, "Pane opacity", "Finish"],
  tint: [0, 0xffffff, 1, 0x7290aa, "Glass tint", "Finish"],
  light: [0, 0xffffff, 1, 0xfff0d7, "Lamps", "Finish"],
  starlight: [0, 0xffffff, 1, 0xd2eaff, "Projection colour", "Finish"],
} as const;
const flags = {
  clerestory: [true, "Divided upper tier", "Drum"],
  starfield: [true, "Preview night sky", "Inspection"],
  cutaway: [true, "Inspect through roof and front walls", "Inspection"],
} as const;
export type TowerLod = 0 | 1 | 2;
export type TowerSettings = { readonly [K in keyof typeof ranges]: number } & {
  readonly [K in keyof typeof flags]: boolean;
};
export type SeatSettings = Pick<TowerSettings, keyof typeof seat>;
export const towerFields: readonly GalleryField[] = [
  ...Object.entries(ranges).map<GalleryField>(([key, [min, max, step, , label, group]]) => ({
    key,
    label,
    group,
    kind: "range",
    min,
    max,
    step,
    ...(key === "ambient" ? { visibleWhen: [] } : {}),
    ...(max === 0xffffff ? { display: "color" } : {}),
  })),
  ...Object.entries(flags).map<GalleryField>(([key, [, label, group]]) => ({
    key,
    label,
    group,
    kind: "toggle",
  })),
];
export const seatFields = towerFields.filter((f) => Object.hasOwn(seat, f.key));
export const councilDefaults = {
  ...Object.fromEntries(Object.entries(ranges).map(([k, v]) => [k, v[3]])),
  ...Object.fromEntries(Object.entries(flags).map(([k, v]) => [k, v[0]])),
} as TowerSettings;
export const seatDefaults = Object.fromEntries(
  Object.entries(seat).map(([k, v]) => [k, v[3]]),
) as SeatSettings;
// The shorter room is specified in the same low-level language; it is
// possible to put council chairs in it or project points in the other room.
export const rotundaDefaults: TowerSettings = {
  ...councilDefaults,
  radius: 5.45,
  height: 5.05,
  bays: 8,
  sill: 0.58,
  crown: 0.27,
  clerestory: false,
  pier: 0.56,
  flutes: 12,
  shield: 0,
  beams: 0,
  arms: 0,
  seats: 0,
  rose: 0.76,
  sprigs: 12,
  petals: 8,
  flower: 0.42,
  projection: 145,
  stone: 0x44454b,
  metal: 0x373841,
  cap: 0x705634,
  paving: 0x604c4c,
  field: 0x556377,
  motif: 0x374252,
  centre: 0xb19159,
  petalColour: 0x344056,
  fillet: 0xc4a675,
  panel: 0x736449,
};

/** @param c - Complete seating geometry, in metres. Reject inverted back rails.
 * @returns The same constraints, never a silently clipped arrangement. */
export function checkSeat(c: SeatSettings) {
  if (c.seatBack < c.seatBase + 0.32 + c.armRise)
    throw RangeError("The back would end below the armrest");
  return c;
}

/** @param defaults - Independent starting values for this gallery card.
 * @param edits - Sparse user parameters. @param origin - Outward room-side frame.
 * @returns A solved regular drum, clear throat and enough spacing to admit
 * every requested chair. The conservative packing circle includes the bent
 * arm tips, not just the centre of each foot. No render buffers are allocated. */
export function planTower(
  defaults: TowerSettings,
  edits: Partial<TowerSettings> = {},
  origin?: Socket,
) {
  const c = checkedGalleryValues(
    { fields: towerFields },
    {
      ...defaults,
      ...(origin ? { doorWidth: origin.width, doorHeight: origin.height } : {}),
      ...edits,
    },
  ) as TowerSettings;
  const socket: Socket = origin ?? {
    via: "tower.passage",
    at: [0, 0, 0],
    yaw: Math.PI / 2,
    width: c.doorWidth,
    height: c.doorHeight,
    profile: "square",
  };
  if (
    socket.profile !== "square" ||
    socket.width !== c.doorWidth ||
    socket.height !== c.doorHeight ||
    ![...socket.at, socket.yaw].every(Number.isFinite)
  )
    throw RangeError("Use an adapter for a different Levels section");
  const angle = Math.PI / c.bays,
    half = c.radius * Math.tan(angle),
    centreZ = -c.radius - c.throat;
  // The entry is bounded by two corner buttresses. The reveals and sconces
  // require 34 cm beyond each jamb, and the arch needs a 62 cm head pocket.
  if (
    half - c.pier < c.doorWidth / 2 + 0.34 ||
    c.height < c.doorHeight + 0.62 ||
    c.height * (1 - c.crown) - c.sill < 1.8
  )
    throw RangeError("Insufficient space in the tower bay");
  const radius = c.radius - c.setback;
  const halfGap = (Math.PI * c.breakAngle) / 360;
  const step = c.seats > 1 ? (2 * Math.PI - 2 * halfGap) / (c.seats - 1) : 0;
  if (c.seats) {
    checkSeat(c);
    const reach = Math.hypot(c.seatWidth * 0.5, c.seatDepth * 0.5);
    if (
      c.setback < reach + c.pier * 1.1 ||
      (c.seats > 1 &&
        (radius * Math.sin(step / 2) < reach + 0.035 ||
          radius * Math.sin(halfGap) < c.doorWidth / 2 + reach))
    )
      throw RangeError("Seat bounds overlap the piers, aisle or one another");
  }
  const seats = Array.from({ length: c.seats }, (_, i) => {
    const yaw = c.seats === 1 ? Math.PI : halfGap + i * step;
    return { yaw, at: [radius * Math.sin(yaw), 0, centreZ + radius * Math.cos(yaw)] as const };
  });
  return { c, socket, centreZ, half, angle, seats };
}
export type TowerPlan = ReturnType<typeof planTower>;
