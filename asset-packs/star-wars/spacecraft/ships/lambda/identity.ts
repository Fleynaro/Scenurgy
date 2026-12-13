import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Only the inspection catalogue sees these symbols. Do not invalidate the saved pack digest. */
export const lambdaDesign = starKey("lambda-t4a-v1");
export const lambdaProvider = starKey("lambdaT4a");
export const ports = {
  eye: starKey("lambda-port.eye"),
  seat: starKey("lambda-port.seat"),
  threshold: starKey("lambda-port.threshold"),
  hold: starKey("lambda-port.hold"),
  copilot: starKey("lambda-port.copilot"),
  hatch: starKey("lambda-port.hatch"),
  left: starKey("lambda-port.left"),
  right: starKey("lambda-port.right"),
  deck: starKey("hand.deckMount"),
  foot: starKey("lambda-port.foot"),
};
/** Name the physical instance independently of its paint, inspection angle or batch. */
const labels = {
  hull: "Pressure hull",
  prow: "Forward cowling",
  trim: "Metal edge",
  skin: "Replaceable plate",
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
  socket: "Landing well",
  brace: "Diagonal stay",
  wall: "Bulkhead",
  roof: "Overhead",
  hatchCover: "Floor hatch",
  cargo: "Cargo lid",
  locker: "Equipment cabinet",
  pull: "Latch",
  grille: "Grille",
  hinge: "Rotating socket",
  fin: "Vertical stabilizer",
  wing: "Folding airfoil",
  pod: "Side fairing",
  refresher: "Refresher door",
  buckle: "Seat restraint",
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
  grey: "alloy",
  primer: "alloy",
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
export const kind = (role: Role) => starKey("lambda." + role);
/** @param coat - Finish reference. @returns Appearance symbol. */
export const paint = (coat: Finish) => starKey("lambda-coat." + coat);
const settings = [starKey("galaxy")],
  type = starKey("LambdaShuttle");
export const lambdaSymbols: readonly SymbolDefinition[] = [
  { id: type, kind: "type", label: "Lambda-class shuttle", settings },
  {
    id: lambdaDesign,
    kind: "design",
    label: "Lambda-class T-4a Shuttle",
    aliases: ["T-4a", "Lambda Shuttle", "Imperial shuttle"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: lambdaProvider, kind: "provider", label: "Lambda T-4a", outputs: [type], settings },
  ...Object.entries(ports)
    .filter(([id]) => id !== "deck")
    .map(
      ([name, id]): SymbolDefinition => ({
        id,
        kind: "value",
        label: "Lambda mount · " + name,
        settings,
      }),
    ),
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      kind: "type",
      label: "Lambda " + labels[role],
      settings,
    }),
  ),
  ...(Object.keys(substances) as Finish[]).map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "Lambda " + coat,
      settings,
    }),
  ),
];
