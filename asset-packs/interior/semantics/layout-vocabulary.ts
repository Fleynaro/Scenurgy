import { freezeData, parseSymbol } from "@scenurgy/contracts";

/** The two operand types and the vocabulary belong to this installed policy, not the solver. */
export const historicalPolicy = freezeData({
  setting: parseSymbol("layout:workshop", ""),
  station: "interior:Table",
  member: "interior:Chair",
  assigned: "layout:assigned",
  needs: "layout:needsAccess",
  clear: "layout:usable",
  toward: "layout:faces",
  away: "layout:facesAway",
  wood: "layout:wood",
  style: "layout:style",
  useRule: "layout:service",
  spacingRule: "layout:spacing",
  // Nominal planning solids are separated by 65 mm. Outside the seated position,
  // keep a further 550 mm of free depth for pulling back a chair.
  gap: 0.065,
  approach: 0.55,
  parameters: {
    "interior:Chair": { wood: ["oak", "walnut"], style: ["ladder", "upholstered"] },
    "interior:Table": { wood: ["oak", "walnut"], style: ["apron", "trestle"] },
  },
} as const);
/** Capability types are separate from specific stock and from geometric part labels. */
export const floorPolicy = freezeData({
  ...historicalPolicy,
  surface: "interior:WorkSurface",
  seating: "interior:Seating",
  seatedUse: "layout:seatedUse",
  seatedWork: "layout:seatedWork",
  provideSurface: "layout:provideSurface",
  equip: "layout:provideSeating",
} as const);
