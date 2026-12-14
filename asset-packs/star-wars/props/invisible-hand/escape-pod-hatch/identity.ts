import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** A docking interface and the optional cabin behind it are different reusable
 * objects. Keep this dependency-free inventory out of the drawing path. */
const nouns = { "escape-pod-hatch": "Hatch", "escape-pod-interior": "Interior" } as const;
export type PodKind = keyof typeof nouns;
export const podKinds = Object.keys(nouns) as PodKind[];
export const symbol = (suffix: string) =>
  parseSymbol("star-wars:escapePod." + suffix, "/escapePod");
export const podType = (kind: PodKind) => symbol(nouns[kind]);
export const podProvider = (kind: PodKind) => symbol("make" + nouns[kind]);
export const substances = {
  shell: "alloy",
  edge: "alloy",
  shadow: "elastomer",
  marker: "diffuser",
  indicator: "diffuser",
  standby: "diffuser",
  lamp: "diffuser",
  skin: "alloy",
  trim: "alloy",
} as const;
export type Finish = keyof typeof substances;
const roles = [
  "sleeve",
  "lip",
  "seal",
  "leaf",
  "rail",
  "pad",
  "hinge",
  "bracket",
  "band",
  "pin",
  "indicator",
  "step",
  "wall",
  "rib",
  "deck",
  "bulkhead",
  "lamp",
  "pocket",
  "seam",
] as const;
export type Role = (typeof roles)[number];
const settings = [parseSymbol("star-wars:galaxy", "/escapePod")];
export const escapePodSymbols: readonly SymbolDefinition[] = [
  ...podKinds.flatMap((kind): SymbolDefinition[] => [
    { id: podType(kind), kind: "type", label: "Escape pod " + nouns[kind], settings },
    {
      id: podProvider(kind),
      kind: "provider",
      label: "Make escape pod " + nouns[kind],
      settings,
      outputs: [podType(kind)],
    },
  ]),
  ...roles.map(
    (role): SymbolDefinition => ({
      id: symbol("part." + role),
      kind: "type",
      label: "Escape pod " + role,
      settings,
    }),
  ),
  ...[
    "staticProp",
    "wallMount",
    "capsuleMount",
    "crownMount",
    ...new Set(Object.values(substances)),
    ...Object.keys(substances).map((k) => "finish." + k),
  ].map(
    (key): SymbolDefinition => ({
      id: symbol(key),
      kind: "value",
      label: "Escape pod " + key,
      settings,
    }),
  ),
];
