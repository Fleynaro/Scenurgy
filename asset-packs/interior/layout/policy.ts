import { author, freezeData, parseSymbol } from "@scenurgy/contracts";
import type { LocalRuleDraft, SymbolDefinition } from "@scenurgy/contracts";

/** The two operand types and the vocabulary belong to this installed policy, not the solver. */
export const floorPolicy = freezeData({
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
const p = floorPolicy;
const entity = { kind: "entity" } as const,
  bool = { kind: "boolean" } as const;
const pair = { args: [entity, entity], result: bool } as const;
const direct = { ...pair, relation: { traversal: "direct" } } as const;
const choice = { args: [entity, { kind: "text" }], result: bool } as const;
const station = author.ref("station"),
  member = author.variable("member");

/** Register hard access independently of replaceable orientation. A relation obligation
 * can activate another check without becoming its own evidence of physical fitness. */
export const floorRules: readonly LocalRuleDraft[] = freezeData([
  {
    id: "local:service",
    match: { type: p.member, as: "member", within: { ref: "station" }, via: p.assigned },
    derive: [
      author.require("access", p.needs, station, member),
      { ...author.require("orientation", p.toward, station, member), strength: "default" as const },
    ],
  },
  {
    id: "local:spacing",
    match: { type: p.member, as: "member", within: { ref: "station" }, via: p.needs },
    derive: [author.require("clearance", p.clear, station, member)],
  },
]);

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
