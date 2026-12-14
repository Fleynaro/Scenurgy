import { defaultTo, defineRule, entity, memberOf, require } from "@scenurgy/rule-sdk";
import { floorPolicy as p } from "../layout-vocabulary";

const source = "asset-packs/interior/semantics/rules/seated-use.rules.ts";
/** @param memberType - This edition's minimum seating interface.
 * @param stationType - Corresponding formal station type. @param retained - Preserve the labels
 * and references published by the chair-only installation.
 * @returns Two independent checks. A mandatory access goal can activate the next check,
 * but does not prove that physical clearance exists. */
export function seatedUseRules(memberType: string, stationType: string, retained = false) {
  const station = entity("station", stationType);
  const member = entity("member", memberType);
  const assigned = memberOf(station, p.assigned, member);
  const needsAccess = memberOf(station, p.needs, member);
  const useLabel = "Assigned use and normal facing",
    spacingLabel = "Verified spacing for assigned uses";
  return [
    defineRule({
      id: p.useRule,
      label: useLabel,
      name: retained ? useLabel : "Access and facing for assigned seating",
      description:
        "Seating assigned to a station needs a usable approach. Its normal orientation faces that station. A permitted override can change the facing for one member.",
      source,
      match: assigned,
      then: [
        require("access", p.needs, station, assigned),
        defaultTo("orientation", p.toward, station, assigned),
      ],
    }),
    defineRule({
      id: p.spacingRule,
      label: spacingLabel,
      name: retained ? spacingLabel : "Verify clearance for assigned seating",
      description:
        "Once a station requires access for a seating role, the arrangement must leave enough measured clearance to use that seat.",
      source,
      match: needsAccess,
      then: [require("clearance", p.clear, station, needsAccess)],
    }),
  ] as const;
}
