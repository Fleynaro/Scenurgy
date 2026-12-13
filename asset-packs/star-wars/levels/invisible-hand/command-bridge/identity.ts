import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** No geometry work on discovery. Every physical occurrence has its own
 * local address while shared substances retain the pack's existing IDs. */
export const local = (id: string) => parseLocalId(id, "/command-bridge");
export const key = (name: string) =>
  parseSymbol("star-wars:bridgeShell." + name, "/command-bridge");
const roles = [
  "room",
  "visor",
  "pane",
  "rail",
  "gasket",
  "sill",
  "mullion",
  "sensor",
  "seam",
  "lamp",
  "lens",
  "bulkhead",
  "jamb",
  "seal",
  "lockingDog",
  "door",
  "hinge",
  "shutter",
  "spindle",
  "cuff",
  "vent",
  "valve",
  "pylon",
  "panel",
  "socket",
  "manifold",
  "pipe",
  "return",
  "deck",
  "grille",
  "track",
  "slat",
  "plate",
  "roof",
  "rib",
  "boss",
  "fastener",
  "edge",
  "stiffener",
  "service",
  "recess",
  "channel",
  "handle",
] as const;
// This ordered list is deliberately separate: the original shell symbols
// participate in pinned, immutable editions of the Star Wars catalogue.
const gradeRoles = ["landing", "ramp", "tread", "riser"] as const;
export type Role = (typeof roles)[number] | (typeof gradeRoles)[number];
export const bridgeRampSymbols: readonly SymbolDefinition[] = gradeRoles.map(
  (s): SymbolDefinition => ({
    id: key("part." + s),
    kind: "type",
    label: "Command bridge " + s,
    settings: [parseSymbol("star-wars:galaxy", "")],
  }),
);
/** Surface identity is independent of hue. The hull has one transmissive
 * substance; a luminous grille does not itself transmit a ray. */
export const stock = {
  shell: "alloy",
  rib: "alloy",
  silver: "alloy",
  dark: "alloy",
  roof: "alloy",
  deck: "alloy",
  inlay: "alloy",
  groove: "alloy",
  beam: "lens",
  film: "lens",
  amber: "lens",
  glass: "glass",
} as const;
export type Finish = keyof typeof stock;
export const bridgeShellSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (s): SymbolDefinition => ({ id: key("part." + s), kind: "type", label: "Command bridge " + s }),
  ),
  ...[
    "resident",
    "rigid",
    "visor",
    "bulkhead",
    ...Object.keys(stock).map((s) => "finish." + s),
  ].map(
    (s): SymbolDefinition => ({
      id: key(s),
      kind: "value",
      label: "Command bridge " + s,
    }),
  ),
].map((d) => ({ ...d, settings: [parseSymbol("star-wars:galaxy", "")] }));
/** Guard closed profiles against missing vertices without using non-null assertions. */
export function need<T>(value: T | undefined): T {
  if (value === undefined) throw RangeError("Missing bridge landmark");
  return value;
}
