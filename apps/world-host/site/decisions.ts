import type { Catalog } from "@scenurgy/contracts";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import { siteRoot, siteRules, siteType, siteUses } from "@scenurgy/settlement-pack";
import type { SiteRequest } from "@scenurgy/settlement-pack";
import type { RelationRecord } from "@scenurgy/world";

/** Only the host supplies these reasons. A placement worker cannot claim it has
 * covered a rule by naming it. References are local to this one request. */
export interface SiteDecision {
  readonly id: string;
  readonly requested: string;
  readonly uses: readonly string[];
  readonly supports: readonly {
    readonly rule: string;
    readonly source: string;
    readonly via?: string;
  }[];
}

/** @param expanded - Grounded requirements with the solver's support graph.
 * @param uses - Additional hard interfaces demanded of each role by unary operations.
 * @returns A compact audit of role selection, excluding the shared terrain role.
 * Preserve IDs even for generated roles so two identical seats remain distinguishable. */
export function explainSite(
  expanded: ExpandedConstructiveGoals,
  uses: ReadonlyMap<string, ReadonlySet<string>>,
) {
  const sources = new Map(
    expanded.provenance.filter((n) => n.kind === "role").map((n) => [n.id, n]),
  );
  return expanded.ir.entities
    .filter((e) => e.type !== siteRoot)
    .map(({ id, type }): SiteDecision => {
      const node = sources.get(id);
      if (!node) throw Error("Missing constructive role");
      return {
        id,
        requested: type,
        uses: [...(uses.get(id) ?? [])].sort(),
        supports: node.supports.map((s) => ({
          rule: s.rule,
          source: s.source.id,
          ...(s.via && { via: s.via.id }),
        })),
      };
    });
}

/** @param catalog - The same installation used by admission and binding verification.
 * @param request - Retained concrete offers. @param decisions - Durable rationale for each role.
 * @param edges - Positive service assignments checked separately against the entity graph.
 * @returns Whether the retained providers cover their requested interfaces and each
 * applicable service rule has a qualifying typed endpoint on this owner. No search or
 * role expansion occurs on restore. An incidental service on a provider is not a goal. */
export function checkSiteDecisions(
  catalog: Catalog,
  request: SiteRequest,
  decisions: readonly SiteDecision[],
  edges: readonly RelationRecord[],
): boolean {
  if (!Array.isArray(decisions) || decisions.length !== request.items.length) return false;
  const providers = new Map(request.items.map((p) => [p.id, siteType(p.form)]));
  const owners = new Set<string>();
  const members = new Map<string, Set<string>>();
  for (const edge of edges) {
    const parent = edge.from.slice(5),
      child = edge.to.slice(5);
    if (!providers.has(parent) || !providers.has(child)) return false;
    const group = members.get(parent) ?? new Set<string>();
    group.add(child);
    members.set(parent, group);
  }
  for (const d of decisions as readonly SiteDecision[]) {
    const output = providers.get(d.id);
    if (
      !output ||
      owners.has(d.id) ||
      typeof d.requested !== "string" ||
      !Array.isArray(d.uses) ||
      !Array.isArray(d.supports) ||
      d.uses.length > siteUses.length ||
      d.supports.length > siteRules.length ||
      !catalog.isSubtype(output, d.requested)
    )
      return false;
    owners.add(d.id);
    const required = new Set<string>([d.requested]);
    for (const use of d.uses as readonly string[]) {
      if (!siteUses.some((u) => u.type === use) || !catalog.isSubtype(output, use)) return false;
      required.add(use);
    }
    for (const evidence of d.supports as SiteDecision["supports"]) {
      const rule = siteRules.find((rule) => rule.id === evidence.rule);
      if (
        !rule ||
        rule.slot.type !== d.requested ||
        typeof evidence.source !== "string" ||
        (evidence.via !== undefined && typeof evidence.via !== "string") ||
        (rule.match.kind === "role" && !members.get(evidence.source)?.has(d.id))
      )
        return false;
    }
    for (const { match, slot } of siteRules) {
      if (match.kind !== "role" || ![...required].some((t) => catalog.isSubtype(t, match.type)))
        continue;
      if (
        ![...(members.get(d.id) ?? [])].some((id) =>
          catalog.isSubtype(providers.get(id) ?? "", slot.type),
        )
      )
        return false;
    }
  }
  return true;
}
