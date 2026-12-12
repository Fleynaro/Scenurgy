import type { SymbolDefinition } from "@scenurgy/contracts";
import { types as body } from "./fuselage/controls";
import { types as foils } from "./foils/controls";
import { types as power } from "./power/controls";
import { finishID } from "./materials";
import { substance, type Paint } from "./surface";
import { design, key, operation } from "./parameters";

// Only the wire vocabulary is eager. The manifest does not import a
// fabricator, browser, preset or procedural mesh at application startup.
const components = new Set([
  ...body,
  ...foils,
  ...power,
  "Tyre",
  "WheelRim",
  "BrakeVents",
  "WheelSpat",
  "GearDoor",
  "LandingStrut",
  "DragBrace",
  "TaxiLight",
  "WheelTruck",
  "WheelAxle",
  "Pontoon",
  "LandingSkid",
  "LandingBrace",
]);
const values = new Set<string>([
  ...Object.values(substance),
  "hinge",
  "mount",
  "slide",
  "entry",
  "support",
  "cabinFloor",
  "rigidAirframe",
]);
const type = key("Aircraft");

/** Single unscoped edition. Appearance roles are independent of the selected
 * RGB values. A custom paint cannot alter the catalog or provider identity. */
export const aircraftManifest = {
  schemaVersion: 1,
  namespace: "aircraft",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: type, kind: "type", label: "Aircraft", aliases: ["aircraft", "airplane", "helicopter"] },
    {
      id: design,
      kind: "design",
      label: "Civil airframe",
      design: { type, edition: "v1" },
    },
    { id: operation, kind: "provider", label: "Configurable civil aircraft", outputs: [type] },
    ...Array.from(
      components,
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...(Object.keys(substance) as Paint[]).map(
      (role): SymbolDefinition => ({
        id: finishID(role),
        kind: "value",
        label: "Aircraft finish " + role,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
