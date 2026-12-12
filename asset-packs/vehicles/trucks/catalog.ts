import type { SymbolDefinition } from "@scenurgy/contracts";
import { bodyTypes } from "./bodies/controls";
import { cabTypes } from "./cab/controls";
import { chassisTypes } from "./chassis/controls";
import { finishID, substance } from "./materials";
import type { Paint } from "./materials";
import { design, key, operation } from "./parameters";

// Keep the vocabulary free of wheel and chassis implementation imports.
const jointTypes = [
  "FifthWheel",
  "Coupler",
  "Kingpin",
  "Drawbar",
  "SafetyChain",
  "LandingGear",
  "LandingFoot",
  "SkidPlate",
  "HitchPin",
] as const;

// These are ordinary component types of one object. Discovering a truck must
// never require registering its gallery examples as separately named assets.
// Set preserves declaration order and interns types shared by assemblies.
const components = new Set([...bodyTypes, ...cabTypes, ...chassisTypes, ...jointTypes, "Trailer"]);
const values = new Set<string>([
  ...Object.values(substance),
  "roadContact",
  "fifthWheel",
  "towEye",
  "bodyMount",
  "cabMount",
  "rigidBodywork",
]);
const type = key("Truck");

/** Single unscoped edition. Appearance roles are independent of the selected
 * RGB values. A custom paint cannot alter the catalog or provider identity. */
export const trucksManifest = {
  schemaVersion: 1,
  namespace: "trucks",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: type, kind: "type", label: "Truck", aliases: ["truck", "lorry"] },
    {
      id: design,
      kind: "design",
      label: "Modular freight vehicle",
      design: { type, edition: "v1" },
    },
    { id: operation, kind: "provider", label: "Configurable truck", outputs: [type] },
    ...Array.from(
      components,
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...(Object.keys(substance) as Paint[]).map(
      (role): SymbolDefinition => ({
        id: finishID(role),
        kind: "value",
        label: "Truck finish " + role,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
