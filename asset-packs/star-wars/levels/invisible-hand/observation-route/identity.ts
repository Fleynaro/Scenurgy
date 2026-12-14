import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** The route adds an assembly reason, not an executable building provider. */
export const routeReason = parseSymbol("star-wars:handRoute.fixed", "/observation-route");
export const observationRouteSymbols: readonly SymbolDefinition[] = [
  {
    id: routeReason,
    kind: "value",
    label: "Fixed Invisible Hand observation route",
    settings: [parseSymbol("star-wars:galaxy", "")],
  },
];
