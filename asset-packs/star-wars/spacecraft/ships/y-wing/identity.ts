import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Only this new inspection edition is linked. Old World locks do not acquire
 * an extra provider simply because an artist opened a Models card. */
export const yWingDesign = starKey("btl-a4-y-wing-v1");
export const yWingProvider = starKey("btlA4YWing");
export const seatPort = starKey("btla4.seatMount"),
  sightPort = starKey("btla4.pilotView");
const labels = {
  keel: "Keel",
  shell: "Command pod",
  cheek: "Armoured cheek",
  nose: "Nose shield",
  stripe: "Livery stripe",
  seam: "Panel seam",
  skin: "Service panel",
  fixture: "Exterior detail",
  frame: "Coaming",
  pane: "Glazing",
  roof: "Canopy roof",
  gasket: "Weather seal",
  hinge: "Hinge",
  mount: "Roof instrument base",
  bath: "Cockpit well",
  seat: "Pilot seat",
  cushion: "Seat cushion",
  restraint: "Harness",
  panel: "Instrument console",
  instrument: "Instrument",
  lamp: "Indicator",
  conduit: "Service pipe",
  lead: "Flexible hose",
  button: "Switch",
  control: "Hand control",
  socket: "Service well",
  ledge: "Retention rail",
  brace: "Transverse bulkhead",
  spine: "Central spar",
  vent: "Vent strip",
  module: "Service module",
  tank: "Equipment drum",
  shoulder: "Wing root",
  wing: "Engine support",
  pod: "Engine pod",
  cap: "Engine cap",
  band: "Sleeve",
  ring: "Annular frame",
  rib: "Rib",
  outlet: "Outlet",
  glow: "Emissive aperture",
  rail: "Outer rail",
  vane: "Vane",
  leg: "Support post",
  shoe: "Deck shoe",
} as const;
export type Role = keyof typeof labels;
export const substances = {
  stationCasting: "alloy",
  bellows: "hand.vinyl",
  smokedGlass: "lens",
  ivory: "alloy",
  accent: "alloy",
  blue: "alloy",
  steel: "alloy",
  graphite: "alloy",
  shell: "alloy",
  cast: "alloy",
  copper: "alloy",
  dark: "alloy",
  pad: "hand.vinyl",
  glass: "lens",
  red: "lens",
  amber: "lens",
  display: "lens",
  exhaust: "lens",
} as const;
export type Finish = keyof typeof substances;
/** @param role - Class, independent of whether a panel is painted. @returns Qualified type. */
export const kind = (role: Role) => starKey("btla4." + role);
/** @param coat - Intrinsic stock identity. @returns Appearance, never an RGB key. */
export const paint = (coat: Finish) => starKey("btla4-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const yWingSymbols: readonly SymbolDefinition[] = [
  {
    id: yWingDesign,
    kind: "design",
    label: "BTL-A4 Y-wing starfighter",
    aliases: ["Y-wing", "BTL-A4", "Y-wing starfighter"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: yWingProvider, kind: "provider", label: "BTL-A4 Y-wing", outputs: [type], settings },
  { id: seatPort, kind: "value", label: "Y-wing pilot seat", settings },
  { id: sightPort, kind: "value", label: "Y-wing sightline", settings },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "Y-wing " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (f): SymbolDefinition => ({ id: paint(f), kind: "value", label: "Y-wing " + f, settings }),
  ),
];
