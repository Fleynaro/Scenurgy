import { freezeData } from "@scenurgy/contracts";
import type { LocalId, LocalRule, SymbolDefinition } from "@scenurgy/contracts";
import { projectRule, ruleGuide } from "@scenurgy/rule-sdk";
import { accessPolicyIds as ids, accessVocabulary, goalVocabulary } from "./access-vocabulary";
import { areaAccessRules } from "./rules/area-access.rules";
import { passageRules } from "./rules/passage.rules";

const passages = passageRules("owner");
/** Ingress is installed separately. The older access manifest retains only its own checks. */
export const accessGoals = freezeData(areaAccessRules.map((rule) => rule.constructive));
export const accessGoalSymbols: readonly SymbolDefinition[] = freezeData([
  ...goalVocabulary,
  ...areaAccessRules.map((rule) => rule.symbol),
]);
export const accessPolicySymbols: readonly SymbolDefinition[] = freezeData([
  ...accessVocabulary,
  ...passages.map((rule) => rule.symbol),
]);
export const accessRuleGuide = ruleGuide([...areaAccessRules, ...passages]);

/** @param areaRole - Request-local area role admitted by the host.
 * @returns Checked collection programs using the pack's public operations and physical setting. */
export function accessPrograms(areaRole: LocalId): readonly LocalRule[] {
  return freezeData(
    passageRules(areaRole).map((rule) =>
      projectRule(rule, accessVocabulary, { setting: ids.setting }),
    ),
  );
}
