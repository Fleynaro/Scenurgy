import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Independent of geometry, Worker installation and the selected LOD. Keep
 * previously installed Invisible Hand and exterior ship catalogues immutable. */
export const local = (id: string) => parseLocalId(id, "/venator/tower");
export const key = (suffix: string) => parseSymbol("star-wars:venatorTower." + suffix, "");
export const substance = {
  shell: "alloy",
  deck: "alloy",
  rib: "alloy",
  panel: "alloy",
  bevel: "alloy",
  matte: "alloy",
  lamp: "lens",
  red: "lens",
  blue: "lens",
  glass: "glass",
} as const;
export type Paint = keyof typeof substance;
const roles = [
  "bridge",
  "visor",
  "pane",
  "jamb",
  "mullion",
  "seal",
  "sill",
  "crown",
  "rail",
  "deck",
  "well",
  "tread",
  "bay",
  "plate",
  "seam",
  "floor",
  "grille",
  "frame",
  "lamp",
  "ring",
  "screen",
  "window",
  "switch",
  "console",
  "plinth",
  "panel",
  "roof",
  "housing",
  "pipe",
  "collar",
  "rib",
  "wall",
  "vent",
  "entry",
  "trim",
  "beam",
  "button",
] as const;
export type BridgeRole = (typeof roles)[number];
/** Register each type once, including shared components used inside the car. */
export function vocabulary(
  types: readonly string[],
  values: readonly string[] = [],
): readonly SymbolDefinition[] {
  const settings = [parseSymbol("star-wars:galaxy", "")];
  return [
    ...types.map(
      (r): SymbolDefinition => ({
        id: key("part." + r),
        kind: "type",
        label: "Venator tower " + r,
        settings,
      }),
    ),
    ...values.map(
      (r): SymbolDefinition => ({
        id: key(r),
        kind: "value",
        label: "Venator tower " + r,
        settings,
      }),
    ),
  ];
}
export const venatorBridgeSymbols = vocabulary(roles, [
  "static",
  "resident",
  ...Object.keys(substance).map((k) => "finish." + String(k)),
]);
