import type { AssetProviderPack } from "@scenurgy/asset-sdk";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { bodyTypes } from "./body-types";
import { cabinTypes } from "./cabin-types";
import { fasciaTypes } from "./fascia-types";
import { wheelTypes } from "./wheel-types";
import { finishID, substance } from "./materials";
import type { Paint } from "./materials";
import { design, key, operation } from "./parameters";

// These are ordinary component types of one object. Discovering a car must
// never require registering its gallery examples as separately named assets.
// Set preserves declaration order and interns types shared by assemblies.
const components = new Set([...bodyTypes, ...cabinTypes, ...fasciaTypes, ...wheelTypes]);
const values = new Set<string>([...Object.values(substance), "roadContact", "rigidBodywork"]);
const type = key("Car");

/** Single unscoped edition. Appearance roles are independent of the selected
 * RGB values. A custom paint cannot alter the catalog or provider identity. */
export const automobilesManifest = {
  schemaVersion: 1,
  namespace: "automobiles",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: type, kind: "type", label: "Car", aliases: ["car", "automobile"] },
    { id: design, kind: "design", label: "Modern road car", design: { type, edition: "v1" } },
    { id: operation, kind: "provider", label: "Configurable road car", outputs: [type] },
    ...Array.from(
      components,
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...(Object.keys(substance) as Paint[]).map(
      (role): SymbolDefinition => ({
        id: finishID(role),
        kind: "value",
        label: "Car finish " + role,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;

/** Load the provider implementation only for a matching worker installation. */
export default {
  current: {
    manifest: automobilesManifest,
    link: async (pin) => [(await import("./index")).linkAutomobile(pin)],
  },
} satisfies AssetProviderPack;
