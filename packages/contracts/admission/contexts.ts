import { ContractFault } from "../values/fault";
import { parseLocalId, type LocalId } from "../values/identity";
import { array, reject } from "./decode";
import type { Constraint, Role } from "./gateway";
import { wireRecord } from "./wire-schema";

interface Scope {
  readonly parent?: LocalId;
  readonly defaults: readonly {
    readonly op: unknown;
    readonly value: unknown;
    readonly path: string;
  }[];
  readonly path: string;
}

/** @param raw - Optional nested parameter contexts from the director.
 * @param roles - Exact declared roles. Membership never reaches unrelated inferred entities.
 * @param roots - Already admitted constraints. Only an explicit mandatory value wins over a fallback.
 * @param decode - Same typed operation and lexical number decoder used for ordinary roots.
 * @returns Effective assignments and their origins. This is lexical inheritance before solving,
 * not permission to override catalog rules or silently drop conflicting hard constraints. */
export function contextualConstraints(
  raw: unknown,
  roles: readonly Role[],
  roots: readonly Constraint[],
  decode: (entry: unknown, path: string) => Constraint,
): readonly Constraint[] {
  if (raw === undefined) return [];
  const contexts = new Map<LocalId, Scope>();
  const membership = new Map<LocalId, LocalId>();
  const known = new Set(roles.map((r) => r.id));
  for (const [index, entry] of array(raw, "/contexts").entries()) {
    const path = "/contexts/" + String(index);
    const row = wireRecord(entry, path, "parameterContext");
    const id = parseLocalId(row.id, path + "/id");
    if (contexts.has(id)) reject("Duplicate context", path + "/id");
    const parent =
      row.parent === undefined ? undefined : parseLocalId(row.parent, path + "/parent");
    for (const [i, target] of array(row.roles, path + "/roles").entries()) {
      const at = path + "/roles/" + String(i);
      const role = parseLocalId(target, at);
      if (!known.has(role) || membership.has(role)) reject("Unknown or multiply scoped role", at);
      membership.set(role, id);
    }
    const defaults = array(row.defaults, path + "/defaults").map((value, i) => {
      const at = path + "/defaults/" + String(i);
      const field = wireRecord(value, at, "parameterDefault");
      if (typeof field.value === "object") wireRecord(field.value, at + "/value", "quantity");
      return { op: field.op, value: field.value, path: at };
    });
    contexts.set(id, { path, defaults, ...(parent && { parent }) });
  }
  const used = new Set<LocalId>();
  const constraints: Constraint[] = [];
  const reserved = new Set<string>(roots.map((root) => root.id));
  let sequence = 0;
  const pinned = new Set<string>();
  for (const c of roots) {
    const t = c.expression;
    if (c.strength !== "hard" || t.kind !== "call" || t.args.length !== 2) continue;
    const [role, value] = t.args;
    if (
      role?.kind === "role" &&
      !role.path.length &&
      (value?.kind === "literal" || value?.kind === "quantity")
    )
      pinned.add(role.ref + "/" + t.op);
  }
  // Bound fan-out independently of the input size. Ordering by normalized names keeps
  // generated IDs and canonical hashes stable under permutations of all three lists.
  let work = 0;
  const charge = () => {
    if (++work > 4096)
      throw new ContractFault("BudgetExceeded", "/contexts", "Context expansion limit exceeded");
  };
  for (const [role, leaf] of [...membership].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) {
    let next: LocalId | undefined = leaf;
    const chain = new Set<LocalId>();
    const chosen = new Map<string, Constraint>();
    while (next !== undefined) {
      charge();
      const id: LocalId = next;
      const scope = contexts.get(id);
      if (!scope || chain.has(id)) reject("Missing parent or cyclic context", "/contexts");
      used.add(id);
      chain.add(id);
      const fields = new Set<string>();
      for (const { op, value, path } of scope.defaults) {
        charge();
        // Check even a shadowed field using the target's actual type and the original
        // decimal token. A misspelt or hidden operation must never pass by being shadowed.
        const result = decode({ id: "context", op, args: [{ ref: role }, value] }, path);
        const term = result.expression;
        if (
          term.kind !== "call" ||
          (term.args[1]?.kind !== "literal" && term.args[1]?.kind !== "quantity")
        )
          reject("Expected a scalar parameter", path + "/value");
        if (fields.has(term.op)) reject("Ambiguous context parameter", path + "/op");
        fields.add(term.op);
        if (!pinned.has(role + "/" + term.op) && !chosen.has(term.op))
          chosen.set(term.op, { ...result, inherited: { from: id, context: leaf } });
      }
      next = scope.parent;
    }
    for (const op of [...chosen.keys()].sort()) {
      const item = chosen.get(op);
      while (reserved.has("context." + String(sequence))) sequence++;
      if (item)
        constraints.push({
          ...item,
          id: parseLocalId("context." + String(sequence++), "/contexts"),
        });
    }
  }
  for (const [id, scope] of contexts)
    if (!used.has(id)) reject("Context has no declared members or has cyclic ancestry", scope.path);
  return constraints;
}
