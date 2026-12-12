import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Data-only vocabulary. Catalog discovery must not import the loft writer or the inspector. */
export const nabooN1Provider = starKey("nabooN1");
export const nabooN1Design = starKey("naboo-n1-v1");
const starfighter = starKey("Starfighter");
const settings = [starKey("galaxy")] as const;

/** Occurrences on either side share a type, not an ID. No moving equipment is implied. */
export const structures = {
  fuselage: "Fuselage",
  nose: "Nose fairing",
  tail: "Aft taper",
  wing: "Wing",
  nacelle: "Nacelle",
  cowling: "Fore cowling",
  cap: "Nacelle cap",
  rim: "Trim ring",
  finial: "Tail finial",
  glazing: "Cockpit glazing",
  frame: "Canopy frame",
  collar: "Dome collar",
  dome: "Astromech dome",
  inlay: "Dome panel",
  trim: "Hull pinstripe",
};
export type Structure = keyof typeof structures;
export const pigments = {
  paint: "Lacquer",
  silver: "Chromium",
  band: "Bronze trim",
  glass: "Mirrored canopy",
  inset: "Recess",
  tile: "Dome inlay",
};
export type Finish = keyof typeof pigments;
/** @param name - A distinct structural feature. @returns Its shared pack type. */
export const typeKey = (name: Structure) => starKey("n1-" + name);
/** @param name - A distinct finish, independent of the sRGB values. @returns Its appearance ID. */
export const coatKey = (name: Finish) => starKey("n1-coat-" + name);

export const nabooN1Symbols: readonly SymbolDefinition[] = [
  { id: starfighter, kind: "type", label: "Starfighter", settings },
  {
    id: nabooN1Design,
    kind: "design",
    label: "Naboo N-1 Starfighter",
    aliases: ["Naboo N-1", "N-1 Starfighter", "Naboo N-1 Starfighter"],
    design: { type: starfighter, edition: "v1" },
    settings,
  },
  {
    id: nabooN1Provider,
    kind: "provider",
    label: "Naboo N-1 exterior",
    outputs: [starfighter],
    settings,
  },
  ...(Object.keys(structures) as Structure[]).map(
    (key): SymbolDefinition => ({
      id: typeKey(key),
      kind: "type",
      label: structures[key],
      settings,
    }),
  ),
  ...(Object.keys(pigments) as Finish[]).map(
    (key): SymbolDefinition => ({
      id: coatKey(key),
      kind: "value",
      label: pigments[key],
      settings,
    }),
  ),
  { id: starKey("n1-berth"), kind: "value", label: "N-1 tail datum", settings },
];
