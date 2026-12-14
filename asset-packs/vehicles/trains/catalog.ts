import type { SymbolDefinition } from "@scenurgy/contracts";
import { powerTypes } from "./power/controls";
import { passengerTypes } from "./passenger/controls";
import { freightTypes } from "./freight/controls";
import { finishID, substance, type Paint } from "./materials";
import { design, key, kinds, operation } from "./parameters";
import { runningTypes } from "./running-gear";
import { jointTypes } from "./connections";
const type = key("Train");
const components = new Set([
  ...kinds.map((k) => "Stock-" + k),
  ...powerTypes,
  ...passengerTypes,
  ...freightTypes,
  ...runningTypes,
  ...jointTypes,
]);
const values = new Set([
  ...Object.values(substance),
  "guideContact",
  "railContact",
  "seat",
  "entry",
  "mount",
  "coupling",
  "rigidStock",
]);
/** The transport family has its own pin. Preset data never enters it. */
export const trainsManifest = {
  schemaVersion: 1,
  namespace: "trains",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: type, kind: "type", label: "Train", aliases: ["train", "rail vehicle"] },
    { id: design, kind: "design", label: "Modular rolling stock", design: { type, edition: "v1" } },
    { id: operation, kind: "provider", label: "Rail vehicle in a consist", outputs: [type] },
    ...Array.from(
      components,
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...(Object.keys(substance) as Paint[]).map(
      (role): SymbolDefinition => ({
        id: finishID(role),
        kind: "value",
        label: "Rail finish " + role,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
