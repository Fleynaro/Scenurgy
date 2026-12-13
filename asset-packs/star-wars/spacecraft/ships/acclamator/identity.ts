import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** New Models edition: a sibling of the other capital ships, not a renamed Venator. */
export const acclamatorDesign = starKey("acclamator-v1");
export const acclamatorProvider = starKey("acclamatorTransport");
const cruiser = starKey("Cruiser"),
  settings = [starKey("galaxy")];
/** Geometric role, separate from per-occurrence location, coating and material. */
const labels = {
  body: "Hull girder",
  wing: "Armoured shoulder",
  skin: "Skin sheet",
  rail: "Deck flange",
  keel: "Ventral chine",
  tail: "Transom fin",
  trench: "Recessed service gallery",
  frame: "Gallery rib",
  service: "Service cassette",
  grille: "Vent screen",
  light: "Signal lens",
  conduit: "Service pipe",
  spine: "Dorsal trunk",
  patch: "Replacement plate",
  seam: "Panel joint",
  panel: "Access plate",
  roundel: "Roundel surround",
  disc: "Roundel field",
  island: "Bridge foundation",
  pylon: "Swept bridge neck",
  cap: "Command capsule",
  cornice: "Capsule flange",
  pane: "Bridge viewport",
  brow: "Window surround",
  engine: "Drive housing",
  collar: "Casing band",
  lip: "Outer rim",
  nozzle: "Outlet liner",
  emitter: "Drive aperture",
  boss: "Aperture hub",
  spoke: "Aperture partition",
};
export type Role = keyof typeof labels;
export const stocks = {
  shell: "alloy",
  light: "alloy",
  plate: "alloy",
  rim: "alloy",
  nickel: "alloy",
  joint: "alloy",
  graphite: "alloy",
  recess: "alloy",
  spine: "alloy",
  keel: "alloy",
  band: "alloy",
  bandPanel: "alloy",
  circle: "alloy",
  disc: "alloy",
  glass: "lens",
  cyan: "lens",
  warm: "lens",
  glow: "lens",
};
export type Finish = keyof typeof stocks;
/** @param role - Functional name. @returns Independent of the livery. */
export const kind = (role: Role) => starKey("acclamator." + role);
/** @param coat - Stable paint channel. @returns Its binding, not a colour value. */
export const paint = (coat: Finish) => starKey("acclamator-coat." + coat);
export const acclamatorSymbols: readonly SymbolDefinition[] = [
  {
    id: acclamatorDesign,
    kind: "design",
    label: "Acclamator-class assault ship",
    design: { type: cruiser, edition: "v1" },
    aliases: ["Acclamator", "Acclamator-class transport", "Acclamator-class Star Destroyer"],
    settings,
  },
  {
    id: acclamatorProvider,
    kind: "provider",
    label: "Acclamator transport",
    outputs: [cruiser],
    settings,
  },
  ...(Object.keys(labels) as Role[]).map(
    (role): SymbolDefinition => ({
      id: kind(role),
      label: "Acclamator " + labels[role],
      kind: "type",
      settings,
    }),
  ),
  ...(Object.keys(stocks) as Finish[]).map(
    (key): SymbolDefinition => ({
      id: paint(key),
      label: "Acclamator finish " + key,
      kind: "value",
      settings,
    }),
  ),
];
