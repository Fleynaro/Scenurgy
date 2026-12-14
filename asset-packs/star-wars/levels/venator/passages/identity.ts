import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Data only: discovery must not instantiate a deck, texture or sibling module. */
export const key = (id: string) => parseSymbol("star-wars:venatorDeck." + id, "");
export const local = (id: string) => parseLocalId(id, "/venator/deck");

/** A finish change is not a change of optical substance. */
export const grades = {
  skin: "alloy",
  panel: "alloy",
  trim: "alloy",
  steel: "alloy",
  deck: "alloy",
  seam: "rubber",
  console: "ceramic",
  lens: "diffuser",
  telltale: "diffuser",
  blue: "diffuser",
  pane: "glass",
} as const;
export type Finish = keyof typeof grades;
const labels = {
  compartment: "Pressure compartment",
  deck: "Deck plate",
  stripe: "Guide strip",
  seam: "Slip joint",
  roof: "Lid",
  wall: "Bulkhead",
  panel: "Recess facing",
  jamb: "Hatch jamb",
  lintel: "Hatch lintel",
  rib: "Web frame",
  rail: "Grab rail",
  lamp: "Light housing",
  diffuser: "Diffuser",
  blade: "Vent vane",
  control: "Control strip",
  light: "Indicator",
  pane: "Observation pane",
  rim: "Bezel",
  shutter: "Sealed hatch",
  trunk: "Data trunk",
  pedestal: "Pedestal",
  screen: "Display",
  desk: "Briefing table",
  seat: "Fitted seat",
  step: "Tread",
  raised: "Mezzanine",
  collar: "Evacuation collar",
  latch: "Hatch lock",
  post: "Stanchion",
  floor: "Floor field",
  base: "Plinth",
  pad: "Muster plate",
} as const;
export type Role = keyof typeof labels;
const settings = [parseSymbol("star-wars:galaxy", "")];
export const venatorPassageSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(labels).map(
    ([s, label]): SymbolDefinition => ({ id: key("part." + s), kind: "type", label, settings }),
  ),
  ...[
    "fixed",
    ...Object.keys(grades).map((k) => "finish." + k),
    ...new Set(Object.values(grades).map((s) => "substance." + s)),
  ].map(
    (s): SymbolDefinition => ({ id: key(s), kind: "value", settings, label: "Venator deck " + s }),
  ),
];
