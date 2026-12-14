import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Names identify independent outputs. A pose or a painted squad marking
 * is a reversible parameter edit, never a new species or operation. */
const nouns = { astromech: "Astromech", "b1-battle-droid": "B1BattleDroid" } as const;
export type DroidKind = keyof typeof nouns;
export const droidKinds = Object.keys(nouns) as DroidKind[];
export const symbol = (suffix: string) => parseSymbol("star-wars:droid." + suffix, "/droids");
export const droidType = (kind: DroidKind) => symbol(nouns[kind]);
export const droidProvider = (kind: DroidKind) => symbol("make" + nouns[kind]);

/** Optical roles are not albedo labels. For instance a dark eye, a dark
 * vent and a seam can still be resolved by their separate surface slots. */
const roles = [
  "shell",
  "hatch",
  "vent",
  "rib",
  "trim",
  "stripe",
  "insulator",
  "socket",
  "sensor",
  "lens",
  "lamp",
  "display",
  "grille",
  "wire",
  "foot",
  "ankle",
  "joint",
  "shin",
  "thigh",
  "shoulder",
  "arm",
  "hand",
  "digit",
  "neck",
  "hip",
  "head",
  "jaw",
  "antenna",
  "pack",
  "chest",
  "dome",
  "pad",
  "support",
] as const;
export type Role = (typeof roles)[number];
export const substances = {
  hull: "paint",
  accent: "paint",
  metal: "alloy",
  dark: "gasket",
  optic: "glass",
  copper: "alloy",
  light: "diffuser",
  signal: "diffuser",
} as const;
export type Finish = keyof typeof substances;

const settings = [parseSymbol("star-wars:galaxy", "/droids")];
/** Schema-only metadata can load without linking a modeller in the host. */
export const droidSymbols: readonly SymbolDefinition[] = [
  ...droidKinds.flatMap((kind): SymbolDefinition[] => [
    {
      id: droidType(kind),
      kind: "type",
      label: kind === "astromech" ? "R2-series astromech" : "B1 battle droid",
      settings,
    },
    {
      id: droidProvider(kind),
      kind: "provider",
      label: "Build " + nouns[kind],
      outputs: [droidType(kind)],
      settings,
    },
  ]),
  ...roles.map(
    (key): SymbolDefinition => ({
      id: symbol("part." + key),
      kind: "type",
      label: "Droid " + key,
      settings,
    }),
  ),
  ...[
    "staticProp",
    ...new Set(Object.values(substances)),
    ...Object.keys(substances).map((k) => "finish." + k),
  ].map(
    (key): SymbolDefinition => ({
      id: symbol(key),
      kind: "value",
      label: "Droid " + key,
      settings,
    }),
  ),
];
