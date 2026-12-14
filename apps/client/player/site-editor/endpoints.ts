import {
  siteApproach,
  siteType,
  type SiteSketch,
  type SketchLink,
} from "@scenurgy/settlement-pack";
import type { SiteInstallation } from "@scenurgy/settlement-pack/specialists/input";

/** A missing key is deliberately inconclusive. Empty means every nominal
 * candidate lacks a service entrance; nonempty lists possible direct uses. */
export type JourneyEnds = Readonly<Record<string, readonly string[]>>;

/** @param operation - Exact registered use. Retain qualified extension names. */
export const fieldUse = (operation: string) =>
  operation.startsWith("site:use.") ? operation.slice(9) : operation;

/** @param kit - Installed genesis grant, never selected from role spelling.
 * @param forms - Names in the checked field vocabulary.
 * @returns Data-only upper bounds computed once, not during each sketch edit.
 * Include all subtypes (also multiple providers of the same goal). Geography,
 * exclusions, required services and catalog conditions can only remove them.
 * A link alone can reserve a path endpoint but cannot grant an entrance. */
export function projectJourneyEnds(kit: SiteInstallation, forms: readonly string[]): JourneyEnds {
  const result: Record<string, readonly string[]> = {};
  for (const form of forms) {
    const requested = siteType(form);
    const candidates = kit.stock.rows.filter((row) => kit.metadata.isSubtype(row.type, requested));
    if (!candidates.length || candidates.some((row) => siteApproach(row, requested, []))) continue;
    const capable = candidates.filter((row) => siteApproach(row, requested, row.services));
    if (!capable.length) {
      result[form] = [];
      continue;
    }
    // The advanced editor can add matching uses outside the sketch. Even when
    // there is no field switch for them, never turn this hint into a refusal.
    const options = kit.stock.policy.uses.filter(({ type }) =>
      capable.some(
        (row) => kit.metadata.isSubtype(row.type, type) && siteApproach(row, requested, [type]),
      ),
    );
    if (options.length) result[form] = options.map((option) => fieldUse(option.operation));
  }
  return result;
}

/** @param sketch - Direct roles only; linked predicates remain host authority.
 * @param link - The particular walk whose section is selected for editing.
 * @param ends - Exact installed entrance possibilities.
 * @param labels - Local captions for the functional-use switches.
 * @returns Only structural impossibilities are hard errors, and only for
 * the measured qualifier. Never remove a pin, change a use or rewrite a link. */
export function journeyFeedback(
  sketch: SiteSketch,
  link: SketchLink | undefined,
  ends?: JourneyEnds,
  labels?: Readonly<Record<string, string>>,
) {
  const blocked: string[] = [],
    hints: string[] = [];
  if (link && ends)
    for (const id of [link.from, link.to]) {
      const role = sketch.items.find((item) => item.id === id);
      if (!role || !Object.hasOwn(ends, role.form)) continue;
      const uses = ends[role.form];
      if (!uses) continue;
      if (!uses.length) blocked.push(id);
      else if (labels && !role.uses?.some((key) => uses.includes(key))) {
        const names = uses.flatMap((key) => labels[key] ?? []);
        if (names.length)
          hints.push(
            id + ": a service entrance may require a functional use (" + names.join(" or ") + ").",
          );
      }
    }
  const issue = blocked.length
    ? "No measured entrance for " +
      blocked.join(", ") +
      " in this edition. Keep the ordinary route or choose an entrance role."
    : "";
  return { issue, hint: hints.join(" ") };
}
