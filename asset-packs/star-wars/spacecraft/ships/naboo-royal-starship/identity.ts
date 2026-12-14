import type { SymbolDefinition } from "@scenurgy/contracts";
import { starKey } from "../cruiser/identity";

/** Separate operator, repeatable design and named subject. A second build
 * of the same design need not be the Queen's particular ship. */
export const royalProvider = starKey("nabooRoyalStarship");
export const royalDesign = starKey("j-type-327-v1");
export const royalSubject = starKey("naboo-royal-starship");
const yacht = starKey("RoyalYacht");
const settings = [starKey("galaxy")] as const;

/** Labels describe *what* the owner is, never which material its triangles use. */
const labels = {
  shell: "Nubian hull",
  prow: "Nubian prow",
  afterbody: "Nubian afterbody",
  foil: "Outboard fairing",
  fairing: "Bridge fairing",
  pane: "Bridge windscreen pane",
  gasket: "Windscreen seal",
  joint: "Hull panel joint",
  nacelle: "J-type nacelle",
  cap: "Nacelle nose cap",
  collar: "Nacelle collar",
  finial: "Nacelle finial",
  hatch: "Ventral access hatch",
  step: "Boarding sill",
  strut: "Landing strut",
  sleeve: "Landing strut sleeve",
  shoe: "Landing skid",
  lamp: "Navigation lens",
} as const;
export type RoyalRole = keyof typeof labels;

/** @param role - Semantic class of one occurrence. @returns Registered pack identity. */
export const kind = (role: RoyalRole) => starKey("nubian-" + role);

/** Palette roles remain distinct even when a designer chooses identical pigments. */
const finishes = ["silver", "trim", "seal", "glazing", "titanium", "joint", "light"] as const;
export type Finish = (typeof finishes)[number];
/** @param coat - Material role. @returns Stable appearance key, not an RGB spelling. */
export const paint = (coat: Finish) => starKey("nubian-finish-" + coat);

/** Vocabulary installed together with the new ship, without mutating historical versions. */
export const royalSymbols: readonly SymbolDefinition[] = [
  { id: yacht, kind: "type", label: "Royal yacht", settings },
  {
    id: royalDesign,
    kind: "design",
    label: "J-type 327 Nubian",
    aliases: ["J-type 327", "Nubian royal starship"],
    design: { type: yacht, edition: "v1" },
    settings,
  },
  {
    id: royalSubject,
    kind: "subject",
    label: "Naboo Royal Starship",
    aliases: ["Amidala's royal starship"],
    subject: { design: royalDesign },
    settings,
  },
  {
    id: royalProvider,
    kind: "provider",
    label: "Nubian yacht exterior",
    outputs: [yacht],
    settings,
  },
  ...(Object.keys(labels) as RoyalRole[]).map(
    (role): SymbolDefinition => ({ id: kind(role), kind: "type", label: labels[role], settings }),
  ),
  ...finishes.map(
    (coat): SymbolDefinition => ({
      id: paint(coat),
      kind: "value",
      label: "Nubian " + coat,
      settings,
    }),
  ),
];
