import { parseSymbol, parseLocalId, type SymbolDefinition } from "@scenurgy/contracts";

/** Data-only vocabulary. Discovery never constructs a scene, evaluates a
 * geometry provider, reads a save, or initializes Babylon. */
export const key = (name: string) => parseSymbol("star-wars:hall." + name, "");
export const localId = (id: string) => parseLocalId(id, "/theed-power-core");
export const hallType = key("PowerCore");
const setting = parseSymbol("star-wars:galaxy", "");

/** Optical and material identity are distinct even for visually similar blue
 * finishes. Emitters are transmissive effects; the lenses in a rack are not. */
export const materials = {
  plate: "alloy",
  navy: "alloy",
  recess: "alloy",
  rib: "alloy",
  cabinet: "alloy",
  lip: "alloy",
  silver: "alloy",
  aluminum: "alloy",
  deck: "alloy",
  seam: "alloy",
  panel: "alloy",
  ochre: "stone",
  mortar: "mortar",
  pearl: "lens",
  pale: "lens",
  red: "lens",
  core: "light",
  veil: "light",
  glint: "light",
} as const;
const semantics = {
  well: "bulkhead",
  wall: "bulkhead",
  base: "plinth",
  roof: "ceiling",
  belt: "stringer",
  spine: "stringer",
  edge: "stringer",
  insert: "plate",
  seam: "trim",
  shield: "plate",
  slot: "vent",
  signal: "lamp",
  shell: "cabinet",
  recess: "cabinet",
  hood: "trim",
  rail: "trim",
  pilot: "lamp",
  lamps: "lamp",
  post: "stringer",
  drum: "duct",
  blade: "vane",
  strap: "trim",
  bead: "trim",
  header: "bulkhead",
  reveal: "jamb",
  vane: "vane",
  left: "jamb",
  right: "jamb",
  shoulder: "bulkhead",
  lintel: "lintel",
  bed: "joint",
  joint: "joint",
  jamb: "jamb",
  stop: "jamb",
  beacon: "lamp",
  pier: "buttress",
  inlay: "trim",
  strip: "lamp",
  vent: "vent",
  flute: "trim",
  grille: "vent",
  socket: "socket",
  flange: "trim",
  lens: "lens",
  clamp: "clamp",
  shaft: "shaft",
  halo: "halo",
  streak: "filament",
  apron: "landing",
  keel: "slab",
  rim: "fascia",
  tile: "tile",
  light: "lamp",
  girder: "girder",
  web: "girder",
  beam: "girder",
  seat: "pedestal",
} as const;
const roles = new Map<string, string>(Object.entries(semantics));
/** @param address - Authoring operation and hierarchy, never a draw index.
 * @returns Most specific semantic operation, ignoring repetition suffixes.
 * Unknown emitters must declare a role instead of inheriting an anonymous one. */
export function roleOf(address: string) {
  for (const word of address.split(".").reverse()) {
    const role = roles.get(word);
    if (role) return key("part." + role);
  }
  throw new RangeError("Unmapped architectural part: " + address);
}
/** Register channel identities without importing the full rule engine. */
export const hallSymbols: readonly SymbolDefinition[] = [
  { id: hallType, kind: "type", label: "Theed Palace Power Core", settings: [setting] },
  ...Array.from(
    new Set(Object.values(semantics)),
    (label): SymbolDefinition => ({
      id: key("part." + label),
      kind: "type",
      label: "Power core " + label,
      settings: [setting],
    }),
  ),
  ...[
    "fixedShell",
    ...Object.keys(materials),
    ...Array.from(new Set(Object.values(materials)), (name) => "substance." + name),
  ].map(
    (label): SymbolDefinition => ({
      id: key(label),
      kind: "value",
      label: "Power core " + label,
      settings: [setting],
    }),
  ),
];
