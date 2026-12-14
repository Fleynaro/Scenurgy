import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";
/** Lightweight declarations for pack discovery. The hull and independent
 * equipment providers already publish the two shared joint contracts. */
export const sym = (name: string) => parseSymbol("star-wars:apron." + name, "");
export const local = (name: string) => parseLocalId(name, "/main-hangar-deck");
export const fit = parseSymbol("star-wars:main.deck-seat", "");
export const berth = parseSymbol("star-wars:hand.deckMount", "");
export const paints = {
  slate: "alloy",
  grout: "polymer",
  light: "alloy",
  amber: "enamel",
  ivory: "enamel",
  ink: "rubber",
  sand: "enamel",
  ring: "enamel",
} as const;
export type Paint = keyof typeof paints;
const roles = [
  "deck",
  "tile",
  "frame",
  "panel",
  "stripe",
  "trim",
  "stop",
  "datum",
  "pad",
  "apron",
  "align",
  "meander",
  "inlay",
  "mat",
  "border",
  "track",
  "insert",
  "hub",
  "line",
  "bay",
] as const;
export type Role = (typeof roles)[number];
export const hangarDeckSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({ id: sym("part." + r), kind: "type", label: "Flight deck " + r }),
  ),
  ...[
    "fixed",
    "tileEnd",
    "bearing",
    ...Object.keys(paints).map((k) => "coat." + k),
    ...new Set(Object.values(paints).map((k) => "substance." + k)),
  ].map((n): SymbolDefinition => ({ id: sym(n), kind: "value", label: "Flight deck " + n })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
