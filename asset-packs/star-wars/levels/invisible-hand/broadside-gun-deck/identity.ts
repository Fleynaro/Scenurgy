import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";
/** Discovery is data-only. Never load the independent dressing providers
 * merely to find structural stock names or aperture compatibility. */
export const local = (name: string) => parseLocalId(name, "/broadside");
export const key = (name: string) => parseSymbol("star-wars:broadside." + name, "/broadside");
export const family = {
  floor: "walkway",
  bay: "windowBay",
  roof: "ceiling",
  interior: "partition",
  entry: "entryPortal",
  sealed: "blindPortal",
} as const;
export type Module = keyof typeof family;
export const coating = {
  skin: "plate",
  iron: "steel",
  silver: "steel",
  ink: "oxide",
  trim: "alloy",
  tread: "titanium",
  inset: "plate",
  gold: "enamel",
  cold: "diffuser",
  warm: "diffuser",
  scarlet: "diffuser",
  pane: "glazing",
} as const;
export type Paint = keyof typeof coating;
const parts = [
  "skin",
  "rail",
  "wall",
  "inset",
  "grille",
  "post",
  "window",
  "gasket",
  "mullion",
  "rib",
  "lip",
  "soffit",
  "boss",
  "plate",
  "step",
  "stripe",
  "pylon",
  "bar",
  "fixture",
  "cap",
  "lamp",
  "trim",
  "door",
  "sill",
  "signal",
  "tile",
  "ledge",
  "duct",
  "pipe",
] as const;
export type Role = (typeof parts)[number];
const types = [...Object.values(family), ...parts.map((r) => "part." + r)];
const values = [
  "staticProp",
  ...new Set(Object.values(coating)),
  ...Object.keys(coating).map((k) => "finish." + k),
];
const settings = [parseSymbol("star-wars:galaxy", "/broadside")];
export const broadsideSymbols: readonly SymbolDefinition[] = [
  ...types.map(
    (name): SymbolDefinition => ({
      id: key(name),
      kind: "type",
      label: "Broadside " + name,
      settings,
    }),
  ),
  ...values.map(
    (name): SymbolDefinition => ({
      id: key(name),
      kind: "value",
      label: "Broadside " + name,
      settings,
    }),
  ),
];
