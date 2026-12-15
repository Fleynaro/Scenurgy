import { roundHatch } from "./survey-hatch";
export { roundHatch };
import type { Vec3 } from "@scenurgy/contracts";
import type { GalleryGeometryQuality } from "@scenurgy/asset-sdk";
import {
  color,
  common,
  controls,
  type Numeric,
  type Range,
  type Stock,
} from "../../../shared/deck-vehicle/controls";
import { identity } from "../../../shared/deck-vehicle/identity";
import type { Skin } from "../../../shared/deck-vehicle/skin";

/**
 * A detachable cabin liner, not an alternate walker exterior. Its local datum
 * is the centre of the floor pan underneath the tread. +Z points to the two
 * vision apertures. All coordinates below are nominal metres, scaled ONCE
 * on installation. The liner has its own head-local tapered station space.
 */
export const cabinId = "at-st.cabin";
export const cabinCatalog = identity("atStCabin", {
  body: "Crew compartment",
  floor: "Floor pan",
  ceiling: "Roof lining",
  wall: "Wall lining",
  frame: "Vision aperture frame",
  lattice: "Diamond quilting",
  rungs: "Access ladder",
  rail: "Grab rail",
  collar: "Hatch coaming",
  hatch: "Roof hatch",
  pivot: "Hinge knuckle",
  handle: "Hatch pull",
  station: "Crew station",
  cushion: "Seat cushion",
  bolster: "Upholstered bolster",
  pedestal: "Seat mounting",
  backrest: "Seat back",
  harness: "Backrest retention bar",
  overhead: "Overhead indicator strip",
  terminal: "Central instrument column",
  monitor: "Instrument display",
  switch: "Switch bank",
  console: "Side console",
  stick: "Hand controller",
  vent: "Vent grille",
  rib: "Liner rib",
  conduit: "Cable run",
  cabinet: "Recessed side cabinet",
  dial: "Dial face",
});
export const atStCabinSymbols = cabinCatalog.symbols;
const cabinRanges = {
  scale: [0.8, 1.25, 0.01, 1, "Walker scale ×", "Dimensions"],
  view: [0, 3, 1, 0, "View (0 Walk, 1 Parked, 2 Roof, 3 Cabin)", "Inspection"],
  hatch: [0, 1, 0.01, 0, "Initial roof hatch travel", "Access"],
  boarding: [0, 1, 0.01, 0, "Boarding (Roof view)", "Access"],
  rightSeat: [0, 1, 1, 0, "Right seat", "Access"],
  hullTint: color("Walker panels", 0x8d9298),
  railTint: color("Joint alloy", 0x4f5660),
  machineTint: color("Recesses", 0x313642),
  seamStrength: [0, 1, 0.01, 0.52, "Panel contrast", "Coatings"],
  stepCount: [6, 9, 1, 7, "Ladder rungs", "Access"],
  seatPitch: [1.54, 1.72, 0.01, 1.62, "Seat spacing (drawing units)", "Crew"],
  cushionLift: [0.43, 0.53, 0.01, 0.49, "Cushion height (drawing units)", "Crew"],
  detailPitch: [0.2, 0.38, 0.01, 0.26, "Quilting pitch (drawing units)", "Lining"],
  shellTint: color("Lining", 0x777985),
  trimTint: color("Instrument casing", 0x484c57),
  strutTint: color("Exposed alloy", 0x9c9da9),
  jointTint: color("Upholstery", 0x353641),
  lightTint: color("Display phosphor", 0x3cd98c),
  variation: common.variation,
  wear: common.wear,
  gloss: common.gloss,
  glow: common.glow,
  lod: common.lod,
} as const satisfies Record<string, Range>;
export const cabinControls = controls(cabinRanges);
export type CabinSettings = Numeric<typeof cabinRanges>;
export type Cabinet = Skin<Stock & CabinSettings>;
export const cabinFloor = 0.08;
export const cockpitBase = 7.136;
export const roofPivot: Vec3 = roundHatch.pivot;
export const deck = 2.2;
export const slab = 0.07;
export const halfWidth = 1.62;
export const halfLength = 1.63;
export const travel = -Math.PI * (118 / 180);
export const lid = "roof.lid";
export const mul = ([x, y, z]: Vec3, s: number): Vec3 => [s * x, s * y, s * z];
/** Detail is never allowed to alter occupant clearances, pins, foot points,
 * seat transforms, attachment names or the independent static contact soup. */
export function cabinDetail(lod: number, quality: GalleryGeometryQuality) {
  const limit = { eco: 1, standard: 2, high: 3, ultra: 4 };
  const tier = Math.min(lod === 0 ? 4 : lod === 1 ? 2 : 0, limit[quality]);
  return { tier, sides: 16 + 8 * tier };
}
export type Detail = ReturnType<typeof cabinDetail>;
