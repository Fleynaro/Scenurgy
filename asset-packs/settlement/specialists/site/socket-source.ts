import type { GenerationIR, Term } from "@scenurgy/contracts";
import { supportRelation, type SiteItem, type SiteStockRegistry } from "@scenurgy/settlement-pack";
import { validSocketName, sameSocket } from "../../site/socket";
import { ensure } from "./survey";

/** @param ir - Original command or its direct-role projection.
 * @param stock - Immutable local recipe descriptors.
 * @returns Exactly the named contacts. Neither a population index nor
 * an inferred support relationship is a durable room authorization. */
export function socketTargets(ir: GenerationIR, stock: SiteStockRegistry) {
  const targets = new Map<string, NonNullable<SiteItem["socket"]>>();
  const operations = new Set(
    stock.rows.flatMap((r) => (r.socketOperation ? [r.socketOperation] : [])),
  );
  if (!operations.size) return targets;
  const fresh = new Set(
    ir.entities.filter((r) => r.reuse === "new" && !r.subject && !r.worldRef).map((r) => r.id),
  );
  const reference = (t?: Term) => {
    ensure(t?.kind === "role" && !t.path.length && fresh.has(t.ref));
    return t.ref;
  };
  const edges = new Set<string>();
  for (const { expression, strength } of ir.constraints) {
    if (expression.kind !== "call") continue;
    const { op, args } = expression;
    const [a, b, n] = args;
    if (
      op === supportRelation &&
      strength === "hard" &&
      a?.kind === "role" &&
      b?.kind === "role" &&
      !a.path.length &&
      !b.path.length
    )
      edges.add(a.ref + "/" + b.ref);
    if (!operations.has(op)) continue;
    const owner = reference(a),
      dependent = reference(b);
    ensure(
      strength === "hard" &&
        args.length === 3 &&
        n?.kind === "literal" &&
        validSocketName(n.value) &&
        owner !== dependent,
      "RejectedAssignment",
    );
    const proposed = { owner, operation: op, name: n.value };
    const prior = targets.get(dependent);
    ensure(!prior || sameSocket(prior, proposed), "RejectedAssignment");
    targets.set(dependent, proposed);
    ensure(targets.size <= 16, "BudgetExceeded");
  }
  for (const [id, { owner }] of targets) ensure(edges.has(owner + "/" + id), "RejectedAssignment");
  return targets;
}

/** @param ir - Reauthenticated original ticket. @param stock - Exact installed policy.
 * @param items - Candidate projection. Commands, service edges, owner
 * and socket name must agree. A similar room on another floor is not
 * equivalent, even when all stock could physically stand there. */
export function checkSocketTargets(
  ir: GenerationIR,
  stock: SiteStockRegistry,
  items: readonly SiteItem[],
) {
  const expected = socketTargets(ir, stock);
  const byId = new Map(items.map((i) => [i.id, i]));
  for (const item of items) {
    const address = expected.get(item.id);
    ensure(sameSocket(address, item.socket));
    if (!address) continue;
    const host = byId.get(address.owner);
    ensure(
      host &&
        item.bay?.owner === host.id &&
        stock.form(host.form)?.socketOperation === address.operation,
    );
    expected.delete(item.id);
  }
  ensure(!expected.size);
}
