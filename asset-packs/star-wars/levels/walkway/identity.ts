import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Vocabulary only. Catalog discovery must not evaluate tessellation or import the viewer. */
export const symbol = (name: string) => parseSymbol("star-wars:walkway." + name, "");
/** @param id - Component address; a slot appends the local finish name to this key. */
export const local = (id: string) => parseLocalId(id, "");
export const walkwayType = symbol("Deck");
export const walkwayDesign = symbol("deck-v1");
export const walkwayProvider = symbol("make");
export const roles = [
  "tread",
  "fascia",
  "keel",
  "cap",
  "stiffener",
  "field",
  "edge",
  "grid",
] as const;
export type Role = (typeof roles)[number];
/** The lens and inlaid metal are real opaque surfaces, not projected illuminance. */
export const substances = {
  deck: "alloy",
  trim: "alloy",
  base: "alloy",
  lamp: "diffuser",
  dash: "diffuser",
  foil: "inlay",
} as const;
export type Paint = keyof typeof substances;
const entries: readonly SymbolDefinition[] = [
  { id: walkwayType, kind: "type", label: "Suspended walkway" },
  {
    id: walkwayDesign,
    kind: "design",
    label: "Modular walking deck",
    design: { type: walkwayType, edition: "v1" },
  },
  { id: walkwayProvider, kind: "provider", label: "Build a walking deck", outputs: [walkwayType] },
  ...roles.map((label): SymbolDefinition => ({ id: symbol("part." + label), kind: "type", label })),
  ...[
    "static",
    "join",
    ...new Set(Object.values(substances)),
    ...Object.keys(substances).map((k) => "coat." + k),
  ].map((label): SymbolDefinition => ({ id: symbol(label), kind: "value", label })),
];

/** Reuse the pack's scoped galaxy instead of leaking aliases into ordinary settings. */
export const walkwaySymbols: readonly SymbolDefinition[] = entries.map((entry) => ({
  ...entry,
  settings: [parseSymbol("star-wars:galaxy", "")],
}));
