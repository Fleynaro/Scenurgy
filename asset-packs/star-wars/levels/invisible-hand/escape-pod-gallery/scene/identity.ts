import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

export const escapePodRouteReason = parseSymbol(
  "star-wars:escapePodRoute.fixed",
  "/invisible-hand/escape-pod-route",
);

export const escapePodRouteSymbols: readonly SymbolDefinition[] = [
  {
    id: escapePodRouteReason,
    kind: "value",
    settings: [parseSymbol("star-wars:galaxy", "")],
    label: "Fixed ship-local escape pod access route",
  },
];
