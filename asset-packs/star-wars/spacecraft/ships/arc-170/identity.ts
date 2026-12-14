import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Only this new inspection edition is linked. Old World locks do not acquire
 * an extra provider simply because an artist opened a Models card. */
export const arc170Design = starKey("arc-170-v1");
export const arc170Provider = starKey("arc170");
export const seatPort = starKey("arc170.seatMount"),
  sightPort = starKey("arc170.pilotView");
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
  gasket: "Weather seal",
  hinge: "Hinge",
  mount: "Roof instrument base",
  bath: "Cockpit well",
  seat: "Crew seat",
  cushion: "Seat cushion",
  restraint: "Harness",
  panel: "Instrument console",
  instrument: "Instrument",
  lamp: "Indicator",
  conduit: "Service pipe",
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
  wing: "Main airfoil",
  foil: "Split radiator foil",
  insignia: "Roundel",
  blister: "Rear utility dome",
  intake: "Intake",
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
export const kind = (role: Role) => starKey("arc170." + role);
/** @param coat - Intrinsic stock identity. @returns Appearance, never an RGB key. */
export const paint = (coat: Finish) => starKey("arc170-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const arc170Symbols: readonly SymbolDefinition[] = [
  {
    id: arc170Design,
    kind: "design",
    label: "ARC-170 starfighter",
    aliases: ["ARC-170", "Aggressive Reconnaissance 170", "ARC-170 starfighter"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: arc170Provider, kind: "provider", label: "ARC-170", outputs: [type], settings },
  { id: seatPort, kind: "value", label: "ARC-170 seat", settings },
  { id: sightPort, kind: "value", label: "ARC-170 sightline", settings },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "ARC-170 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (f): SymbolDefinition => ({ id: paint(f), kind: "value", label: "ARC-170 " + f, settings }),
  ),
];
