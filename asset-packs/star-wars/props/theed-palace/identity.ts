import { parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Stable operation and type names. A saved chair is never inferred from its tint. */
export const nouns = {
  throne: "Throne",
  "high-back-chair": "HighBackChair",
  "council-desk": "CouncilDesk",
  urn: "Urn",
  statue: "Statue",
  sconce: "Sconce",
} as const;
export type PalaceProp = keyof typeof nouns;
export const palaceKinds = Object.keys(nouns) as PalaceProp[];
/** @param suffix - Catalog-local term. @returns Verified symbol in the pack vocabulary. */
export const symbol = (suffix: string) => parseSymbol("star-wars:palace." + suffix, "/palace");
export const palaceType = (kind: PalaceProp) => symbol(nouns[kind]);
export const palaceProvider = (kind: PalaceProp) => symbol("make" + nouns[kind]);
export const paletteRoles = ["stone", "trim", "dark", "cloth", "seam", "glow"] as const;
export type Finish = (typeof paletteRoles)[number];
export const substances: Record<Finish, string> = {
  stone: "marble",
  trim: "bronze",
  glow: "opal",
  dark: "wood",
  cloth: "velvet",
  seam: "velvet",
};
const anatomy = [
  "base",
  "plinth",
  "rail",
  "panel",
  "foot",
  "arm",
  "cushion",
  "segment",
  "piping",
  "frame",
  "knob",
  "skirt",
  "inset",
  "top",
  "support",
  "lip",
  "body",
  "band",
  "neck",
  "socket",
  "stem",
  "shade",
  "finial",
  "robe",
  "fold",
  "hood",
  "sleeve",
  "hands",
  "staff",
  "carving",
] as const;
export type Role = (typeof anatomy)[number];
const settings = [parseSymbol("star-wars:galaxy", "/palace")];
/** The manifest imports this data-only module without loading any geometry code. */
export const palaceSymbols: readonly SymbolDefinition[] = [
  ...palaceKinds.flatMap((kind): SymbolDefinition[] => [
    { id: palaceType(kind), kind: "type", label: "Theed " + nouns[kind], settings },
    {
      id: palaceProvider(kind),
      kind: "provider",
      label: "Make Theed " + nouns[kind],
      settings,
      outputs: [palaceType(kind)],
    },
  ]),
  ...anatomy.map(
    (role): SymbolDefinition => ({
      id: symbol("part." + role),
      kind: "type",
      label: "Palace " + role,
      settings,
    }),
  ),
  ...[
    "floorMount",
    "wallMount",
    "staticProp",
    "marble",
    "bronze",
    "velvet",
    "wood",
    "opal",
    ...paletteRoles.map((r) => "finish." + r),
  ].map(
    (n): SymbolDefinition => ({ id: symbol(n), kind: "value", label: "Palace " + n, settings }),
  ),
];
