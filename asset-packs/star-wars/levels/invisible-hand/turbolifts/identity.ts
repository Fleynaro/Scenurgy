import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Catalog-only vocabulary. No visual implementation or Levels search is
 * imported by workers that only need to resolve durable hit identifiers. */
export const liftKey = (id: string) => parseSymbol("star-wars:turbolift." + id, "");
export const liftId = (id: string) => parseLocalId(id, "/turbolift");
/** Substances describe what a surface is made of, independently of its colour. */
export const finishes = {
  plate: "alloy",
  slate: "alloy",
  frame: "alloy",
  seam: "elastomer",
  bright: "alloy",
  tile: "alloy",
  inlay: "ceramic",
  stripe: "paint",
  brass: "alloy",
  code: "enamel",
  warm: "diffuser",
  white: "diffuser",
  cyan: "diffuser",
  red: "diffuser",
} as const;
export type Paint = keyof typeof finishes;
const roles = {
  bank: "Turbolift assembly",
  landing: "Landing",
  entry: "Passage reveal",
  floor: "Floor",
  course: "Deck plating",
  marker: "Landing ring",
  warning: "Safety strokes",
  ceiling: "Ceiling",
  wall: "Wall panel",
  kick: "Kick strip",
  lining: "Bulkhead lining",
  luminaire: "Luminaire",
  shade: "Lamp housing",
  slats: "Diffuser slats",
  lift: "Lift bay",
  frame: "Splayed door frame",
  threshold: "Door threshold",
  leaf: "Closed leaf",
  latch: "Locking inset",
  gauge: "Indicator",
  vent: "Louver grille",
  jamb: "Bay separator",
  piston: "Service cylinder",
  collar: "Cylinder collar",
  strip: "Light strip",
  cabin: "Car shell",
  panel: "Control strip",
  key: "Button",
  legend: "Enamel lettering",
  shaft: "Shaft enclosure",
  rail: "Guide rail",
  band: "Band course",
  cap: "End plate",
} as const;
export type Role = keyof typeof roles;
const settings = [parseSymbol("star-wars:galaxy", "")];
export const turboliftSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(roles).map(
    ([k, label]): SymbolDefinition => ({ id: liftKey("part." + k), kind: "type", label, settings }),
  ),
  ...[
    "static",
    "bearing",
    ...Object.keys(finishes).map((k) => "finish." + k),
    ...new Set(Object.values(finishes).map((k) => "substance." + k)),
  ].map(
    (k): SymbolDefinition => ({
      id: liftKey(k),
      kind: "value",
      label: "Turbolift " + k,
      settings,
    }),
  ),
];
