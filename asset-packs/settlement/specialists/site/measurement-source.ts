import { canonicalJson } from "@scenurgy/contracts";
import type { GenerationIR, Term } from "@scenurgy/contracts";
import type { AssetBinding, RelationRecord } from "@scenurgy/world";
import { siteRoot, supportRelation } from "@scenurgy/settlement-pack";
import type { SitePlan, SiteRequest, SiteStockRegistry } from "@scenurgy/settlement-pack";
import type { ExpandedConstructiveGoals } from "@scenurgy/solver";
import type { SiteInstallation } from "./installation";
import { siteConstructiveAuthority, siteLogicalLimit } from "./constructive";
import {
  measuredSiteKey,
  mergeSiteMeasurements,
  siteMeasuredLimit,
  type SiteMeasuredDemand,
} from "../../site/measured";
import { ensure } from "./survey";

/** @param ir - Exact admitted hard calls, not worker output. @param stock - Installed readers.
 * @returns Canonical direct measurement obligations with independently re-checkable local operands.
 * @param closure - Trusted branch supplied only by the bounded positive agenda. An authenticated
 * original role still needs exact existing-owner authority on amendment.
 * @param occupied - Only explicit existing-only roles with immutable World identities.
 * Client rule effects are not supported. */
export function projectSiteMeasurements(
  ir: GenerationIR,
  stock: SiteStockRegistry,
  closure?: ExpandedConstructiveGoals,
  occupied = false,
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
    const link = stock.measurement(expression.op);
    const paired = link?.acceptsPeer !== undefined;
    const [target, second, third] = expression.args;
    const raw = paired ? third : second;
    const reference = (term: Term | undefined) => {
      ensure(term?.kind === "role" && !term.path.length);
      const role = roles.get(term.ref);
      ensure(
        role &&
          !role.subject &&
          (occupied
            ? role.reuse === "existing-only" && role.worldRef?.startsWith("site:")
            : !role.worldRef &&
              (role.reuse === "new" || (role.reuse === "bind-compatible" && supplied.has(id)))),
      );
      return term.ref;
    };
    ensure(
      strength === "hard" &&
        expression.args.length === (paired ? 3 : 2) &&
        raw?.kind === "quantity" &&
        raw.value.unit === "m",
    );
    // Both direct and uniquely grounded rule pairs are local genesis only.
    // A retained pair would need to authenticate *both* old aliases and recipes.
    ensure(!paired || !occupied);
    const role = reference(target),
      peer = paired ? reference(second) : undefined;
    ensure(peer !== role, "RejectedAssignment");
    const metres = raw.value.value;
    ensure(Number.isFinite(metres) && metres >= 0 && metres <= 1024);
    const demand: SiteMeasuredDemand = {
      operation: expression.op,
      role,
      ...(peer !== undefined && { peer }),
      metres,
    };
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
  const direct = projectSiteMeasurements(ir, stock);
  if (!stock.hasMeasuredRules && !direct.some(({ peer }) => peer !== undefined))
    return { demands: direct };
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
  const demands = projectSiteMeasurements(closure.ir, stock, closure);
  // A generated pair can be absent from the authored roots. Its reconstructed
  // ordered owners and required quantity still need the exact tuple replay.
  return { demands, ...(demands.some(({ peer }) => peer !== undefined) && { closure }) };
}

export interface RetainedMeasureSource {
  readonly revision: number;
  readonly bindings: Readonly<Record<string, string>>;
  readonly before: {
    readonly request: SiteRequest;
    readonly plan: SitePlan;
    readonly assets: readonly AssetBinding[];
  };
}

/** @param ir - Exact amendment receipt, not a retained success flag.
 * @param stock - Current pinned geometry provider directory.
 * @param retained - Independently validated preceding archive and this receipt's local aliases.
 * @returns Cumulative obligations only for the original owner and its pinned recipe.
 * No observed body, nominal size, world object reference or new geometry is trusted from the worker. */
export function recoverRetainedMeasurements(
  ir: GenerationIR,
  stock: SiteStockRegistry,
  retained: RetainedMeasureSource,
) {
  ensure(stock.hasMeasurements && !stock.hasMeasuredRules);
  const demands = projectSiteMeasurements(ir, stock, undefined, true);
  ensure(demands.length > 0);
  const byRole = new Map(ir.entities.map((role) => [role.id as string, role]));
  const items = new Map(retained.before.plan.placed.map((piece) => [piece.id, piece]));
  const bindings = new Map(
    retained.before.assets.map((binding) => [binding.owner as string, binding]),
  );
  const added = demands.map((incoming) => {
    const pin = byRole.get(incoming.role)?.worldRef;
    ensure(
      pin &&
        Object.hasOwn(retained.bindings, incoming.role) &&
        retained.bindings[incoming.role] === pin,
    );
    const role = pin.slice("site:".length);
    const old = items.get(role),
      binding = bindings.get(pin);
    const expected = old && stock.form(old.form);
    ensure(
      old &&
        expected &&
        binding?.recipe.provider === expected.provider &&
        binding.recipe.outputType === expected.type &&
        binding.recipe.catalog === ir.catalog &&
        stock.measurement(incoming.operation)?.accepts(expected.type),
      "RejectedAssignment",
    );
    return { ...incoming, role };
  });
  const merged = mergeSiteMeasurements(retained.before.request.measurements, added);
  ensure(merged.length <= siteMeasuredLimit, "BudgetExceeded");
  return merged;
}
