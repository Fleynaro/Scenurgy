import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** No geometry or runtime state on the catalog path. Alloy, lens and the
 * Levels surface contract are registered already; reference, don't alias. */
export const sym = (s: string) => parseSymbol("star-wars:transfer." + s, "");
export const local = (s: string) => parseLocalId(s, "/transfer");
export const substances = {
  shadow: "alloy",
  lining: "alloy",
  frame: "alloy",
  edge: "alloy",
  piston: "alloy",
  gold: "alloy",
  deck: "alloy",
  tile: "alloy",
  stripe: "alloy",
  crown: "alloy",
  light: "lens",
  amber: "lens",
  red: "lens",
  halo: "lens",
} as const;
export type Paint = keyof typeof substances;
const features = [
  "shell",
  "rib",
  "grille",
  "panel",
  "deck",
  "trim",
  "return",
  "pilot",
  "lens",
  "recess",
  "plate",
  "canister",
  "collar",
  "socket",
  "blade",
  "hinge",
  "plateLight",
  "lamp",
  "tile",
  "ring",
  "dash",
  "pipe",
  "hood",
  "airway",
  "duct",
  "cover",
  "rail",
  "step",
  "wire",
  "pin",
] as const;
export type Role = (typeof features)[number];
export const transferCorridorSymbols: readonly SymbolDefinition[] = [
  ...features.map(
    (role): SymbolDefinition => ({
      id: sym("part." + role),
      kind: "type",
      label: "Transfer " + role,
    }),
  ),
  ...[
    "rigid",
    "resident",
    "mount.panel",
    "mount.rib",
    "mount.grille",
    "mount.deck",
    ...Object.keys(substances).map((k) => "finish." + k),
  ].map((k): SymbolDefinition => ({ id: sym(k), kind: "value", label: "Transfer " + k })),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
