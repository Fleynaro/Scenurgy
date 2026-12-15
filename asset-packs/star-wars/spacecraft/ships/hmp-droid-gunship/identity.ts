import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Standalone opt-in vocabulary. No revision to a saved world's manifest. */
export const hmpDesign = starKey("hmp-v1"),
  hmpProvider = starKey("hmpShipyard");
const settings = [starKey("galaxy")], type = starKey("DroidGunship");
const labels = {
  shell: "Disc hull", seam: "Panel joint", patch: "Field replacement", marking: "Fleet marking",
  crown: "Crown insert", recess: "Inset grille", ring: "Collar", hub: "Dorsal hub", web: "Cross stay",
  vane: "Heat exchanger", rail: "Rim spur", grille: "Cooling comb", shutter: "Exhaust louvre",
  carrier: "Ventral saddle", pod: "Ventral pod", fairing: "Pod trim", bearing: "Outer bearing",
  leaf: "Hinged outrigger", boss: "Side cover", strut: "Bracket", corner: "Cutaway shoulder",
  neck: "Neck spar", mask: "Droid face shield", crest: "Crown ridge", cheek: "Cheek housing",
  eye: "Recessed eye", jaw: "Mandible", brow: "Brow plate", crownPlate: "Inspection plate",
  turn: "Blaster mount", sleeve: "Pivot sleeve", tip: "Blaster tip", band: "Painted band",
  drive: "Drive housing", lamp: "Drive aperture", collar: "Head socket",
};
export type Role = keyof typeof labels;
export const stocks = {
  hull: "alloy", cover: "alloy", trim: "alloy", iron: "alloy", seam: "alloy",
  accent: "alloy", stripe: "alloy", logo: "alloy", glow: "lens", eye: "lens",
};
export type Finish = keyof typeof stocks;
/** @param role - Component function. @returns Semantic symbol independent of paint. */
export const kind = (role: Role) => starKey("hmp." + role);
/** @param coat - Palette entry. @returns Stable finish slot binding. */
export const paint = (coat: Finish) => starKey("hmp-coat." + coat);
export const hmpSymbols: readonly SymbolDefinition[] = [
  { id: type, kind: "type", label: "Droid gunship", settings },
  { id: hmpDesign, kind: "design", label: "HMP droid gunship", design: { type, edition: "v1" },
    aliases: ["HMP", "HMP Predator", "Separatist droid gunship"], settings },
  { id: hmpProvider, kind: "provider", label: "HMP shipyard", outputs: [type], settings },
  ...(Object.keys(labels) as Role[]).map((r): SymbolDefinition => ({
    id: kind(r), label: "HMP " + labels[r], kind: "type", settings,
  })),
  ...(Object.keys(stocks) as Finish[]).map((key): SymbolDefinition => ({
    id: paint(key), label: "HMP finish " + key, kind: "value", settings,
  })),
];
