import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** A shared vocabulary generator, not a shared model identity. Each vehicle
 * registers a separate prefix and only the additional part types it authors.
 * The common deckMount contract belongs to the parent pack, not the vehicles. */
export const local = (key: string) => parseLocalId(key, "/deck");
export const mountContract = parseSymbol("star-wars:hand.deckMount", "");
export const substances = {
  shell: "alloy",
  faded: "alloy",
  trim: "alloy",
  detail: "alloy",
  inset: "alloy",
  joint: "elastomer",
  strut: "alloy",
  gloss: "alloy",
  dark: "composite",
  window: "glass",
  light: "lens",
  emblem: "enamel",
} as const;
export type Paint = keyof typeof substances;
const shared = {
  body: "Vehicle exterior",
  panel: "Exterior panel",
  seam: "Recessed seam",
  landing: "Deck contact",
  carrier: "Display support",
  collar: "Trim collar",
  case: "Cover",
  grille: "Louver",
  eye: "Illuminated lens",
  frame: "Structural rim",
};
/** @param prefix - Stable pack namespace below star-wars.
 * @param roles - Vehicle-specific part vocabulary.
 * @returns Lightweight data for catalog import, without geometry or gallery. */
export function identity<R extends Readonly<Record<string, string>>>(prefix: string, roles: R) {
  const key = (name: string) => parseSymbol("star-wars:" + prefix + "." + name, "");
  const settings = [parseSymbol("star-wars:galaxy", "")];
  const all = { ...shared, ...roles };
  const symbols: SymbolDefinition[] = Object.entries(all).map(([name, label]) => ({
    id: key("part." + name),
    label,
    kind: "type",
    settings,
  }));
  const stock = new Set(Object.values(substances));
  for (const entry of [
    "static",
    ...Object.keys(substances).map((k) => "finish." + k),
    ...Array.from(stock, (k) => "substance." + k),
  ]) {
    symbols.push({ id: key(entry), kind: "value", settings, label: prefix + " " + entry });
  }
  return { key, symbols, roles: all };
}
export type Identity = ReturnType<typeof identity>;
