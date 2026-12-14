import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Names describe the film-set silhouettes only. No operating equipment,
 * actor or interaction is implied by these vocabulary entries. */
const names = {
  station: "BroadsideDisplay",
  festoon: "LightFestoon",
  canisters: "CanisterBank",
} as const;
export type BroadsideKind = keyof typeof names;
export const broadsideKinds = Object.keys(names) as BroadsideKind[];
export const mark = (s: string) => parseSymbol("star-wars:deckArt." + s, "/deck-art");
export const propType = (kind: BroadsideKind) => mark(names[kind]);
export const propProvider = (kind: BroadsideKind) => mark("make" + names[kind]);
export const pigments = {
  enamel: "enamel",
  paper: "laminate",
  steel: "steel",
  lip: "steel",
  shadow: "oxide",
  glass: "lens",
  crimson: "lens",
  dull: "oxide",
  brass: "bronze",
  lamp: "lens",
} as const;
export type Dye = keyof typeof pigments;
const roles = [
  "base",
  "pad",
  "edge",
  "panel",
  "light",
  "relief",
  "ring",
  "rib",
  "cover",
  "plinth",
  "end",
  "border",
  "ridge",
  "grille",
  "boss",
  "coil",
  "arch",
  "web",
  "stripe",
  "cabinet",
  "hoop",
  "crest",
  "rail",
  "foot",
  "hanger",
  "carrier",
  "inlay",
  "tab",
  "emblem",
  "case",
  "crown",
  "inset",
  "seam",
  "cap",
  "band",
  "marker",
  "stud",
] as const;
export type Feature = (typeof roles)[number];
const settings = [parseSymbol("star-wars:galaxy", "/deck-art")];
/** Imported by manifest discovery, deliberately independent of geometry modules. */
export const broadsidePropSymbols: readonly SymbolDefinition[] = [
  ...broadsideKinds.flatMap((k): SymbolDefinition[] => [
    { id: propType(k), kind: "type", label: names[k], settings },
    {
      id: propProvider(k),
      kind: "provider",
      label: "Build " + names[k],
      settings,
      outputs: [propType(k)],
    },
  ]),
  ...roles.map(
    (r): SymbolDefinition => ({
      id: mark("part." + r),
      kind: "type",
      label: "Deck art " + r,
      settings,
    }),
  ),
  ...[
    "staticProp",
    "ornamentSeat",
    ...new Set(Object.values(pigments)),
    ...Object.keys(pigments).map((k) => "finish." + k),
  ].map(
    (p): SymbolDefinition => ({ id: mark(p), kind: "value", label: "Deck art " + p, settings }),
  ),
];
