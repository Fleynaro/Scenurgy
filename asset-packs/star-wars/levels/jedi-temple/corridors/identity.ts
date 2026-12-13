import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Data-only metadata. Worker installation must not load any drawing code. */
export const key = (id: string) =>
  parseSymbol("star-wars:templePassage." + id, "/temple-corridors");
export const local = (id: string) => parseLocalId(id, "/temple-corridors");
export const substrate = {
  wall: "stone",
  shaft: "marble",
  edge: "limestone",
  bronze: "brass",
  shade: "basalt",
  floor: "marble",
  slab: "basalt",
  carpet: "wool",
  braid: "wool",
  soffit: "plaster",
  glass: "glass",
  lamp: "glass",
  joint: "alloy",
} as const;
const roles = [
  "corridor",
  "bay",
  "side",
  "pier",
  "brace",
  "plinth",
  "shaft",
  "niche",
  "flute",
  "pierCap",
  "bowl",
  "bracket",
  "diffuser",
  "sconce",
  "wall",
  "inset",
  "band",
  "panel",
  "door",
  "leaf",
  "handle",
  "frame",
  "lintel",
  "window",
  "pane",
  "keystone",
  "arch",
  "frieze",
  "vault",
  "rib",
  "landing",
  "flight",
  "tread",
  "riser",
  "nosing",
  "rail",
  "carpet",
  "braid",
  "medallion",
  "crest",
  "jamb",
  "sill",
] as const;
export type Paint = keyof typeof substrate;
export type Role = (typeof roles)[number];
/** Structural stone, optical glass and wool are separate from editable
 * display colours. Do not infer a pier's function from its current tint. */
export const templeCorridorSymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (r): SymbolDefinition => ({ id: key("part." + r), kind: "type", label: "Temple passage " + r }),
  ),
  ...["fixed", "substance.wool", ...Object.keys(substrate).map((p) => "finish." + p)].map(
    (r): SymbolDefinition => ({ id: key(r), kind: "value", label: "Temple passage " + r }),
  ),
].map((s) => ({ ...s, settings: [parseSymbol("star-wars:galaxy", "")] }));
/** Reuse already registered materials from the architectural stock. */
export function substance(p: Paint) {
  const k = substrate[p];
  return k === "wool"
    ? key("substance.wool")
    : parseSymbol("star-wars:interior.substance." + k, "");
}
