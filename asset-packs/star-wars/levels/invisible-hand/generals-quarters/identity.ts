import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Catalog-only definitions. No graphics or layout work during discovery. */
export const local = (k: string) => parseLocalId(k, "/generals-quarters");
export const key = (k: string) => parseSymbol("star-wars:quarters." + k, "");
const roles = {
  room: "Observation room",
  bay: "Observation bay",
  glass: "Pressure glazing",
  sill: "Sill",
  belt: "Recessed runner",
  frame: "Window frame",
  gasket: "Glazing gasket",
  stanchion: "Window stanchion",
  lamp: "Light strip",
  jewel: "Indicator",
  cowl: "Overhead brow",
  panel: "Armour panel",
  brace: "Buttress",
  vent: "Vent",
  liner: "Wall lining",
  pipe: "Service tube",
  casing: "Pipe cuff",
  crown: "Ceiling",
  grille: "Light grille",
  circuit: "Overhead spine",
  lampWell: "Downlight housing",
  bulkhead: "Aft bulkhead",
  lintel: "Portal lintel",
  door: "Sealed side hatch",
  jamb: "Jamb",
  reveal: "Opening reveal",
  threshold: "Passage sill",
  catwalk: "Observation gallery",
  catwalkDeck: "Gallery structural walking surface",
  catwalkRail: "Gallery handrail",
  catwalkPost: "Gallery rail stanchion",
  catwalkBeam: "Gallery window-side support",
  strut: "Deck strut",
  shaft: "Support shaft",
  neck: "Shaft transition",
  shoe: "Column shoe",
  ferrule: "Column collar",
  insert: "Recessed insert",
};
export type Role = keyof typeof roles;
/** A lamp belongs to a lens, not to the metal under its housing. Only the
 * pressure glass transmits sight; that does not make the pane permeable. */
export const materials = {
  armour: "steel",
  iron: "steel",
  ink: "alloy",
  shell: "alloy",
  pewter: "titanium",
  inset: "alloy",
  band: "brass",
  seal: "polymer",
  shade: "ceramic",
  porcelain: "ceramic",
  smoke: "glass",
  warm: "lens",
  cold: "lens",
  ember: "lens",
  white: "lens",
} as const;
export type Paint = keyof typeof materials;
const settings = [parseSymbol("star-wars:galaxy", "")];
export const quartersSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(roles).map(
    ([k, label]): SymbolDefinition => ({
      id: key("part." + k),
      kind: "type",
      label,
      settings,
    }),
  ),
  ...[
    "fixed",
    "resident",
    "seam",
    "postHead",
    ...Object.keys(materials).map((k) => "finish." + k),
    ...new Set(Object.values(materials).map((k) => "stock." + k)),
  ].map(
    (k): SymbolDefinition => ({
      id: key(k),
      kind: "value",
      label: "Quarters " + k,
      settings,
    }),
  ),
];
