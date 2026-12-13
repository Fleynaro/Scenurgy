import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";
/** Naming is descriptive; overlays never switch implementation by era or style. */
export const nouns = {
  "tactical-table": "TacticalTable",
  "observation-seat": "ObservationSeat",
  "beacon-stand": "BeaconStand",
  "wing-console": "WingConsole",
} as const;
export type HandProp = keyof typeof nouns;
export const handKinds = Object.keys(nouns) as HandProp[];
/** @param suffix - Catalog-local name, independent of the ship exterior's IDs. */
export const symbol = (suffix: string) => parseSymbol("star-wars:hand." + suffix, "/hand");
export const handType = (kind: HandProp) => symbol(nouns[kind]);
export const handProvider = (kind: HandProp) => symbol("make" + nouns[kind]);
/** Polished rims, dark coated alloy and enamel are not interchangeable with
 * upholstery. Four independently tinted lens groups can share a substrate. */
export const substances = {
  shell: "alloy",
  trim: "alloy",
  shadow: "enamel",
  cushion: "vinyl",
  lamp: "diffuser",
  warm: "diffuser",
  blue: "diffuser",
  mark: "diffuser",
} as const;
export type Finish = keyof typeof substances;
const roles = [
  "plinth",
  "foot",
  "support",
  "hub",
  "pylon",
  "collar",
  "cap",
  "rib",
  "strip",
  "housing",
  "lens",
  "light",
  "shield",
  "brace",
  "rail",
  "pad",
  "arm",
  "back",
  "edge",
  "apron",
  "plate",
  "slat",
  "panel",
  "readout",
  "key",
  "dial",
  "ring",
  "grille",
  "pedal",
  "socket",
  "fastener",
] as const;
export type Role = (typeof roles)[number];
const settings = [parseSymbol("star-wars:galaxy", "/hand")];
/** Schema-only data; not a mesh dependency of the catalog loader. */
export const handSymbols: readonly SymbolDefinition[] = [
  ...handKinds.flatMap((kind): SymbolDefinition[] => [
    { id: handType(kind), kind: "type", label: "Observation deck " + nouns[kind], settings },
    {
      id: handProvider(kind),
      kind: "provider",
      label: "Make " + nouns[kind],
      settings,
      outputs: [handType(kind)],
    },
  ]),
  ...roles.map(
    (r): SymbolDefinition => ({
      id: symbol("part." + r),
      kind: "type",
      label: "Observation deck " + r,
      settings,
    }),
  ),
  ...[
    "deckMount",
    "staticProp",
    ...new Set(Object.values(substances)),
    ...Object.keys(substances).map((k) => "finish." + k),
  ].map(
    (r): SymbolDefinition => ({
      id: symbol(r),
      kind: "value",
      label: "Observation deck " + r,
      settings,
    }),
  ),
];
