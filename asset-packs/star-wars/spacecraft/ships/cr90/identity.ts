import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";
/** An opt-in catalogue extension, not a change to saved World editions. */
export const cr90Design = starKey("cr90-v1"),
  cr90Provider = starKey("cr90Corvette");
export const ringContract = starKey("cr90.serviceRing");
const settings = [starKey("galaxy")],
  type = starKey("Corvette");
const labels = {
  hull: "Pressure drum",
  neck: "Waisted neck",
  bridge: "Hammerhead cheek",
  nose: "Command face",
  glass: "Command visor",
  brow: "Window reveal",
  cap: "Recessed end cap",
  boss: "Access blister",
  band: "Fleet stripe",
  cover: "Access panel",
  trunk: "Dorsal trunk",
  belt: "Equipment slot",
  feed: "Service line",
  deck: "Sponson",
  fin: "Stabilizer",
  pod: "Escape pod",
  socket: "Pod socket",
  drum: "Instrument well",
  dome: "Dome",
  rod: "External detail",
  dock: "Docking cylinder",
  lip: "Flanged rim",
  hatch: "Dock seal",
  tower: "Aerial platform",
  dish: "Communications reflector",
  stay: "Support arm",
  plate: "Replacement sheet",
  grate: "Cooling grille",
  spar: "Crossmember",
  arm: "Drive yoke",
  engine: "Engine case",
  valve: "Service coupling",
  vent: "Ventilation fan",
  shroud: "Fluted cowl",
  throat: "Annular nozzle",
  light: "Luminous aperture",
};
export type Role = keyof typeof labels;
export const stocks = {
  hull: "alloy",
  cover: "alloy",
  trim: "alloy",
  iron: "alloy",
  seam: "alloy",
  accent: "alloy",
  glass: "lens",
  glow: "lens",
  corona: "lens",
  lamp: "lens",
};
export type Finish = keyof typeof stocks;
/** @param role - Construction function. @returns Independent semantic class. */
export const kind = (role: Role) => starKey("cr90." + role);
/** @param coat - Repaintable finish channel. @returns Stable slot binding. */
export const paint = (coat: Finish) => starKey("cr90-coat." + coat);
export const cr90Symbols: readonly SymbolDefinition[] = [
  { id: type, kind: "type", label: "Corvette", settings },
  { id: ringContract, kind: "value", label: "Corvette external collar", settings },
  {
    id: cr90Design,
    kind: "design",
    label: "CR90 corvette",
    design: { type, edition: "v1" },
    aliases: ["Tantive IV", "CR90", "Corellian Corvette", "Rebel blockade runner"],
    settings,
  },
  { id: cr90Provider, kind: "provider", label: "CR90 shipyard", outputs: [type], settings },
  ...(Object.keys(labels) as Role[]).map(
    (r): SymbolDefinition => ({ id: kind(r), label: "CR90 " + labels[r], kind: "type", settings }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (key): SymbolDefinition => ({
      id: paint(key),
      label: "CR90 finish " + key,
      kind: "value",
      settings,
    }),
  ),
];
