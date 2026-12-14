import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Only the inspection catalogue sees these symbols. Do not invalidate the saved pack digest. */
export const firesprayDesign = starKey("firespray-31-v1");
export const firesprayProvider = starKey("firespray31");
export const ports = {
  eye: starKey("firespray-port.eye"),
  seat: starKey("firespray-port.seat"),
  threshold: starKey("firespray-port.threshold"),
  hold: starKey("firespray-port.hold"),
  ladder: starKey("firespray-port.ladder"),
  upper: starKey("firespray-port.upper"),
  deck: starKey("hand.deckMount"),
  foot: starKey("firespray-port.foot"),
};
/** Name the physical instance independently of its paint, inspection angle or batch. */
const labels = {
  hull: "Pressure hull",
  cowl: "Spine shell",
  trim: "Metal edge",
  skin: "Replacement plate",
  skirt: "Skirt",
  seam: "Panel joint",
  hood: "Visor frame",
  pane: "Forward glass",
  hub: "Bearing",
  rim: "Lip",
  vent: "Vent",
  pipe: "Duct",
  panel: "Access cover",
  rib: "Rib",
  strut: "Pivot strut",
  arm: "Stabilizer arm",
  sail: "Stabilizer sheet",
  flange: "Stand-off",
  light: "Status lamp",
  jet: "Thruster housing",
  drive: "Drive aperture",
  foot: "Landing contact",
  hatch: "Hatch leaf",
  jamb: "Frame",
  step: "Tread",
  ramp: "Ramp",
  rail: "Handrail",
  floor: "Deck",
  wall: "Bulkhead",
  roof: "Overhead",
  drum: "Circular distributor",
  socket: "Transfer well",
  railLight: "Light bar",
  crate: "Cargo container",
  tie: "Cargo restraint",
  bench: "Service bench",
  locker: "Cabinet",
  drawer: "Drawer",
  pull: "Latch",
  grille: "Grille",
  ladder: "Ladder",
  rung: "Rung",
  brace: "Baffle",
  hinge: "Rotating socket",
  seat: "Seat",
  head: "Headrest",
  back: "Backrest",
  rest: "Armrest",
  stick: "Controller",
  console: "Console",
  bezel: "Bezel",
  display: "Instrument",
  key: "Key",
  pedestal: "Seat plinth",
};
export type Role = keyof typeof labels;
export const substances = {
  sage: "alloy",
  scarlet: "alloy",
  ivory: "alloy",
  sand: "alloy",
  metal: "alloy",
  shadow: "alloy",
  dark: "alloy",
  gold: "alloy",
  seat: "hand.vinyl",
  glass: "lens",
  amber: "lens",
  red: "lens",
  ice: "lens",
  drive: "lens",
};
export type Finish = keyof typeof substances;
/** @param role - Structural classification. @returns Type symbol. */
export const kind = (role: Role) => starKey("firespray." + role);
/** @param coat - Finish reference. @returns Appearance symbol. */
export const paint = (coat: Finish) => starKey("firespray-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("FiresprayPatrolCraft");
export const firespraySymbols: readonly SymbolDefinition[] = [
  { id: type, kind: "type", label: "Firespray patrol craft", settings },
  {
    id: firesprayDesign,
    kind: "design",
    label: "Slave I · Firespray-31",
    aliases: ["Slave 1", "Boba Fett's starship", "Slave I"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: firesprayProvider, kind: "provider", label: "Firespray-31", outputs: [type], settings },
  ...Object.entries(ports)
    .filter(([id]) => id !== "deck")
    .map(
      ([name, id]): SymbolDefinition => ({
        id,
        kind: "value",
        label: "Firespray mount · " + name,
        settings,
      }),
    ),
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "Firespray " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "Firespray " + coat,
      settings,
    }),
  ),
];
