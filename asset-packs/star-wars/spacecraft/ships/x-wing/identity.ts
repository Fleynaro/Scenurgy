import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Stable design keys, independent of the example airframes and presentation. */
export const xWingDesign = starKey("t65-x-wing-v1");
export const xWingProvider = starKey("t65XWing");
export const pilotPort = starKey("t65.pilotMount");
export const eyePort = starKey("t65.pilotView");
const labels = {
  body: "Fuselage",
  fairing: "Dorsal fairing",
  nose: "Nose cap",
  band: "Squadron marking",
  hatch: "Service hatch",
  panel: "Skin panel",
  duct: "Cooling duct",
  socket: "Astromech well",
  foil: "S-foil",
  hinge: "Root hinge",
  pod: "Engine nacelle",
  intake: "Inlet rim",
  grille: "Inlet grille",
  rotor: "Intake hub",
  tube: "Drive casing",
  rib: "Annular rib",
  exhaust: "Drive aperture",
  emitter: "Emitter",
  pylon: "Tip fairing",
  extension: "Tip extension",
  vane: "Crescent vane",
  leg: "Landing strut",
  actuator: "Actuator",
  pad: "Contact shoe",
  bath: "Footwell",
  chair: "Pilot seat",
  back: "Seat back",
  head: "Headrest",
  console: "Instrument bank",
  bezel: "Bezel",
  screen: "Display",
  switch: "Switch",
  stick: "Flight control",
  hood: "Canopy",
  strut: "Windscreen frame",
  glass: "Pane",
  seal: "Sill",
};
export type Role = keyof typeof labels;
export const substances = {
  stationCasting: "alloy",
  bellows: "hand.vinyl",
  smokedGlass: "lens",
  hull: "alloy",
  plate: "alloy",
  red: "alloy",
  gold: "alloy",
  rim: "alloy",
  iron: "alloy",
  black: "alloy",
  seat: "hand.vinyl",
  glass: "lens",
  glow: "lens",
  cyan: "lens",
  amber: "lens",
  redLight: "lens",
};
export type Finish = keyof typeof substances;
/** @param role - Structural meaning; no ID contains a mesh index. @returns Stable type. */
export const kind = (role: Role) => starKey("t65." + role);
/** @param coat - Appearance slot, not a literal colour. @returns The registered coating key. */
export const paint = (coat: Finish) => starKey("t65-coat." + coat);
const settings = [starKey("galaxy")];
const type = starKey("Starfighter");
/** Independent inspection edition. A future fleet can register these definitions
 * with the shared Starfighter and deck contracts without re-keying old saves. */
export const xWingSymbols: readonly SymbolDefinition[] = [
  {
    id: xWingDesign,
    kind: "design",
    label: "T-65 X-wing starfighter",
    aliases: ["X-wing", "T-65", "X-wing starfighter"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: xWingProvider, kind: "provider", label: "T-65 X-wing", outputs: [type], settings },
  { id: pilotPort, kind: "value", label: "T-65 seat reference", settings },
  { id: eyePort, kind: "value", label: "T-65 eye station", settings },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "T-65 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "T-65 " + coat,
      settings,
    }),
  ),
];
