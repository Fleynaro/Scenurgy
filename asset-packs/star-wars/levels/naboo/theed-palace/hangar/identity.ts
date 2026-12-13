import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../../../../spacecraft/ships/cruiser/identity";
import type { Paint } from "./surface";

/** Data-only roster. Discovery never opens the simulated World or a renderer.
 * A single physical alloy may carry several distinct optical finishes. */
export const materialKinds = {
  stone: "ashlar",
  cap: "ashlar",
  shadow: "ashlar",
  joint: "mortar",
  shaft: "alloy",
  collar: "alloy",
  plate: "alloy",
  seam: "alloy",
  dark: "alloy",
  void: "alloy",
  gold: "brass",
  edge: "brass",
  pearl: "lens",
  red: "lens",
} as const satisfies Record<Paint, string>;
const roles = {
  leaf: "shutter",
  stile: "stile",
  trim: "trim",
  pilot: "indicator",
  vault: "soffit",
  arch: "arch",
  pier: "pier",
  plinth: "plinth",
  impost: "impost",
  shelf: "shelf",
  capital: "capital",
  corbel: "bracket",
  guard: "bollard",
  shaft: "shaft",
  neck: "collar",
  foot: "base",
  glass: "lamp",
  arm: "bracket",
  band: "collar",
  tip: "collar",
  base: "collar",
  cap: "cap",
  courses: "mortar",
  slab: "slab",
  panel: "tile",
  pin: "marker",
  drain: "drain",
  bars: "grille",
  track: "track",
  rail: "rail",
  inlay: "trim",
  slot: "slot",
  sleepers: "tie",
  landing: "landing",
  tread: "step",
  mat: "step",
  grip: "trim",
  stringer: "stringer",
  strut: "strut",
  brace: "brace",
  roller: "roller",
  post: "rail",
  apron: "slab",
  lintel: "lintel",
  soffit: "soffit",
  return: "wall",
  reveal: "reveal",
  back: "wall",
  socket: "socket",
  lip: "trim",
  bore: "receiver",
  barrel: "receiver",
  plate: "terminal",
  meter: "indicator",
  lead: "conduit",
  grille: "grille",
  switches: "switch",
  status: "indicator",
  slots: "vent",
  west: "wall",
  east: "wall",
  header: "wall",
  joints: "mortar",
  gable: "gable",
  jamb: "jamb",
  lamp: "lamp",
  signal: "indicator",
  flute: "shaft",
  right: "moulding",
  left: "moulding",
  joint: "trim",
  beam: "beam",
  fillet: "moulding",
};
const keys = new Map(Object.entries(roles));
/** @param id - Deterministic component operation, not render batch position.
 * @returns Registered functional kind; reject unclassified new emitters. */
export function typeOf(id: string) {
  for (const field of id.split(".").reverse()) {
    const part = keys.get(field);
    if (part) return starKey("theed-part-" + part);
  }
  throw new RangeError("Missing Theed component identity: " + id);
}
const settings = [starKey("galaxy")];
/** BoardingDeck, lens, alloy and the N-1 cup contract are already supplied by
 * the ship vocabulary. Never introduce a second key for the same footprint. */
export const nabooArchitectureSymbols: readonly SymbolDefinition[] = [
  ...["hall", "vault", "alcove", "deck", "stair"].map(
    (kind): SymbolDefinition => ({
      id: starKey("theed-module-" + kind),
      kind: "type",
      label: "Theed Palace " + kind,
      settings,
    }),
  ),
  ...Array.from(
    new Set(Object.values(roles)),
    (kind): SymbolDefinition => ({
      id: starKey("theed-part-" + kind),
      kind: "type",
      label: "Theed " + kind,
      settings,
    }),
  ),
  ...[
    "vault",
    "floor",
    "mouth",
    "deck",
    "step",
    "skid",
    "ashlar",
    "mortar",
    "brass",
    "fixed",
    ...Object.keys(materialKinds),
  ].map(
    (name): SymbolDefinition => ({
      id: starKey("theed-" + name),
      kind: "value",
      label: "Theed " + name,
      settings,
    }),
  ),
];
