import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../../ships/cruiser/identity";

/** Data-only edition for the Models inspector. No change to installed World pins. */
export const tieDesign = starKey("tie-ln-v1");
export const tieProvider = starKey("tieFighter");
const settings = [starKey("galaxy")] as const;
const fighter = starKey("Starfighter");

/** A starboard/port pair has two different occurrence IDs but one structural type.
 * Material changes never affect a type or cause a seat to be mistaken for a lamp. */
const roles = {
  barrel: "Cylindrical hull",
  dome: "Opaque pressure cap",
  saddle: "Inter-pod bridge",
  hull: "Spherical command pod",
  seam: "Pressure shell seam",
  plate: "Armour inset",
  hatch: "Dorsal hatch",
  hinge: "Hatch hinge",
  trim: "Edge trim",
  latch: "Release handle",
  frame: "Viewport frame",
  glass: "Forward glazing",
  rib: "Glazing mullion",
  pylon: "Wing pylon",
  brace: "Pylon brace",
  collar: "Spar collar",
  hub: "Wing hub",
  wing: "Solar array",
  cell: "Collector sector",
  rail: "Perimeter rail",
  spoke: "Collector brace",
  fin: "Collector conductor",
  bolt: "Fastener",
  vent: "Service grille",
  drive: "Aft drive recess",
  socket: "Service socket",
  liner: "Cabin liner",
  floor: "Footwell",
  seat: "Pilot seat",
  head: "Head restraint",
  pad: "Upholstered bolster",
  panel: "Instrument panel",
  key: "Panel key",
  grip: "Control grip",
  yoke: "Control column",
  display: "Status indicator",
  lamp: "Cabin luminaire",
  cleat: "Deck runner",
  step: "Boarding foothold",
};
export type Role = keyof typeof roles;
/** Alloys, glazing and vinyl refer to actual shared stock in the SW pack. */
export const stocks = {
  hot: "alloy",
  hull: "alloy",
  edge: "alloy",
  joint: "alloy",
  metal: "alloy",
  cell: "alloy",
  conductor: "alloy",
  bezel: "alloy",
  glass: "lens",
  lining: "alloy",
  pad: "hand.vinyl",
  signal: "lens",
  light: "lens",
} as const;
export type Finish = keyof typeof stocks;
/** @param role - Stable structural class. @returns Its setting-qualified symbol. */
export const kind = (role: Role) => starKey("tie." + role);
/** @param coat - Surface family. @returns Appearance, not physical stock. */
export const paint = (coat: Finish) => starKey("tie.paint." + coat);
/** These are attachment contracts, not new game actions or actor commands. */
export const sockets = {
  board: "Dorsal boarding throat",
  sit: "Seated pelvis",
  see: "Pilot eye",
  land: "Array deck contact",
  hold: "Grip centre",
};
export const tieSymbols: readonly SymbolDefinition[] = [
  {
    id: tieDesign,
    kind: "design",
    label: "Imperial TIE Fighter",
    aliases: ["TIE/ln", "TIE/ln starfighter"],
    design: { type: fighter, edition: "v1" },
    settings,
  },
  {
    id: tieProvider,
    kind: "provider",
    label: "TIE/ln shell and flight deck",
    outputs: [fighter],
    settings,
  },
  ...(Object.keys(roles) as Role[]).map(
    (r): SymbolDefinition => ({ id: kind(r), kind: "type", label: "TIE " + roles[r], settings }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (s): SymbolDefinition => ({
      id: paint(s),
      kind: "value",
      label: "TIE " + s + " finish",
      settings,
    }),
  ),
  ...Object.entries(sockets).map(
    ([key, label]): SymbolDefinition => ({
      id: starKey("tie.port." + key),
      kind: "value",
      label,
      settings,
    }),
  ),
];

/** Exact owner of the rigid hatch leaf and parent of its moving trim. */
export const tieHatchLeaf = "lid";
