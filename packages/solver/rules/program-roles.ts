import { parseLocalId } from "@scenurgy/contracts";
import type { Catalog, GenerationIR, LocalRule, Role, Term } from "@scenurgy/contracts";
import type { EvaluationEnvironment } from "../evaluation/evaluate";
import type { RoleCandidates } from "../roles/roles";

/** An admitted catalog program's formal entity role. Reuse and genesis belong to the request. */
export type ProgramRole = Pick<Role, "id" | "type">;

/**
 * Collect only free entity-role references. A quantifier can shadow a formal name
 * with a lexical variable; admission has already distinguished those two cases.
 * @param term - The immutable, admitted expression subtree.
 * @param used - Receives each referenced formal name once, in traversal order.
 */
export function collectRoles(term: Term, used: Set<string>): void {
  switch (term.kind) {
    case "role":
      used.add(term.ref);
      break;
    case "collection":
      if (term.ownerKind === "role") used.add(term.owner);
      break;
    case "quantifier":
      collectRoles(term.collection, used);
      collectRoles(term.predicate, used);
      break;
    case "call":
      for (const arg of term.args) collectRoles(arg, used);
      break;
  }
}

/** A bounded adapter between pack-local formal names and authorized branch identities. */
export class ProgramRoleBinder {
  /** Role types guaranteed during admission, including for positive relation endpoints. */
  public readonly types: ReadonlyMap<string, string>;
  /** Only formals actually read by each program participate in its Cartesian product. */
  private readonly used = new Map<string, readonly ProgramRole[]>();
  /** Charges include rejected branches and unsuccessful type searches. */
  private visits = 0;

  /**
   * @param formals - Role schema from the admitted pack program.
   * @param programs - All registered programs using that schema.
   * @param catalog - Pinned subtype hierarchy.
   * @param ir - Request that selects the setting scope.
   * @param limit - Cumulative budget for candidate inspection and emitted tuples.
   */
  public constructor(
    formals: readonly ProgramRole[],
    programs: readonly LocalRule[],
    private readonly catalog: Catalog,
    ir: GenerationIR,
    private readonly limit: number,
  ) {
    if (!Number.isSafeInteger(limit) || limit < 0 || formals.length > 128)
      throw new RangeError("Invalid catalog program role budget");
    const declarations = new Map<string, ProgramRole>();
    for (const formal of formals) {
      parseLocalId(formal.id, "/catalogRules/programRoles/id");
      catalog.resolve(formal.type, "type", ir.context, "/catalogRules/programRoles/type");
      if (declarations.has(formal.id)) throw new RangeError("Duplicate catalog program role");
      declarations.set(formal.id, { id: formal.id, type: formal.type });
    }
    this.types = new Map([...declarations].map(([name, formal]) => [name, formal.type]));
    for (const rule of programs) {
      const names = new Set<string>();
      collectRoles(rule.collection, names);
      if (rule.guard !== undefined) collectRoles(rule.guard, names);
      for (const effect of rule.derive) collectRoles(effect.expression, names);
      this.used.set(
        rule.id,
        [...names].sort().map((name) => {
          const formal = declarations.get(name);
          if (formal === undefined) throw new RangeError("Undeclared catalog program role");
          return formal;
        }),
      );
    }
  }

  /** @returns Cumulative work for aggregate telemetry, excluding role and entity identities. */
  public work(): number {
    return this.visits;
  }

  /**
   * Bind the formals of one rule to identities in the *current complete assignment*.
   * A catalog superclass is established by an entity's actual captured types, even
   * if the request used a wider declaration. Sibling alternatives and other World
   * entities are outside this quantifier. Two formals may select the same identity;
   * a rule requiring distinct endpoints must say so explicitly.
   * @param rule - Registered program in the current relation stratum.
   * @param env - Original request bindings and authoritative evidence readers.
   * @param candidates - Records for identities authorized by the candidate grants.
   * @yields Fresh pack-local environments, or a single undefined on exhaustion.
   */
  public *instances(
    rule: LocalRule,
    env: EvaluationEnvironment,
    candidates: RoleCandidates,
  ): Generator<EvaluationEnvironment | undefined> {
    const formals = this.used.get(rule.id);
    if (formals === undefined) throw new Error("Missing catalog program role schema");
    const ids = [...new Set(Object.values(env.roles))].sort();
    const domains: { readonly name: string; readonly ids: readonly string[] }[] = [];
    for (const formal of formals) {
      const compatible: string[] = [];
      for (const id of ids) {
        const entity = candidates.records.get(id);
        if (entity === undefined) throw new Error("Missing bound role candidate");
        // Charge even a failed type test. Many irrelevant identities must not
        // evade the cumulative cap by producing no tuples at all.
        if (entity.types.length > this.limit - this.visits) {
          yield undefined;
          return;
        }
        this.visits += entity.types.length;
        if (entity.types.some((type) => this.catalog.isSubtype(type, formal.type)))
          compatible.push(id);
      }
      if (compatible.length === 0) return;
      domains.push({ name: formal.id, ids: compatible });
    }
    // Admission caps depth at 128 declared roles. Only the active prefix is
    // retained; an early hard refutation abandons the unvisited combinations.
    const tuple = new Map<string, string>();
    /** @param depth - Next formal to bind. @yields Borrowed complete tuples, copied before advancing. */
    function* bindings(depth: number): Generator<ReadonlyMap<string, string>> {
      const next = domains[depth];
      if (next === undefined) {
        yield tuple;
        return;
      }
      for (const id of next.ids) {
        tuple.set(next.name, id);
        yield* bindings(depth + 1);
      }
    }
    for (const binding of bindings(0)) {
      if (this.visits === this.limit) {
        yield undefined;
        return;
      }
      this.visits++;
      // Freeze one detached copy; relation provenance may survive subsequent
      // iterations, and request-local roles must never bleed into this namespace.
      yield { ...env, roles: Object.freeze(Object.fromEntries(binding)) };
    }
  }
}
