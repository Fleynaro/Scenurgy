import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** ID space is owned by the architecture, shared by sibling providers via
 * the published mating contract. No geometry is evaluated on catalog load. */
export const key = (name: string) => parseSymbol("star-wars:main." + name, "/main-hangar");
export const local = (id: string) => parseLocalId(id, "/main-hangar");
export const roles = [
  "shell",
  "side",
  "bay",
  "skirt",
  "fascia",
  "band",
  "post",
  "fillet",
  "fastener",
  "latch",
  "service",
  "duct",
  "well",
  "hose",
  "socket",
  "grille",
  "vent",
  "panel",
  "plate",
  "bezel",
  "hatch",
  "leaf",
  "seal",
  "threshold",
  "indicator",
  "housing",
  "lens",
  "trim",
  "jamb",
  "header",
  "light",
  "slat",
  "rail",
  "beam",
  "stiffener",
  "soffit",
  "roof",
  "track",
  "seat",
  "terminal",
  "field",
  "shutter",
  "apron",
  "brace",
] as const;
export type Role = (typeof roles)[number];
export const stock = {
  wall: "alloy",
  jade: "alloy",
  rim: "alloy",
  steel: "alloy",
  white: "alloy",
  ink: "alloy",
  cut: "alloy",
  rail: "alloy",
  brass: "alloy",
  warm: "lens",
  cool: "lens",
  guide: "lens",
  pilot: "lens",
  field: "field",
  haze: "field",
} as const;
export type Coating = keyof typeof stock;
export const mainHangarSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({ id: key("part." + r), kind: "type", label: "Main hangar " + r }),
  ),
  ...[
    "resident",
    "rigid",
    "deck-seat",
    "crane-seat",
    "wall-seat",
    "flight-mouth",
    "gate-seat",
    "bay-seat",
    "truss-seat",
    "field",
    ...Object.keys(stock).map((m) => "finish." + m),
  ].map((m): SymbolDefinition => ({ id: key(m), kind: "value", label: "Main hangar " + m })),
].map((d) => ({ ...d, settings: [parseSymbol("star-wars:galaxy", "")] }));
/** The face emitter expects an already admitted topology. Abort locally
 * rather than propagating a missing bend index into an entire draw. */
export function need<T>(v: T | undefined): T {
  if (v === undefined) throw RangeError("Missing main hangar feature");
  return v;
}
