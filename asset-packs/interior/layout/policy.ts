import { author, freezeData, parseSymbol } from "@scenurgy/contracts";
import type { LocalRuleDraft, SymbolDefinition } from "@scenurgy/contracts";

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
const p = floorPolicy;

/** The owner of a seated activity needs a usable place at that interface.
 * No requirement follows from an idle worktop or mere proximity. */
export const floorGoals = freezeData([
  {
    id: p.provideSurface,
    match: { kind: "scope", operation: p.seatedWork },
    slot: {
      key: "layout:surfaceForWork",
      satisfiedBy: { operation: p.seatedUse },
      owner: "scope",
      type: p.surface,
      reuse: "bind-compatible",
    },
    require: [{ operation: p.seatedUse, args: ["slot"] }],
  },
  {
    id: p.equip,
    match: { kind: "role", type: p.surface, operation: p.seatedUse },
    slot: {
      key: "layout:seatForUse",
      owner: "owner",
      type: p.seating,
      reuse: "bind-compatible",
      satisfiedBy: { operation: p.assigned, ownerArgument: 0 },
    },
    require: [{ operation: p.assigned, args: ["owner", "slot"] }],
  },
] as const);

const entity = { kind: "entity" } as const,
  bool = { kind: "boolean" } as const;
const pair = { args: [entity, entity], result: bool } as const;
const direct = { ...pair, relation: { traversal: "direct" } } as const;
const choice = { args: [entity, { kind: "text" }], result: bool } as const;
const station = author.ref("station"),
  member = author.variable("member");

/** Register hard access independently of replaceable orientation. A relation obligation
 * can activate another check without becoming its own evidence of physical fitness.
 * @param memberType - Interface available in the selected edition.
 * @returns Pack-owned rules with identical semantics on retained chair-only worlds. */
export function floorRules(memberType: string): readonly LocalRuleDraft[] {
  return freezeData([
    {
      id: "local:service",
      match: { type: memberType, as: "member", within: { ref: "station" }, via: p.assigned },
      derive: [
        author.require("access", p.needs, station, member),
        {
          ...author.require("orientation", p.toward, station, member),
          strength: "default" as const,
        },
      ],
    },
    {
      id: "local:spacing",
      match: { type: memberType, as: "member", within: { ref: "station" }, via: p.needs },
      derive: [author.require("clearance", p.clear, station, member)],
    },
  ]);
}

/** Discoverable pack meanings. The host pins the rule bodies alongside this metadata. */
export const layoutSymbols: readonly SymbolDefinition[] = freezeData([
  { kind: "setting", id: p.setting, label: "Indoor joinery" },
  { kind: "operation", id: p.assigned, label: "Station and its assigned user", signature: direct },
  {
    kind: "operation",
    id: p.needs,
    label: "Station requires a usable approach for member",
    signature: direct,
  },
  { kind: "operation", id: p.clear, label: "Verified use clearance", signature: pair },
  { kind: "operation", id: p.toward, label: "Member faces assigned station", signature: pair },
  {
    kind: "operation",
    id: p.away,
    label: "Member faces away from assigned station",
    signature: pair,
  },
  {
    kind: "operation",
    id: p.wood,
    label: "Exact timber family (oak or walnut)",
    signature: choice,
  },
  { kind: "operation", id: p.style, label: "Exact construction family", signature: choice },
  {
    kind: "rule",
    id: p.useRule,
    label: "Assigned use and normal facing",
    effects: [
      { id: "access", strength: "invariant", replaceable: false },
      { id: "orientation", strength: "default", replaceable: true },
    ],
  },
  {
    kind: "rule",
    id: p.spacingRule,
    label: "Verified spacing for assigned uses",
    effects: [{ id: "clearance", strength: "invariant", replaceable: false }],
  },
]);

/** Only the new lock publishes the functional request and its constructive effect. */
export const goalSymbols: readonly SymbolDefinition[] = freezeData([
  ...layoutSymbols,
  {
    kind: "operation",
    id: p.seatedWork,
    label: "Provide a place to work seated in this area",
    signature: { args: [], result: bool },
  },
  {
    kind: "rule",
    id: p.provideSurface,
    label: "Seated work requires a usable surface",
    effects: [{ id: "construct", strength: "invariant", replaceable: false }],
  },
  {
    kind: "operation",
    id: p.seatedUse,
    label: "Equip this surface for seated use",
    signature: { args: [entity], result: bool },
  },
  {
    kind: "rule",
    id: p.equip,
    label: "Provide seating for a requested use",
    effects: [{ id: "construct", strength: "invariant", replaceable: false }],
  },
]);

/** Explanatory copy for the inspector. Program IDs and effect protections keep their existing
 * hashed definitions; changing these descriptions cannot select furniture or grant an override. */
export const floorRuleGuide = freezeData({
  [p.useRule]: {
    name: "Access and facing for assigned seating",
    description:
      "Seating assigned to a station needs a usable approach. Its normal orientation faces that station. A permitted override can change the facing for one member.",
  },
  [p.spacingRule]: {
    name: "Verify clearance for assigned seating",
    description:
      "Once a station requires access for a seating role, the arrangement must leave enough measured clearance to use that seat.",
  },
  [p.provideSurface]: {
    name: "Provide a surface for seated work",
    description:
      "A seated-work request needs a work surface equipped for that activity. A surface already designated for seated use can fill this role.",
  },
  [p.equip]: {
    name: "Equip a work surface with seating",
    description:
      "A surface requested for seated use needs seating assigned to that particular surface. An authored assignment can supply the seat.",
  },
});
