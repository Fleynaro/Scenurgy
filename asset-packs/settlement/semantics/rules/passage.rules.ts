import { defineRule, entity, memberOf, require, when } from "@scenurgy/rule-sdk";
import { accessPolicyIds as ids } from "../access-vocabulary";

const source = "asset-packs/settlement/semantics/rules/passage.rules.ts";
const settings = [ids.setting];

/** @param areaRole - Exact scoped owner, also used for the formal pin.
 * @returns Rules over the area's bounded passages. The water guard reads observations
 * separately from the mandatory crossing check, retaining unknown evidence. */
export function passageRules(areaRole: string) {
  const area = entity(areaRole, ids.area);
  const passage = memberOf(
    area,
    ids.member,
    entity(areaRole === "passage" ? "accessPassage" : "passage", ids.passage),
  );
  return [
    defineRule({
      id: "access:supportEveryPassage",
      name: "Each passage needs support",
      description: "Verify physical support for each passage belonging to this area.",
      source,
      settings,
      match: passage,
      then: [require("support", ids.support, passage)],
    }),
    defineRule({
      id: "access:spanObservedWater",
      name: "A passage over water needs a water-crossing capability",
      description:
        "When the survey observes water below a passage, verify that this passage can cross it. Missing survey evidence leaves the check open.",
      source,
      settings,
      match: passage,
      when: when(ids.overWater, passage),
      then: [require("crossing", ids.crossing, passage)],
    }),
  ];
}
