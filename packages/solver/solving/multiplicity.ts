import { parseLocalId } from "@scenurgy/contracts";
import type { Constraint, GenerationIR, LocalId, Role, Term } from "@scenurgy/contracts";
import { fold } from "./ties";

/** Inclusive bounds on a typed role population. Each named member counts once. */
export interface Multiplicity {
  readonly role: LocalId;
  readonly min: number;
  readonly max: number;
  readonly members: readonly LocalId[];
}

/** One independently checkable inventory; the original command and its hash stay immutable. */
export interface RolePopulation {
  readonly ir: GenerationIR;
  readonly groups: readonly (Multiplicity & { readonly ids: readonly LocalId[] })[];
}

/** A finite integer domain tries its seed-selected count first, followed by the other counts in ascending order. */
interface Domain {
  readonly min: number;
  readonly size: number;
  readonly preferred: number;
}
const maxFacts = 4096;
type Debit = (units: number) => void;

/** Lazily enumerate count vectors with bounded integer digits. A separate all-minimum
 * probe makes a low-cost candidate reachable even when the first vector is too large.
 * @param domains - Bounded count intervals, including named members.
 * @param spend - Shared delivery work account. @yields Counts in declared group order. */
function* countVectors(domains: readonly Domain[], spend: Debit): Generator<readonly number[]> {
  const digits = domains.map(() => 0);
  const minimum = domains.map((d) => d.min);
  let initial = true;
  for (;;) {
    spend(domains.length);
    let offset = 0;
    const counts = domains.map((d, i) => {
      const digit = digits[i] ?? 0;
      const index = (digit + offset) % d.size;
      offset += digit;
      if (!index) return d.preferred;
      const value = d.min + index - 1;
      return value >= d.preferred ? value + 1 : value;
    });
    const isMinimum = counts.every((count, i) => count === minimum[i]);
    if (initial || !isMinimum) yield counts;
    if (initial && !isMinimum) yield minimum;
    initial = false;
    let column = 0;
    while (column < domains.length) {
      const next = (digits[column] ?? 0) + 1;
      if (next < (domains[column]?.size ?? 0)) {
        digits[column] = next;
        break;
      }
      digits[column++] = 0;
    }
    if (column === domains.length) return;
  }
}

/** Instantiate universally scoped role arguments. Each distinct role selects one member
 * per application, even when the role occurs twice in the same call. The caller validates
 * subtype compatibility and unsupported lexical captures. Preparation charges candidate and
 * fact work before allocation. A large branch leaves the smaller alternatives available.
 * @param ir - Admitted input after the installation consumes its quantity declarations.
 * @param groups - Distinct declared groups and disjoint named members.
 * @param limit - Maximum materialized roles, from zero through the F03 ceiling of 128.
 * @param work - Safe nonnegative visit budget or delivery-owned debiter which throws RangeError on exhaustion.
 * @yields A whole inventory with its group witness. No partial branch escapes.
 * @throws RangeError for invalid inputs, exhausted work, or an omitted remainder after complete candidates have been yielded. */
export function* rolePopulations(
  ir: GenerationIR,
  groups: readonly Multiplicity[],
  limit: number,
  work: number | Debit,
): Generator<RolePopulation> {
  if (
    !Number.isSafeInteger(limit) ||
    limit < 0 ||
    limit > 128 ||
    ir.entities.length > 128 ||
    groups.length > 128
  )
    throw new RangeError("Invalid population role limit");
  if (typeof work !== "function" && (!Number.isSafeInteger(work) || work < 0))
    throw new RangeError("Invalid population work budget");
  let remaining = typeof work === "number" ? work : 0;
  const spend: Debit =
    typeof work === "function"
      ? work
      : (units) => {
          if (units > remaining) throw new RangeError("Population work exhausted");
          remaining -= units;
        };
  if (!groups.length) {
    if (ir.entities.length > limit || ir.constraints.length > maxFacts)
      throw new RangeError("Inventory limit exceeded");
    yield { ir, groups: [] };
    return;
  }

  spend(ir.entities.length + ir.constraints.length + groups.length);
  const roles = new Map(ir.entities.map((r) => [r.id, r]));
  const indices = new Map(groups.map((g, i) => [g.role, i]));
  if (roles.size !== ir.entities.length || indices.size !== groups.length)
    throw new RangeError("Duplicate population role");
  const fixed = ir.entities.filter((r) => !indices.has(r.id));
  const members = new Set<LocalId>();
  let minimumRoles = fixed.length;
  for (const g of groups) {
    if (
      !roles.has(g.role) ||
      !Number.isSafeInteger(g.min) ||
      g.min < 0 ||
      !Number.isSafeInteger(g.max) ||
      g.max < g.min ||
      g.members.length > Math.min(g.max, 128)
    )
      throw new RangeError("Invalid population declaration");
    spend(g.members.length);
    for (const id of g.members) {
      if (!roles.has(id) || indices.has(id) || members.has(id))
        throw new RangeError("Invalid population member");
      members.add(id);
    }
    minimumRoles += Math.max(g.min - g.members.length, 0);
  }
  if (minimumRoles > limit) throw new RangeError("Population role limit exceeded");

  const encoder = new TextEncoder();
  let omitted = false;
  const domains = groups.map((g): Domain => {
    const min = Math.max(g.min, g.members.length);
    // Larger values cannot fit even when every sibling takes its minimum.
    const max = Math.min(g.max, min + limit - minimumRoles);
    if (max < g.max) omitted = true;
    const size = max - min + 1;
    return {
      min,
      size,
      preferred: min + (fold(0x811c9dc5, encoder.encode(ir.effectiveSeed + "/" + g.role)) % size),
    };
  });

  const roots = ir.constraints.map((constraint) => {
    const call = constraint.expression;
    if (call.kind !== "call") throw new RangeError("Expected a ground call");
    spend(call.args.length);
    const targets = new Set<number>();
    for (const term of call.args) {
      const index = term.kind === "role" ? indices.get(term.ref) : undefined;
      if (index !== undefined) targets.add(index);
    }
    return { constraint, call, targets: [...targets] };
  });
  const reserved = new Set<string>([...roles.keys(), ...ir.constraints.map((c) => c.id)]);

  /** @param counts - One complete vector. @returns Whether all unchanged and expanded
   * roots fit. Saturating multiplication never constructs an over-budget role product. */
  function fitsFacts(counts: readonly number[]): boolean {
    let available = maxFacts;
    for (const { targets } of roots) {
      spend(1 + targets.length);
      if (targets.some((column) => counts[column] === 0)) continue;
      let facts = 1;
      for (const column of targets) {
        const count = counts[column] ?? 0;
        if (facts > Math.floor(available / count)) return false;
        facts *= count;
      }
      if (facts > available) return false;
      available -= facts;
    }
    return true;
  }
  // Ground fact counts are monotone in each group size, including empty groups.
  if (!fitsFacts(domains.map((d) => d.min)))
    throw new RangeError("Minimum inventory exceeds the fact limit");

  for (const counts of countVectors(domains, spend)) {
    const size =
      fixed.length + counts.reduce((n, k, i) => n + k - (groups[i]?.members.length ?? 0), 0);
    if (size > limit || !fitsFacts(counts)) {
      omitted = true;
      continue;
    }
    spend(reserved.size + size);
    const used = new Set(reserved);
    let serial = 0;
    const fresh = (): LocalId => {
      let id: string;
      do {
        spend(1);
        id = "population." + String(++serial);
      } while (used.has(id));
      used.add(id);
      return parseLocalId(id, "");
    };
    const entities: Role[] = [...fixed];
    const expanded = groups.map((g, i) => {
      const role = roles.get(g.role);
      if (!role) throw new RangeError("Unknown population role");
      const ids = [...g.members];
      for (let k = g.members.length; k < (counts[i] ?? 0); k++) {
        const id = k === g.members.length ? role.id : fresh();
        ids.push(id);
        entities.push({ ...role, id });
      }
      return { ...g, ids };
    });
    const constraints: Constraint[] = [];
    for (const { constraint, call, targets } of roots) {
      spend(1);
      if (!targets.length) {
        constraints.push(constraint);
        continue;
      }
      if (targets.some((column) => !expanded[column]?.ids.length)) continue;
      const selected = new Map<LocalId, LocalId>();
      let first = true;
      const visit = (depth: number): void => {
        spend(1);
        const column = targets[depth];
        if (column !== undefined) {
          const group = expanded[column];
          if (!group) throw new RangeError("Invalid population column");
          for (const id of group.ids) {
            selected.set(group.role, id);
            visit(depth + 1);
          }
          return;
        }
        spend(call.args.length);
        const args = call.args.map(
          (t): Term => (t.kind === "role" ? { ...t, ref: selected.get(t.ref) ?? t.ref } : t),
        );
        constraints.push({
          ...constraint,
          id: first ? constraint.id : fresh(),
          expression: { ...call, args },
        });
        first = false;
      };
      visit(0);
    }
    yield { ir: { ...ir, entities, constraints }, groups: expanded };
  }
  if (omitted) throw new RangeError("Some population alternatives exceed the role or fact limit");
}
