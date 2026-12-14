import { parseLocalId } from "@scenurgy/contracts";
import type { Constraint, Term } from "@scenurgy/contracts";
import { siteFeatureKinds } from "@scenurgy/settlement-pack";
import type { FeatureConstraint, SurveyFeature, SiteCrossing } from "@scenurgy/settlement-pack";
import { ensure } from "./survey";

/** @param term - A feature name or kind. @returns A checked local vocabulary key.
 * Literal names are scoped to one survey and confer no World write authority. */
function name(term?: Term): string {
  ensure(term?.kind === "literal" && typeof term.value === "string");
  try {
    return parseLocalId(term.value, "");
  } catch {
    ensure(false);
  }
}
/** @param term - Whole grid measure. @returns Nonnegative cells before shape checks. */
function measure(term?: Term) {
  ensure(
    term?.kind === "literal" &&
      typeof term.value === "number" &&
      Number.isInteger(term.value) &&
      term.value >= 0,
  );
  return term.value;
}

/** @param calls - Ground hard calls after constructive closure.
 * @param roles - Candidate stock identities, excluding the surface.
 * @param region - Shared, bounded projection of the admitted region into this survey.
 * @returns Named features and their bounds in the same survey as unnamed coverage.
 * References are resolved after declarations, independently of constraint ordering. */
export function projectFeatures(
  calls: readonly Extract<Constraint["expression"], { kind: "call" }>[],
  roles: ReadonlySet<string>,
  region: (term: Term | undefined) => readonly number[],
) {
  const declared = new Map<string, SurveyFeature>();
  const decks = new Map<string, SiteCrossing>();
  const links: (FeatureConstraint & { role: string })[] = [];
  const consumed = new Set<(typeof calls)[number]>();
  for (const call of calls) {
    if (call.op !== "site:feature") continue;
    const id = name(call.args[0]),
      key = name(call.args[1]),
      kind = siteFeatureKinds.find((k) => k === key);
    ensure(kind);
    ensure(!declared.has(id) || declared.get(id)?.kind === kind, "RejectedAssignment");
    declared.set(id, { id, kind });
    consumed.add(call);
  }
  ensure(declared.size <= 16, "BudgetExceeded");
  for (const call of calls) {
    const { op, args } = call;
    if (op === "reach:cross") {
      const id = name(args[0]),
        river = name(args[1]),
        prior = decks.get(id);
      ensure(!declared.has(id) && declared.get(river)?.kind === "river");
      ensure(!prior || prior.river === river, "RejectedAssignment");
      ensure(prior || decks.size < 16, "BudgetExceeded");
      // Two masks on a deck narrow that deck, never the river's own through-region
      // or a sibling's territory. Overlapping choices remain legal until assignment.
      const cells = region(args[2]);
      const selected = new Set(cells);
      const allowedCells = prior ? prior.allowedCells.filter((i) => selected.has(i)) : cells;
      ensure(allowedCells.length, "RejectedAssignment");
      decks.set(id, { id, river, allowedCells });
    } else if (op === "site:area" || op === "site:featureNear") {
      const id = name(args[0]),
        f = declared.get(id);
      ensure(f);
      if (op === "site:area") {
        const area = measure(args[1]);
        ensure(f.kind !== "river" && f.kind !== "lake" && area > 0);
        ensure(f.area === undefined || area === f.area, "RejectedAssignment");
        declared.set(id, { ...f, area });
      } else {
        const feature = name(args[1]),
          distance = measure(args[2]);
        ensure(id !== feature && declared.has(feature) && (!f.near || f.near.feature === feature));
        declared.set(id, {
          ...f,
          near: { feature, distance: Math.min(distance, f.near?.distance ?? distance) },
        });
      }
    } else if (op === "district:contains" || op === "district:through" || op === "district:cross") {
      const id = name(args[0]),
        f = declared.get(id);
      ensure(f && (op === "district:contains" ? f.kind !== "river" : f.kind === "river"));
      const cells = region(args[1]);
      const accepted = new Set(cells);
      const allowedCells = f.allowedCells ? f.allowedCells.filter((i) => accepted.has(i)) : cells;
      ensure(allowedCells.length, "RejectedAssignment");
      declared.set(id, {
        ...f,
        allowedCells,
        ...(op === "district:cross" && { crossing: true }),
      });
    } else if (op === "site:by" || op === "site:away" || op === "site:within") {
      const t = args[0],
        feature = name(args[1]);
      ensure(t?.kind === "role" && !t.path.length && roles.has(t.ref) && declared.has(feature));
      const kind = op === "site:by" ? "near" : op === "site:away" ? "apart" : "inside";
      links.push({
        role: t.ref,
        feature,
        kind,
        distance: kind === "inside" ? 0 : measure(args[2]),
      });
    } else continue;
    consumed.add(call);
  }
  const features = [...declared.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  const crossings = [...decks.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
  return { consumed, features, links, crossings };
}
