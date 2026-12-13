import type { GenerationIR, Term } from "@scenurgy/contracts";
import {
  supportRelation,
  type SiteItem,
  type SiteRequest,
  type SiteStockRegistry,
} from "@scenurgy/settlement-pack";
import { matchesSocket, validSocketName, sameSocket } from "../../site/socket";
import { nativeFloorBearing } from "../../site/floor-bearing";

export type SocketTargets = ReadonlyMap<string, NonNullable<SiteItem["socket"]>>;

/** @param from - Authored owner. @param to - Authored dependent.
 * @returns Exact pair; local role IDs cannot contain a slash. */
export const socketServiceKey = (from: string, to: string) => from + "/" + to;
import { ensure } from "./survey";

/** @param ir - Original command or its direct-role projection.
 * @param stock - Immutable local recipe descriptors.
 * @param explicit - Original direct facts only for the fitted reader.
 * Inherited and compound predicates cannot waive a physical obligation.
 * @returns Exactly the named contacts. Neither a population index nor
 * an inferred support relationship is a durable room authorization. */
export function socketTargets(ir: GenerationIR, stock: SiteStockRegistry, explicit = false) {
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
  for (const { expression, strength, inherited } of ir.constraints) {
    if (expression.kind !== "call" || (explicit && (expression.connective || inherited))) continue;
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
      edges.add(socketServiceKey(a.ref, b.ref));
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
  for (const [id, { owner }] of targets)
    ensure(edges.has(socketServiceKey(owner, id)), "RejectedAssignment");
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

/** @param layout - Exact selected requests, before or after physical verification.
 * @param stock - Pinned construction and contact registration.
 * @param original - Explicit socket and service pairs independently bound to the typed birth.
 * @returns The directed links for which the full fitted proof is required instead
 * of synthetic proximity. This membership alone proves neither support nor
 * circulation. Selected role metadata by itself cannot confer the grant. */
export function fittedServicePairs(
  layout: Pick<SiteRequest, "items" | "frontages" | "populations">,
  stock: SiteStockRegistry,
  original?: SocketTargets,
): ReadonlySet<string> | undefined {
  if (!original?.size || layout.frontages?.length || layout.populations?.length) return;
  const byId = new Map(layout.items.map((item) => [item.id, item]));
  const pairs = new Set<string>();
  for (const [id, address] of original) {
    const item = byId.get(id),
      host = byId.get(address.owner),
      bay = item?.bay;
    if (!item || !host || !bay || !sameSocket(address, item.socket)) continue;
    const contact = stock.policy.contacts.find(
      (c) => c.parent === bay.parent && c.dependency === bay.dependency,
    )?.interior;
    if (
      contact?.scope === "socket/v1" &&
      contact.bearing === nativeFloorBearing &&
      matchesSocket(item, host, stock, contact)
    )
      pairs.add(socketServiceKey(host.id, id));
  }
  return pairs;
}
