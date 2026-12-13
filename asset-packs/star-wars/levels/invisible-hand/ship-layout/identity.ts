import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** A fixed assembly of existing providers is not a new World operation. */
export const shipLayoutReason = parseSymbol("star-wars:handLayout.fixed", "/ship-layout");
export const shipLayoutSymbols: readonly SymbolDefinition[] = [
  {
    id: shipLayoutReason,
    kind: "value",
    label: "Fixed Invisible Hand two-deck interior",
    settings: [parseSymbol("star-wars:galaxy", "")],
  },
];
