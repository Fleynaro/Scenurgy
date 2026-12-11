import { freezeData } from "@scenurgy/contracts";
import type { LocalId, LocalRule, SymbolDefinition } from "@scenurgy/contracts";
import { defineRule, entity, memberOf, require, projectRule, ruleGuide } from "@scenurgy/rule-sdk";
import {
  frontagePolicyIds as ids,
  buildingFrontageOps,
  buildingFrontageOperations,
  frontageVocabulary,
} from "../building-frontage";
import type { BuildingFrontageRoles } from "../building-frontage";

const source = "asset-packs/settlement/semantics/rules/building-frontage.rules.ts";
/** @param roles - Formal names used by the host to scope these independent checks.
 * @returns Directed measurements. A building can have an entrance without a ground
 * assignment and a road in the same region need not approach that entrance. */
function requirements(roles: Pick<BuildingFrontageRoles, "parcel" | "building">) {
  const name = ["member", "frontageMember", "boundMember"].find(
    (n) => n !== roles.parcel && n !== roles.building,
  );
  if (!name) throw new Error("Missing fresh member spelling");
  const parcel = entity(roles.parcel, ids.parcel);
  const building = entity(roles.building, ids.building);
  const grounded = memberOf(parcel, ids.plannedBuilding, entity(name, ids.building));
  const approach = memberOf(building, ids.assignedApproach, entity(name, ids.approach));
  return [
    defineRule({
      id: ids.supportRule,
      name: "A ground-assigned building must be supported on its own parcel",
      description:
        "Check the foundation against the specific parcel assigned to this building. A nearby parcel cannot supply that support.",
      source,
      match: grounded,
      then: [require("foundation", buildingFrontageOps.on, grounded, parcel)],
    }),
    defineRule({
      id: ids.accessRule,
      name: "An assigned ground approach must meet its own building entrance",
      description:
        "Verify that the assigned approach reaches this building’s entrance. A route to another doorway cannot satisfy the check.",
      source,
      match: approach,
      then: [require("door", buildingFrontageOps.access, approach, building)],
    }),
  ];
}

const rules = requirements({ parcel: "parcel", building: "building" });
export const frontageRuleGuide = ruleGuide(rules);
/** Keep unscoped declarations separate from each host's authorized setting list. */
export const frontageDeclarations = freezeData({
  ...frontageVocabulary,
  rules: rules.map(({ symbol: { id, label, effects } }) => ({ id, label, effects })),
});

/**
 * Register only the additive policy for a new installation; old locks must not gain new
 * invariant metadata. Host catalog assembly also supplies the existing Plot, GroundApproach
 * and buildingFrontageOperations once, plus one or more settings of its own choosing.
 * @param settings - Exact setting symbols in which the host opts in. No scene or world name
 * is built into the rules. An empty scope is rejected, never widened to an unscoped policy.
 * @returns Pack-owned new type, intent relations, and invariant discovery records.
 */
export function frontagePolicySymbols(settings: readonly string[]): readonly SymbolDefinition[] {
  if (!settings.length) throw new RangeError("A building frontage policy needs an active setting");
  const scope = [...new Set(settings)].sort();
  return freezeData<readonly SymbolDefinition[]>([
    ...frontageDeclarations.vocabulary,
    ...frontageDeclarations.rules.map(
      ({ id, label, effects }): SymbolDefinition => ({
        id,
        kind: "rule",
        label,
        settings: scope,
        effects,
      }),
    ),
  ]);
}

/**
 * Bind the two independent catalog rules to admitted local role names. The read port must
 * supply the correct World revision, directed membership, candidate and enumeration
 * completeness. The effects require physical predicates; none is published as geometry,
 * inferred from an entity tag, or used to grant write authority.
 * @param roles - Grounded parent roles for the two local collections.
 * @returns Catalog rule IR for the normal scoped LogicalSession, never a builder callback.
 */
export function frontagePrograms(
  roles: Pick<BuildingFrontageRoles<LocalId>, "parcel" | "building">,
): readonly LocalRule[] {
  const vocabulary = [
    ...frontageVocabulary.vocabulary,
    ...buildingFrontageOperations,
    ...frontageVocabulary.requiredTypes.map((id) => ({ id, kind: "type" as const, label: id })),
  ];
  return freezeData(
    requirements(roles).map((rule) => projectRule(rule, vocabulary, { setting: "" })),
  );
}
