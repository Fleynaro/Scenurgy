import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Discovery-only vocabulary; a catalog scan never loads the tessellator. */
export const id = (s: string) => parseLocalId(s, "/jedi-tower");
export const symbol = (s: string) => parseSymbol("star-wars:templeTower." + s, "/jedi-tower");

const parts = {
  chamber: "Tower chamber",
  floor: "Stone pavement",
  tile: "Paving sector",
  joint: "Expansion joint",
  medallion: "Inlaid medallion",
  band: "Inlaid border",
  feather: "Palm sprig",
  petal: "Petal",
  ceiling: "Soffit",
  beam: "Ceiling beam",
  diffuser: "Luminous diffuser",
  frame: "Reveal",
  bay: "Window bay",
  glass: "Window glass",
  sill: "Glazed wall sill",
  header: "Crown band",
  rail: "Clerestory rail",
  mullion: "Dividing post",
  pier: "Radial buttress",
  shaft: "Column shaft",
  flute: "Column flute",
  entry: "Open passage",
  jamb: "Passage jamb",
  lamp: "Jamb sconce",
  shield: "Lintel shield",
  seat: "Council seat",
  pedestal: "Chair pedestal",
  cushion: "Cushion",
  shell: "Seat shell",
  back: "Backrest",
  arm: "Armrest",
  trim: "Edge trim",
  projection: "Luminous projection",
  mote: "Projected point",
} as const;
export type Role = keyof typeof parts;
export const media = {
  stone: "mineral",
  shade: "mineral",
  onyx: "mineral",
  steel: "alloy",
  rim: "alloy",
  tile: "mineral",
  alternate: "mineral",
  ground: "mineral",
  ink: "mineral",
  gold: "alloy",
  rust: "mineral",
  ivory: "mineral",
  ceiling: "mineral",
  door: "alloy",
  light: "lens",
  glass: "glass",
  cloth: "textile",
  welt: "textile",
  sparkle: "projection",
  halo: "projection",
} as const;
export type Paint = keyof typeof media;
const settings = [parseSymbol("star-wars:galaxy", "")];
export const jediTowerSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(parts).map(
    ([s, label]): SymbolDefinition => ({ id: symbol("part." + s), kind: "type", label, settings }),
  ),
  ...[
    "fixed",
    "lightField",
    "seatMount",
    ...Object.keys(media).map((s) => "finish." + s),
    ...new Set(Object.values(media).map((s) => "stock." + s)),
  ].map(
    (s): SymbolDefinition => ({
      id: symbol(s),
      kind: "value",
      label: "Temple tower " + s,
      settings,
    }),
  ),
];
