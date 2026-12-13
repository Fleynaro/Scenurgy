import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Keep the original material, optical and part vocabulary from turbolifts.
 * This installation adds only a distinct structural reason to the catalog:
 * it is fixed along the full separation between the two connected decks. */
export const expressFixed = parseSymbol("star-wars:turbolift.fixedRiser", "/turbolift-shaft");
export const expressTurboliftSymbols: readonly SymbolDefinition[] = [
  {
    id: expressFixed,
    kind: "value",
    label: "Turbolift well fixed between decks",
    settings: [parseSymbol("star-wars:galaxy", "")],
  },
];
