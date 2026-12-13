import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Catalog-only vocabulary. The six descriptions are workshop nouns, not invented
 * canon identifiers for industrial equipment seen in the supplied references. */
const nouns = {
  "ceiling-arm": "RailManipulator",
  "ground-arm": "PedestalManipulator",
  "utility-cylinder": "UtilityCylinder",
  "wall-tanks": "WallReservoirs",
  "duct-fan": "DuctFan",
  "cable-harness": "CableHarness",
} as const;
export type EquipmentKind = keyof typeof nouns;
export const equipmentKinds = Object.keys(nouns) as EquipmentKind[];
export const symbol = (suffix: string) => parseSymbol("star-wars:handling." + suffix, "/handling");
export const equipmentType = (kind: EquipmentKind) => symbol(nouns[kind]);
export const equipmentProvider = (kind: EquipmentKind) => symbol("make" + nouns[kind]);

/** Repeated enamel colours can be repainted separately without claiming each
 * pigment changes the underlying construction material. */
export const substances = {
  body: "alloy",
  edge: "alloy",
  dark: "alloy",
  accent: "enamel",
  liner: "elastomer",
  brass: "alloy",
  amber: "enamel",
  scarlet: "enamel",
  steel: "enamel",
  signal: "diffuser",
} as const;
export type Finish = keyof typeof substances;
const roles = [
  "carriage",
  "fastener",
  "eye",
  "hub",
  "collar",
  "bearing",
  "truss",
  "flange",
  "yoke",
  "piston",
  "plate",
  "finger",
  "shoe",
  "canister",
  "sleeve",
  "housing",
  "band",
  "dome",
  "badge",
  "stripe",
  "seal",
  "reservoir",
  "strap",
  "saddle",
  "nozzle",
  "shroud",
  "fan",
  "grate",
  "stator",
  "clamp",
  "strand",
  "coupling",
  "contact",
  "indicator",
] as const;
export type Role = (typeof roles)[number];
const settings = [parseSymbol("star-wars:galaxy", "/handling")];
/** Shared hand.deckMount and main.*-seat are registered by their hosts, not
 * duplicated by each plug. No draw code is imported into manifest discovery. */
export const hangarEquipmentSymbols: readonly SymbolDefinition[] = [
  ...equipmentKinds.flatMap((k): SymbolDefinition[] => [
    { id: equipmentType(k), kind: "type", label: "Hangar " + nouns[k], settings },
    {
      id: equipmentProvider(k),
      kind: "provider",
      label: "Make " + nouns[k],
      settings,
      outputs: [equipmentType(k)],
    },
  ]),
  ...roles.map(
    (role): SymbolDefinition => ({
      id: symbol("part." + role),
      kind: "type",
      label: "Equipment " + role,
      settings,
    }),
  ),
  ...[
    "staticProp",
    "toolFace",
    ...new Set(Object.values(substances)),
    ...Object.keys(substances).map((k) => "finish." + k),
  ].map(
    (key): SymbolDefinition => ({
      id: symbol(key),
      kind: "value",
      label: "Equipment " + key,
      settings,
    }),
  ),
];
