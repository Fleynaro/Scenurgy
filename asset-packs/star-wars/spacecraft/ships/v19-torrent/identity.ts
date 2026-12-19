import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Stable design keys, independent of the example airframes and presentation. */
export const torrentDesign = starKey("v19-torrent-v1");
export const torrentProvider = starKey("v19Torrent");
export const pilotPort = starKey("v19.pilotMount");
export const eyePort = starKey("v19.pilotView");
const labels = {
  body: "Cockpit keel",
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
  tube: "Drive casing",
  rib: "Annular rib",
  exhaust: "Drive aperture",
  emitter: "Emitter",
  pylon: "Tip fairing",
  extension: "Tip light",
  keel: "Ventral stabilizer",
  pedal: "Pedal",
  grip: "Armrest",
  harness: "Restraint",
  deck: "Cabin floor",
  wing: "Fixed shoulder",
  hub: "Foil sleeve",
  emblem: "Republic roundel",
  valve: "Rotary dial",
  leg: "Landing strut",
  actuator: "Actuator",
  pad: "Contact shoe",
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
  hull: "alloy",
  plate: "alloy",
  red: "alloy",
  gold: "alloy",
  rim: "alloy",
  iron: "alloy",
  black: "alloy",
  seat: "hand.vinyl",
  cast: "alloy",
  liner: "alloy",
  buff: "alloy",
  scopeGlass: "lens",
  glass: "lens",
  glow: "lens",
  cyan: "lens",
  amber: "lens",
};
export type Finish = keyof typeof substances;
/** @param role - Structural meaning; no ID contains a mesh index. @returns Stable type. */
export const kind = (role: Role) => starKey("v19." + role);
/** @param coat - Appearance slot, not a literal colour. @returns The registered coating key. */
export const paint = (coat: Finish) => starKey("v19-coat." + coat);
const settings = [starKey("galaxy")];
const type = starKey("Starfighter");
/** Independent inspection edition. A future fleet can register these definitions
 * with the shared Starfighter and deck contracts without re-keying old saves. */
export const torrentSymbols: readonly SymbolDefinition[] = [
  {
    id: torrentDesign,
    kind: "design",
    label: "V-19 Torrent",
    aliases: ["Torrent", "V-19", "V19"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: torrentProvider, kind: "provider", label: "V-19 Torrent", outputs: [type], settings },
  { id: pilotPort, kind: "value", label: "V-19 seat reference", settings },
  { id: eyePort, kind: "value", label: "V-19 eye station", settings },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "V-19 " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "V-19 " + coat,
      settings,
    }),
  ),
];
