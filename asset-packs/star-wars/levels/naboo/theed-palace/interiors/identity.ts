import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** The catalog can import these definitions without allocating any texture or mesh. */
export const key = (k: string) => parseSymbol("star-wars:interior." + k, "");
export const roomId = (k: string) => parseLocalId(k, "/palace-interiors");
export const finishes = {
  field: "stone",
  vein: "marble",
  edge: "limestone",
  dark: "marble",
  gold: "brass",
  base: "marble",
  tile: "basalt",
  door: "alloy",
  lamp: "lens",
  glazing: "glass",
  vault: "plaster",
} as const;
export type Finish = keyof typeof finishes;
const roles = [
  "shell",
  "wall",
  "joint",
  "arch",
  "spandrel",
  "clerestory",
  "glass",
  "mullion",
  "sill",
  "band",
  "panel",
  "cornice",
  "column",
  "pilaster",
  "plinth",
  "astragal",
  "capital",
  "drum",
  "bolt",
  "lintel",
  "door",
  "signal",
  "floor",
  "medallion",
  "tile",
  "inlay",
  "roof",
  "vault",
  "springer",
  "rib",
  "flight",
  "step",
  "riser",
  "landing",
  "handrail",
  "baluster",
  "post",
  "cheek",
  "mouth",
] as const;
export type Role = (typeof roles)[number];
/** Semantic part types, optical coats, physical substrates and versioned joint
 * profiles are not interchangeable, even when they share one colour. */
export const palaceInteriorSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({ id: key("part." + r), kind: "type", label: "Palace " + r }),
  ),
  ...[
    "fixed",
    "bayJoin",
    "stairJoin",
    "resident",
    ...Object.keys(finishes).map((k) => "finish." + k),
    ...new Set(Object.values(finishes).map((k) => "substance." + k)),
  ].map((k): SymbolDefinition => ({ id: key(k), kind: "value", label: "Palace " + k })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
