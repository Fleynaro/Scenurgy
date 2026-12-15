import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** The installed Starfighter type already exists. Only opt-in inspection
 * manifests add this design; no changes to a previously pinned world. */
export const triDesign = starKey("droid-tri-fighter-v1"),
  triProvider = starKey("droidTriFighter");
export const spokes = ["dorsal", "starboard", "port"] as const;
export type Spoke = (typeof spokes)[number];
const labels = {
  core: "Droid brain casing",
  collar: "Orbital bearing",
  hoop: "Gyro frame",
  fairing: "Face cowling",
  socket: "Eye surround",
  lens: "Optical lens",
  boss: "Side hub",
  axle: "Central spindle",
  cut: "Recessed joint",
  comb: "Accordion bridge",
  web: "Internal arch",
  plate: "Swept wing shell",
  blade: "Raised tip fairing",
  lip: "Rolled wing edge",
  panel: "Livery panel",
  chevron: "Chevron",
  crest: "Hexagonal roundel",
  stud: "Panel rivet",
  tube: "Fluted trim",
  pin: "Pulse spire",
  end: "Light aperture",
  drive: "Drive housing",
  hood: "Scalloped exhaust cowl",
  spine: "Engine stabilizer",
  fan: "Turbine vane",
  lamp: "Drive emitter",
  trunk: "Stern truss",
};
export type Role = keyof typeof labels;
export const stocks = {
  armour: "alloy",
  fascia: "alloy",
  rim: "alloy",
  joint: "alloy",
  pale: "alloy",
  trim: "alloy",
  iron: "alloy",
  copper: "alloy",
  eye: "lens",
  star: "lens",
  glow: "lens",
  ring: "lens",
} as const;
export type Finish = keyof typeof stocks;
/** @param r - Semantic role, not a material. @returns Qualified part type. */
export const kind = (r: Role) => starKey("tri." + r);
/** @param f - Persisted swatch. @returns Qualified appearance token. */
export const paint = (f: Finish) => starKey("tri-coat." + f);
const settings = [starKey("galaxy")],
  type = starKey("Starfighter");
export const triSymbols: readonly SymbolDefinition[] = [
  {
    id: triDesign,
    kind: "design",
    label: "Droid Tri-Fighter",
    aliases: ["Droid Tri Fighter", "Tri-fighter", "Separatist tri-fighter"],
    design: { type, edition: "v1" },
    settings,
  },
  { id: triProvider, kind: "provider", label: "Droid Tri-Fighter", outputs: [type], settings },
  ...(Object.keys(labels) as Role[]).map(
    (r): SymbolDefinition => ({
      id: kind(r),
      label: "Tri-fighter " + labels[r],
      kind: "type",
      settings,
    }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (f): SymbolDefinition => ({ id: paint(f), label: "Tri-fighter " + f, kind: "value", settings }),
  ),
];
