import { infoTypes } from "./information-controls";
import type { SymbolDefinition } from "@scenurgy/contracts";
import { endTypes } from "./ends/controls";
import { sideTypes } from "./sides/controls";
import { interiorTypes } from "./interior/controls";
import { roofTypes } from "./roof";
import { finishID, substance } from "./materials";
import type { Paint } from "./materials";
import { design, key, operation } from "./parameters";

// Parts are occurrences in a single sealed vehicle. Shared swatches
// and identical component names have exactly one definition.
const components = new Set([
  ...endTypes,
  ...sideTypes,
  ...infoTypes,
  ...interiorTypes,
  ...roofTypes,
  "BusSection",
  "Underframe",
  "FrameRail",
  "Axle",
  "Suspension",
  "Wheel",
  "WheelNut",
  "WheelLiner",
  "WheelRim",
  "WheelHub",
  "HubCap",
  "Tyre",
  "TyreTread",
  "BrakeCaliper",
  "BrakeDrum",
  "BrakeDisc",
  "Mudflap",
  "Exhaust",
  "Articulation",
  "CouplingPin",
  "Gangway",
  "BellowsLiner",
  "BellowsFold",
]);
const values = new Set<string>([
  ...Object.values(substance),
  "seat",
  "driver",
  "entry",
  "aisle",
  "pivot",
  "roadContact",
  "rigidBodywork",
]);
const type = key("Bus");

/** Single unscoped edition. Appearance roles are independent of the selected
 * RGB values. A custom paint cannot alter the catalog or provider identity. */
export const busesManifest = {
  schemaVersion: 1,
  namespace: "buses",
  version: "1.0.0",
  dependencies: [],
  symbols: [
    { id: type, kind: "type", label: "Bus", aliases: ["bus", "coach", "minibus", "trolleybus"] },
    {
      id: design,
      kind: "design",
      label: "Modular passenger vehicle",
      design: { type, edition: "v1" },
    },
    { id: operation, kind: "provider", label: "Configurable bus", outputs: [type] },
    ...Array.from(
      components,
      (label): SymbolDefinition => ({ id: key(label), kind: "type", label }),
    ),
    ...Array.from(values, (label): SymbolDefinition => ({ id: key(label), kind: "value", label })),
    ...(Object.keys(substance) as Paint[]).map(
      (role): SymbolDefinition => ({
        id: finishID(role),
        kind: "value",
        label: "Bus finish " + role,
      }),
    ),
  ] satisfies readonly SymbolDefinition[],
} as const;
