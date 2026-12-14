import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** New Models edition: a sibling of the other capital ships, not a renamed Venator. */
export const lucrehulkDesign = starKey("lucrehulk-v1");
export const lucrehulkProvider = starKey("lucrehulkBattleship");
const cruiser = starKey("Cruiser"),
  settings = [starKey("galaxy")];
/** Geometric role, separate from per-occurrence location, coating and material. */
const labels = {
  body: "Ring shell",
  deck: "Sloped belt plate",
  liner: "Inner gallery wall",
  groove: "Expansion joint",
  patch: "Replacement tile",
  rib: "Gallery crossframe",
  cabinet: "Service panel",
  window: "Lighted viewport row",
  band: "Fleet pigment arc",
  bar: "Radial marking",
  badge: "Hexagonal roundel",
  dish: "Communications reflector",
  yoke: "Receiver bracket",
  lip: "Docking collar",
  shoe: "Landing skid",
  leg: "Upper landing strut",
  knee: "Knee pin",
  toe: "Ankle pivot",
  shin: "Lower landing linkage",
  servo: "Lift actuator",
  flap: "Curved leg fairing",
  hinge: "Fairing hinge",
  well: "Gear pocket",
  claw: "Berthing claw",
  joint: "Hinge housing",
  duct: "Curved docking trunk",
  lock: "Docking post",
  bay: "Hangar threshold",
  door: "Back bulkhead",
  rail: "Guide stripe",
  floor: "Hangar deck",
  wall: "Bay wall",
  light: "Deck fixtures",
  roof: "Hangar overhead",
  track: "Overhead girder",
  aft: "Engine room",
  spire: "Transmission tower",
  aerial: "Antenna",
  arm: "Retractable docking spar",
  core: "Spherical core ship",
  neck: "Command neck",
  mast: "Bridge tower",
  bridge: "Command saucer",
  wing: "Bridge aerial",
  engine: "Drive casing",
  vanes: "Cooling fins",
  lens: "Engine disk",
};
export type Role = keyof typeof labels;
export const stocks = {
  shell: "alloy",
  light: "alloy",
  plate: "alloy",
  rim: "alloy",
  nickel: "alloy",
  joint: "alloy",
  graphite: "alloy",
  recess: "alloy",
  band: "alloy",
  mark: "alloy",
  badge: "alloy",
  deck: "alloy",
  cyan: "lens",
  warm: "lens",
  glow: "lens",
};
export type Finish = keyof typeof stocks;
/** @param role - Functional name. @returns Independent of the livery. */
export const kind = (role: Role) => starKey("lucrehulk." + role);
/** @param coat - Stable paint channel. @returns Its binding, not a colour value. */
export const paint = (coat: Finish) => starKey("lucrehulk-coat." + coat);
export const ports = {
  coupler: starKey("lucrehulk.coupler"),
  landing: starKey("lucrehulk.foot"),
  apron: starKey("lucrehulk.apron"),
};
export const lucrehulkSymbols: readonly SymbolDefinition[] = [
  {
    id: lucrehulkDesign,
    kind: "design",
    label: "Lucrehulk-class battleship",
    design: { type: cruiser, edition: "v1" },
    aliases: ["Lucrehulk", "Trade Federation Battleship", "Core Ship"],
    settings,
  },
  {
    id: lucrehulkProvider,
    kind: "provider",
    label: "Lucrehulk battleship",
    outputs: [cruiser],
    settings,
  },
  ...Object.values(ports).map(
    (id): SymbolDefinition => ({ id, kind: "value", label: id, settings }),
  ),
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      label: "Lucrehulk " + labels[role],
      kind: "type",
      settings,
    }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (key): SymbolDefinition => ({
      id: paint(key),
      label: "Lucrehulk finish " + key,
      kind: "value",
      settings,
    }),
  ),
];
