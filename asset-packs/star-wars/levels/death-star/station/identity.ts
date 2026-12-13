import { parseSymbol, parseLocalId, type SymbolDefinition } from "@scenurgy/contracts";

/** Local keys are occurrence scoped by LevelAssembly, not by display title. */
export const local = (name: string) => parseLocalId(name, "/station");
export const key = (name: string) => parseSymbol("star-wars:station." + name, "/station");
const roles = [
  "shell",
  "deck",
  "wall",
  "rail",
  "plate",
  "grille",
  "light",
  "frame",
  "pipe",
  "hatch",
  "console",
  "switch",
  "lens",
  "glass",
  "panel",
  "screen",
  "tread",
  "lift",
  "table",
  "seat",
  "post",
  "trim",
] as const;
export type Role = (typeof roles)[number];
/** Optical response is independent of the substance: enamel is a dielectric
 * coating on alloy; a transparent pane and an LED may both use lens stock. */
export const substrates = {
  wall: "alloy",
  deck: "alloy",
  alloy: "alloy",
  ink: "alloy",
  frame: "alloy",
  lamp: "lens",
  warm: "lens",
  blue: "lens",
  accent: "lens",
  glass: "lens",
  jade: "lens",
  mist: "lens",
  white: "alloy",
} as const;
export type Coat = keyof typeof substrates;
export const stationSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({ id: key("part." + r), kind: "type", label: "Station " + r }),
  ),
  ...[
    "resident",
    "rigid",
    "beam",
    "window",
    "cradle",
    "halo",
    ...Object.keys(substrates).map((m) => "finish." + m),
  ].map((name): SymbolDefinition => ({ id: key(name), kind: "value", label: "Station " + name })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
