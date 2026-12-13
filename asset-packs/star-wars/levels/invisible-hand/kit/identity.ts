import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Stable vocabulary. No builder import on the worker catalog path. */
export const sym = (name: string) => parseSymbol("star-wars:observation." + name, "");
export const local = (id: string) => parseLocalId(id, "/observation/deck");
export const mountsOn = parseSymbol("star-wars:hand.deckMount", "");
export const finishes = {
  plate: "alloy",
  brushed: "alloy",
  seam: "rubber",
  frame: "alloy",
  rail: "alloy",
  inset: "alloy",
  ochre: "ceramic",
  blue: "diffuser",
  white: "diffuser",
  marker: "diffuser",
} as const;
export type Paint = keyof typeof finishes;
const features = [
  "deck",
  "plate",
  "field",
  "border",
  "tread",
  "terrace",
  "riser",
  "handrail",
  "upright",
  "ribbon",
  "light",
  "backplate",
  "track",
  "turntable",
  "basin",
  "lift",
  "puck",
  "dais",
  "ramp",
  "seatRing",
  "join",
  "splice",
  "threshold",
  "lampBank",
  "insert",
  "grille",
  "stringer",
] as const;
export type Feature = (typeof features)[number];
export const observationDeckSymbols: readonly SymbolDefinition[] = [
  ...features.map(
    (f): SymbolDefinition => ({
      id: sym("part." + f),
      kind: "type",
      label: "Observation deck " + f,
    }),
  ),
  ...[
    "rigid",
    "threshold",
    "flight",
    "rest",
    ...new Set(Object.values(finishes).map((s) => "substance." + s)),
    ...Object.keys(finishes).map((f) => "finish." + f),
  ].map((k): SymbolDefinition => ({ id: sym(k), kind: "value", label: "Observation deck " + k })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
