import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";
import { symbol as hand, type Role as HandRole } from "../identity";

/** Independently addressable furniture, not five ways to decorate one room.
 * Names here are workshop nouns; they are not claimed as canon equipment codes. */
const names = {
  "bridge-console": "BridgeConsole",
  "bridge-terminal": "BridgeTerminal",
  "bridge-pendant": "BridgePendant",
  "bridge-seat": "OperatorSeat",
  "command-chair": "CommandChair",
} as const;
export type BridgeFittingKind = keyof typeof names;
export const bridgeFittingKinds = Object.keys(names) as BridgeFittingKind[];

/** All coating roles get individual swatches, but share the ship's physical
 * vocabulary. An illuminated diffuser is not automatically a scene light. */
export const substances = {
  frame: "alloy",
  edge: "alloy",
  skin: "enamel",
  gap: "enamel",
  pad: "vinyl",
  signal: "diffuser",
  face: "diffuser",
  amber: "diffuser",
} as const;
export type Finish = keyof typeof substances;
const groups = ["consoleBay", "display", "armPod", "endJoint", "headrest"] as const;
export type Role = HandRole | (typeof groups)[number];
/** @param path - Stable suffix of an enrolled symbol. Keep existing Hand
 * roles and substances; only the new occurrences and finishes need names. */
export function symbol(path: string) {
  if (path.startsWith("part.") && !groups.some((g) => path === "part." + g)) return hand(path);
  if (
    path === "staticProp" ||
    path === "deckMount" ||
    Object.values(substances).some((s) => s === path)
  )
    return hand(path);
  return parseSymbol("star-wars:bridgeFit." + path, "/bridgeFit");
}
/** @returns Declared construction type of a single prop. */
export const bridgeFittingType = (k: BridgeFittingKind) => symbol(names[k]);
/** @returns Executable provider for the corresponding construction. */
export const bridgeFittingProvider = (k: BridgeFittingKind) => symbol("make" + names[k]);
const settings = [parseSymbol("star-wars:galaxy", "/bridgeFit")];
/** Data only: reading the catalog cannot allocate a vertex buffer. */
export const bridgeFittingSymbols: readonly SymbolDefinition[] = [
  ...bridgeFittingKinds.flatMap((k): SymbolDefinition[] => [
    { kind: "type", id: bridgeFittingType(k), settings, label: names[k] },
    {
      kind: "provider",
      id: bridgeFittingProvider(k),
      settings,
      label: "Build " + names[k],
      outputs: [bridgeFittingType(k)],
    },
  ]),
  ...groups.map(
    (g): SymbolDefinition => ({
      kind: "type",
      id: symbol("part." + g),
      label: "Bridge " + g,
      settings,
    }),
  ),
  ...["ceilingMount", "railJoint", ...Object.keys(substances).map((k) => "finish." + k)].map(
    (s): SymbolDefinition => ({
      kind: "value",
      id: symbol(s),
      settings,
      label: "Bridge " + s,
    }),
  ),
];
