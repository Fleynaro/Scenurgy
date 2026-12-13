import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, Term } from "@scenurgy/contracts";
import type { RelationRecord } from "@scenurgy/world";
import { siteRoot, supportRelation } from "@scenurgy/settlement-pack";
import type { SiteRequest, SiteStockRegistry } from "@scenurgy/settlement-pack";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import type { SiteInstallation } from "./installation";
import { siteConstructiveAuthority, siteLogicalLimit } from "./constructive";
import { measuredSiteKey, siteMeasuredLimit, type SiteMeasuredDemand } from "../../site/measured";
import { ensure } from "./survey";

/** @param ir - Exact admitted hard calls, not worker output. @param stock - Installed readers.
 * @returns Canonical direct measurement obligations with independently re-checkable local operands.
 * @param closure - Trusted branch supplied only by the bounded positive agenda. An authenticated
 * original role still needs explicit new-owner authority. Client rule effects are not supported. */
export function projectSiteMeasurements(
  ir: GenerationIR,
  stock: SiteStockRegistry,
  closure?: ExpandedConstructiveGoals,
): readonly SiteMeasuredDemand[] {
  if (!stock.hasMeasurements) return [];
  const known = (t: Term) => t.kind === "call" && stock.measurement(t.op) !== undefined;
  ensure(!ir.rules.some((r) => r.derive.some((c) => known(c.expression))));
  if (closure) ensure(closure.ir === ir);
  const supplied = new Set(
    (stock.hasMeasuredRules ? closure?.provenance : undefined)
      ?.filter(
        (proof) => proof.kind === "constraint" && !proof.roots.length && proof.supports.length,
      )
      .map((proof) => proof.id),
  );
  const roles = new Map(ir.entities.map((r) => [r.id, r]));
  const required = new Map<string, SiteMeasuredDemand>();
  for (const { id, strength, expression } of ir.constraints) {
    if (expression.kind !== "call" || !known(expression)) continue;
    const [target, raw] = expression.args;
    const role = target?.kind === "role" ? roles.get(target.ref) : undefined;
    ensure(
      strength === "hard" &&
        target?.kind === "role" &&
        !target.path.length &&
        role &&
        !role.worldRef &&
        !role.subject &&
        (role.reuse === "new" || (role.reuse === "bind-compatible" && supplied.has(id))) &&
        raw?.kind === "quantity" &&
        raw.value.unit === "m",
    );
    const metres = raw.value.value;
    ensure(Number.isFinite(metres) && metres >= 0 && metres <= 1024);
    const demand = { operation: expression.op, role: target.ref, metres };
    required.set(measuredSiteKey(demand), demand);
    ensure(required.size <= siteMeasuredLimit, "BudgetExceeded");
  }
  return [...required.values()];
}

/** @param ir - Authenticated original roots. @param request - Durable selected stock.
 * @param edges - The verified set that must agree with the actual World events.
 * @param ground - The issued terrain identity. @param kit - Frozen installed program and readers.
 * @param account - Cumulative delivery work when called by the writer, bounded on cold reads too.
 * @returns Exact mandatory measurements, including an independently reconstructed rule contribution.
 * Neither a claimed effect list nor the selected geometry can decide which physical tests to omit. */
export function recoverSiteMeasurements(
  ir: GenerationIR,
  request: SiteRequest,
  edges: readonly RelationRecord[],
  ground: string,
  kit: SiteInstallation,
  account?: { readonly remaining: number; readonly debit: (units: number) => void },
) {
  const { stock, metadata } = kit;
  if (!stock.hasMeasuredRules) return projectSiteMeasurements(ir, stock);
  ensure(!request.populations?.length && !request.frontages?.length);
  const closure = siteConstructiveAuthority(stock).replay(
    ir,
    metadata,
    account?.remaining ?? siteLogicalLimit,
    account?.debit ?? (() => undefined),
  );
  const body = new Map(request.items.map((item) => [item.id, stock.form(item.form)]));
  const terrain = closure.ir.entities.filter((r) => r.type === siteRoot);
  ensure(terrain.length === 1 && terrain[0]?.id === ground);
  ensure(body.size + 1 === closure.ir.entities.length);
  for (const role of closure.ir.entities) {
    if (role.type === siteRoot) continue;
    const recipe = body.get(role.id);
    ensure(
      recipe &&
        metadata.isSubtype(recipe.type, role.type) &&
        (role.design === undefined || recipe.design === role.design),
      "RejectedAssignment",
    );
  }
  const expected = new Set<string>();
  for (const { expression } of closure.ir.constraints) {
    if (expression.kind !== "call" || expression.op !== supportRelation) continue;
    const [from, to] = expression.args;
    ensure(from?.kind === "role" && to?.kind === "role" && !from.path.length && !to.path.length);
    expected.add(canonicalJson(["site:" + from.ref, "site:" + to.ref]));
  }
  ensure(edges.length === expected.size);
  for (const edge of edges)
    ensure(
      edge.relation === supportRelation && expected.delete(canonicalJson([edge.from, edge.to])),
      "RejectedAssignment",
    );
  return projectSiteMeasurements(closure.ir, stock, closure);
}
