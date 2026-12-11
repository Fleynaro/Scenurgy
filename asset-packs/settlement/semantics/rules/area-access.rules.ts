import { defineRule, ensureExists, scope, entity, require } from "@scenurgy/rule-sdk";
import { accessGoalIds as goals, accessPolicyIds as ids } from "../access-vocabulary";

const source = "asset-packs/settlement/semantics/rules/area-access.rules.ts";
const settings = [ids.setting];
const area = ensureExists("ingress:servedArea", ids.area, { reuse: "new", via: goals.serve });
const owner = entity("owner", ids.area, { operation: goals.serve });
const passage = ensureExists("ingress:passage", ids.passage, {
  owner,
  reuse: "new",
  via: ids.member,
});

/** Connection demands service and service demands membership. Physical fitness still
 * requires independent measurements, including when a named passage covers the slot. */
export const areaAccessRules = [
  defineRule({
    id: goals.provideArea,
    name: "A connection requires a served area",
    description:
      "A connection needs an area in the requested scope. A named area with an existing service request can satisfy that demand.",
    source,
    settings,
    match: scope(goals.connect),
    then: [area, require("service", goals.serve, area)],
  }),
  defineRule({
    id: goals.providePassage,
    name: "A served area requires a passage",
    description:
      "Each area requested for service needs a passage assigned to that area. Every assigned passage remains subject to its own physical checks.",
    source,
    settings,
    match: owner,
    then: [passage, require("membership", ids.member, owner, passage)],
  }),
];
