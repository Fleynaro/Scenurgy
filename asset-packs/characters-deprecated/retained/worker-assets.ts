import type { SymbolDefinition } from "@scenurgy/contracts";
import { bodyTypes } from "./body/parameters";
import { headTypes } from "./head/parameters";
import { finish, substrates } from "./materials";
import { key, operation, outputType } from "./parameters";

/** Single setting-independent human type. Body parts and physical stock
 * are separate from the appearance selected by any particular recipe. */
export const charactersManifest = {
  schemaVersion: 1,
  namespace: "characters",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: outputType, kind: "type", label: "Human", aliases: ["human", "person"] },
    { id: operation, kind: "provider", label: "Parametric adult", outputs: [outputType] },
    ...Array.from(
      new Set([...bodyTypes, ...headTypes]),
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(
      new Set([...Object.values(substrates), "leather", "ground", "wrist", "articulated"]),
      (label): SymbolDefinition => ({ id: key(label), kind: "value", label }),
    ),
    ...Object.keys(substrates).map(
      (label): SymbolDefinition => ({
        id: finish(label),
        kind: "value",
        label: "Human finish " + label,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
