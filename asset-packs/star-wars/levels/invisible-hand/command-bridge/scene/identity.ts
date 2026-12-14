import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

export const commandBridgeReason = parseSymbol(
  "star-wars:commandBridgeScene.fixed",
  "/command-bridge",
);

/** The coordinator instantiates kit components; it is not itself a worker provider. */
export const commandBridgeSceneSymbols: readonly SymbolDefinition[] = [
  {
    id: commandBridgeReason,
    kind: "value",
    settings: [parseSymbol("star-wars:galaxy", "")],
    label: "Fixed ship-local command bridge",
  },
];
