import { freezeData } from "@scenurgy/contracts";
import type { LocalRuleDraft, SymbolDefinition } from "@scenurgy/contracts";
import { ruleGuide } from "@scenurgy/rule-sdk";
import { floorPolicy as p } from "./layout-vocabulary";
import { seatedUseRules } from "./rules/seated-use.rules";
import { provideSurface, provideSeat } from "./rules/seated-work.rules";

const current = seatedUseRules(p.seating, p.surface);
const historical = seatedUseRules(p.member, p.station, true);
/** The functional and retained guides share declaration sources but expose exact formal types. */
export const floorRuleGuide = ruleGuide([...current, provideSurface, provideSeat]);
export const historicalFloorRuleGuide = ruleGuide(historical);
export const floorGoals = freezeData([provideSurface.constructive, provideSeat.constructive]);

/** @param memberType - Minimum interface admitted by this edition.
 * @returns The original gateway wire shape, including local IDs and default strength. */
export function floorRules(memberType: string): readonly LocalRuleDraft[] {
  const rules =
    memberType === p.member
      ? historical
      : memberType === p.seating
        ? current
        : seatedUseRules(memberType, p.surface);
  return freezeData(rules.map((rule) => rule.relational));
}

const entity = { kind: "entity" } as const,
  bool = { kind: "boolean" } as const;
const pair = { args: [entity, entity], result: bool } as const;
const direct = { ...pair, relation: { traversal: "direct" } } as const;
const choice = { args: [entity, { kind: "text" }], result: bool } as const;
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
  ...current.map((rule) => rule.symbol),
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
  provideSurface.symbol,
  {
    kind: "operation",
    id: p.seatedUse,
    label: "Equip this surface for seated use",
    signature: { args: [entity], result: bool },
  },
  provideSeat.symbol,
]);
