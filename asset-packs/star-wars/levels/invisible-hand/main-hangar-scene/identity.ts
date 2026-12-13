import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

export const hangarSceneReason = parseSymbol(
  "star-wars:mainHangarScene.fixed",
  "/main-hangar-scene",
);
/** A Models composition owns no executable asset operation of its own. */
export const mainHangarSceneSymbols: readonly SymbolDefinition[] = [
  {
    id: hangarSceneReason,
    kind: "value",
    label: "Fixed ship-local hangar assembly",
    settings: [parseSymbol("star-wars:galaxy", "")],
  },
];
