import { parseSymbol } from "@scenurgy/contracts";
import type { SymbolDefinition } from "@scenurgy/contracts";

/** Catalog-only definitions. Discovering a door must not initialize a renderer
 * or eagerly load the Levels solver. Roles do not encode an instance name. */
export const terminalKey = (name: string) => parseSymbol("star-wars:palace.terminal." + name, "");
const settings = [parseSymbol("star-wars:galaxy", "")] as const;
const roles = {
  door: "Closed passage termination",
  leaf: "Bronze door leaf",
  post: "Stone jamb",
  head: "Stone lintel",
  joint: "Meeting seal",
  panel: "Recessed panel",
  stripe: "Meeting rail accent",
  rail: "Door molding",
};
export type TerminalRole = keyof typeof roles;
/** A seal is an actual opaque surface, not an unfilled gap between leaves. */
export const terminalFinishes = {
  bronze: "alloy",
  chased: "alloy",
  gilt: "alloy",
  stone: "masonry",
  seal: "gasket",
  accent: "enamel",
} as const;
export type TerminalPaint = keyof typeof terminalFinishes;
export const terminalSymbols: readonly SymbolDefinition[] = [
  ...Object.entries(roles).map(
    ([key, label]): SymbolDefinition => ({
      id: terminalKey("part." + key),
      kind: "type",
      label,
      settings,
    }),
  ),
  ...[...Object.keys(terminalFinishes), "alloy", "masonry", "gasket", "enamel", "fixed"].map(
    (key): SymbolDefinition => ({
      id: terminalKey(key),
      kind: "value",
      label: "Palace door " + key,
      settings,
    }),
  ),
];
