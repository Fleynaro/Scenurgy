import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Metadata is safe to load in the worker without importing any mesh code. */
export const key = (id: string) => parseSymbol("star-wars:templeHangar." + id, "/temple-hangar");
export const local = (id: string) => parseLocalId(id, "/temple-hangar");
const roles = [
  "room",
  "flightGate",
  "pendant",
  "roof",
  "brace",
  "trim",
  "floor",
  "aisle",
  "stripe",
  "plate",
  "pad",
  "berth",
  "bank",
  "panel",
  "vent",
  "fin",
  "indicator",
  "pilot",
  "light",
  "beam",
  "arch",
  "housing",
  "insert",
  "bezel",
  "crest",
  "socket",
  "door",
  "leaf",
  "tongue",
  "track",
  "edge",
  "threshold",
  "case",
  "handle",
  "latch",
  "boss",
  "bowl",
  "seal",
] as const;
export type Role = (typeof roles)[number];
export const stock = {
  wall: "alloy",
  deck: "alloy",
  inlay: "alloy",
  frame: "alloy",
  shadow: "alloy",
  steel: "alloy",
  guide: "alloy",
  chalk: "alloy",
  warm: "lens",
  light: "lens",
  beam: "haze",
} as const;
export type Paint = keyof typeof stock;
export const templeHangarSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({
      id: key("part." + r),
      kind: "type",
      label: "Jedi Temple Hangar " + r,
    }),
  ),
  ...[
    "static",
    "haze",
    "apertureSeat",
    "cargoSeat",
    "lampSeat",
    "berthSeat",
    "flightMouth",
    ...Object.keys(stock).map((p) => "finish." + p),
  ].map((r): SymbolDefinition => ({ id: key(r), kind: "value", label: "Jedi Temple Hangar " + r })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
