import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";
import { symbol } from "../identity";
export const kind = "walk-in-console";
export const walkInConsoleType = symbol("WalkInWingConsole");
export const walkInConsoleProvider = symbol("makeWalkInWingConsole");
const settings = [parseSymbol("star-wars:galaxy", "/hand")];
/** The earlier drum remains addressable by its original provider and digest.
 * Reuse its material and pickup vocabulary, never its solid central proxy. */
export const walkInConsoleSymbols: readonly SymbolDefinition[] = [
  { id: walkInConsoleType, kind: "type", label: "Walk-in wing console", settings },
  {
    id: walkInConsoleProvider,
    kind: "provider",
    label: "Make walk-in wing console",
    outputs: [walkInConsoleType],
    settings,
  },
];
