import { parseLocalId, parseSymbol, type SymbolDefinition } from "@scenurgy/contracts";

/** Only the vocabulary introduced by this provider. The round coupling
 * belongs to the hatch provider; the two rectangular seams belong to Levels. */
export const key = (name: string) =>
  parseSymbol("star-wars:escapeGallery." + name, "/escape-gallery");
export const local = (id: string) => parseLocalId(id, "/escape-gallery");
export const roles = [
  "tunnel",
  "station",
  "reveal",
  "lining",
  "brace",
  "strut",
  "rail",
  "deck",
  "riser",
  "tread",
  "guide",
  "grate",
  "plank",
  "arch",
  "beam",
  "soffit",
  "vent",
  "louvre",
  "inset",
  "lamp",
  "bezel",
  "control",
  "guideLight",
  "rim",
  "pressureGate",
  "flange",
  "leaf",
  "joint",
  "passage",
] as const;
export type Role = (typeof roles)[number];
export const stocks = {
  frame: "alloy",
  wall: "alloy",
  iron: "alloy",
  ink: "alloy",
  steel: "alloy",
  floor: "alloy",
  stripe: "alloy",
  tread: "alloy",
  ice: "lens",
  amber: "lens",
  green: "lens",
} as const;
export type Paint = keyof typeof stocks;
export const escapeGallerySymbols: readonly SymbolDefinition[] = [
  ...roles.map(
    (role): SymbolDefinition => ({
      id: key("part." + role),
      kind: "type",
      label: "Escape gallery " + role,
    }),
  ),
  ...["fixed", "resident", ...Object.keys(stocks).map((paint) => "finish." + paint)].map(
    (name): SymbolDefinition => ({ id: key(name), kind: "value", label: "Escape gallery " + name }),
  ),
].map((v) => ({ ...v, settings: [parseSymbol("star-wars:galaxy", "")] }));
/** @returns A present contour or ownership entry. A partially drawn wall
 * is not a tolerable fallback when it would silently introduce another exit. */
export function need<T>(v: T | undefined): T {
  if (v === undefined) throw RangeError("Missing escape gallery datum");
  return v;
}
