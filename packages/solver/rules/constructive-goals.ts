import {
  canonicalJson,
  freezeData,
  parseLocalId,
  parseSymbol,
  isSlotEndpoint,
} from "@scenurgy/contracts";
import type {
  Catalog,
  Constraint,
  GenerationIR,
  LocalId,
  Role,
  Term,
  SlotEndpoint,
} from "@scenurgy/contracts";
import { observeLogical } from "../solving/instrumentation";
import type { LogicalInstrumentation } from "../solving/instrumentation";
import { fold } from "../solving/ties";
import { instantiate } from "./constructive-effects";
import type { PreparedRule } from "./constructive-program";
import { collectPositiveTerms } from "./positive-terms";
import { assignsSlot, constructiveProgram } from "./constructive-program";
import type {
  ConstructiveEndpoint,
  ConstructiveRule,
  ConstructiveSlot,
} from "./constructive-program";

/** Node identity is local to the pinned request, including its frame and evidence tier. */
export interface GoalReference {
  readonly kind: "role" | "constraint";
  readonly id: LocalId;
}

/** One sufficient rule activation, independent from other rules reaching the same goal. */
export interface ConstructiveSupport {
  readonly rule: string;
  readonly source: GoalReference;
  /** First additional positive premise, retained for existing proof consumers. */
  readonly via?: GoalReference;
  /** Remaining jointly necessary premises, e.g. the independent narrowing of the other endpoint. */
  readonly also?: readonly GoalReference[];
}

/** An authored declaration or relation/role pair that covers a requested existential slot in the provisional IR. */
export interface AuthoredSlotBinding {
  readonly rule: string;
  readonly slot: string;
  /** Omitted when the command scope owns the slot. */
  readonly owner?: LocalId;
  readonly role: LocalId;
  readonly edge: GoalReference;
  /** Alternative type witnesses if the selected declaration is broader than the slot. */
  readonly typeProofs?: readonly GoalReference[];
}

/** Compact provenance. Source links share upstream derivations without copying root-to-leaf paths. */
export interface GoalProvenance extends GoalReference {
  readonly roots: readonly LocalId[];
  readonly supports: readonly ConstructiveSupport[];
  /** Matching authored roots already present before expansion. All still require verification. */
  readonly authoredBindings?: readonly AuthoredSlotBinding[];
}

export interface ConstructiveOptions {
  /** Independently granted concrete types eligible for fresh role offers in this exact scope. */
  readonly genesisTypes: readonly string[];
  /** Trusted positive unary requirements that entail an additional role interface. These
   * refine matching and slot reuse only. Offer search must verify every root. */
  readonly requiredInterfaces?: ReadonlyMap<string, string>;
  /** Opt in only when declared membership also entails the corresponding unary
   * interface marker. Higher-level activities and binary assignments need their own roots. */
  readonly coverDeclaredInterfaces?: boolean;
  /** Direct membership operations for which positive edges are mandatory in the final
   * witness. Only these joins may trigger local constructive implications before measurement. */
  readonly positiveMemberships?: ReadonlySet<string>;
  /** Maximum total role declarations, including authored roots, within the F03 ceiling of 128. */
  readonly maxRoles?: number;
  /** Cumulative indexing, matching, dependency traversal and output work. Default 100,000. */
  readonly maxWork?: number;
  readonly signal?: AbortSignal;
  readonly instrumentation?: LogicalInstrumentation;
  /** Let a dormant declaration try the already-authorized fresh scope slot
   * after its reusable alternatives. Only ordinary non-retained search may
   * opt in; prior replay choices keep their original radices. */
  readonly freshScopeAlternative?: boolean;
  /** Only physical hosts with an exact replay carrier retain symbolic choices. */
  readonly retainChoices?: true;
}

/** No partial graph escapes an unresolved expansion. None of these reasons is a refutation. */
export type ConstructiveFailure =
  | "BudgetExceeded"
  | "GenesisDenied"
  | "Cancelled"
  | "UnsupportedExpression"
  | "UnsupportedCycle"
  | "AmbiguousSlot";
export interface ExpandedConstructiveGoals {
  readonly kind: "Expanded";
  /** Added roles and hard constraints enter the same ordinary F03/F04 search and verification. */
  readonly ir: GenerationIR;
  readonly provenance: readonly GoalProvenance[];
  readonly work: number;
}
export type ConstructiveExpansion =
  | ExpandedConstructiveGoals
  | { readonly kind: "Unresolved"; readonly reason: ConstructiveFailure; readonly work: number };

/** Private stop unwinds the entire provisional graph without swallowing catalog configuration faults. */
class Incomplete extends Error {
  constructor(readonly reason: ConstructiveFailure) {
    super(reason);
  }
}

interface SupportLink {
  readonly rule: string;
  readonly source: Goal;
  readonly premises: readonly Goal[];
}

/** Only fresh goals enter the agenda. Later proofs for an existing goal attach to its node. */
interface Goal {
  readonly ref: GoalReference;
  readonly roots: Set<LocalId>;
  readonly supports: Map<string, SupportLink>;
  readonly authoredBindings: Map<string, AuthoredSlotBinding>;
  /** Bare role or operation trigger and ordered endpoints. Undefined for root-only expressions. */
  readonly operation?: string;
  readonly args: readonly LocalId[];
  /** First discovering support, for tracking unsupported unbounded existential recursion. */
  readonly parent?: SupportLink;
  /** A goal with no dependents cannot close a support cycle when adding a new parent. */
  used: boolean;
}

/** Candidate identity and the rooted declaration or assignment permitting its use. */
interface SlotCandidate {
  readonly role: LocalId;
  readonly edge: Goal;
  /** Each proof independently establishes the slot type on this identity. */
  readonly typeProofs?: readonly Goal[];
}

const encoder = new TextEncoder();
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** A bare symbolic entity endpoint, never a computed property or lexical variable. */
function identity(term: Term): term is Extract<Term, { kind: "role" }> {
  return term.kind === "role" && term.domain.kind === "entity" && term.path.length === 0;
}

/** One bounded immutable-root rebuild, with no World reads or writes. */
class GoalAgenda {
  /** Unlike positive edges, preferences and complex predicates can never become
   * proof of their own truth. Their IDs also include the effect's provenance. */
  private readonly predicates = new Map<string, Goal>();
  readonly defaults: ConstructiveDefault[] = [];
  private readonly activations = new Set<string>();
  private readonly nodes: Goal[] = [];
  private readonly types = new Map<LocalId, string>();
  private readonly declarations: Goal[] = [];
  private readonly roles = new Map<LocalId, Goal>();
  private readonly demands = new Set<string>();
  /** Every independent narrowing predicate is retained, including two operations establishing one type. */
  private readonly additional = new Map<LocalId, Map<Goal, string>>();
  private readonly affected = new Map<LocalId, Set<Goal>>();
  private readonly pending = new Set<Goal>();
  /** Matches suspended on a second positive premise. Missing membership is never negation. */
  private readonly awaiting = new Map<string, Set<Goal>>();
  private readonly calls = new Map<string, Goal>();
  private readonly slots = new Map<string, Goal>();
  /** A symbolic choice stays fixed while late type proofs revisit existing positive matches. */
  private readonly selections = new Map<string, SlotCandidate | null>();
  /** Occupied declared peers are tried after unused ones; only the specialist settles capacity. */
  private readonly participants = new Set<string>();
  /** A design can refine the guaranteed type without removing the role's declared function. */
  private readonly requests = new Map<LocalId, Role>();
  private readonly existingOnly = new Set<LocalId>();
  private readonly authoredEdges = new Map<string, Map<LocalId, Goal>>();
  private readonly roleIds = new Set<LocalId>();
  private readonly constraintIds = new Set<LocalId>();
  private readonly addedRoles: Role[] = [];
  private readonly addedConstraints: Constraint[] = [];
  private readonly grants = new Set<string>();

  constructor(
    private readonly ir: GenerationIR,
    private readonly catalog: Catalog,
    private readonly maxRoles: number,
    private readonly visit: () => void,
    private readonly requiredInterfaces?: ReadonlyMap<string, string>,
    private readonly coverDeclaredInterfaces = false,
    private readonly positiveMemberships?: ReadonlySet<string>,
    private readonly freshScopeAlternative = false,
    private readonly choose?: (key: string, count: number) => number,
  ) {}

  /** @param role - Bound identity. @param expected - Minimum type for this match.
   * @returns Independent sufficient proofs; the declaration alone needs no extra premise. */
  private matches(role: LocalId, expected: string): readonly (Goal | undefined)[] {
    const declared = this.types.get(role);
    if (declared && this.catalog.isSubtype(declared, expected)) return [undefined];
    const proofs: Goal[] = [];
    for (const [source, type] of this.additional.get(role) ?? []) {
      this.visit();
      if (this.catalog.isSubtype(type, expected)) proofs.push(source);
    }
    return proofs;
  }

  /** Index every new positive call, regardless of how it was discovered. A late type
   * proof can enable an already visited role, unary use, or either end of a directed edge.
   * Authored slot permissions are indexed separately and never granted here. */
  private indexCall(key: string, goal: Goal): void {
    this.calls.set(key, goal);
    for (const dependent of this.awaiting.get(key) ?? []) {
      this.visit();
      this.pending.add(dependent);
    }
    this.awaiting.delete(key);
    const [role, member] = goal.args;
    if (member !== undefined) {
      this.participants.add(canonicalJson([goal.operation, 0, role]));
      this.participants.add(canonicalJson([goal.operation, 1, member]));
    }
    const required = goal.operation && this.requiredInterfaces?.get(goal.operation);
    if (!role || goal.args.length !== 1 || !required) return;
    const type = this.catalog.resolve(
      parseSymbol(required, "/requiredInterfaces"),
      "type",
      this.ir.context,
      "/requiredInterfaces",
    ).id;
    const row = this.additional.get(role) ?? new Map<Goal, string>();
    row.set(goal, type);
    this.additional.set(role, row);
    for (const dependent of this.affected.get(role) ?? []) {
      this.visit();
      this.pending.add(dependent);
    }
  }

  /** Reserve every root name before allocating any symbolic slot; duplicate authored predicates
   * retain each source ID even though downstream rules need to inspect the normalized goal once. */
  private seed(
    grants: readonly string[],
    program: ReadonlyMap<string, readonly ConstructiveRule[]>,
  ): void {
    if (this.ir.entities.length > this.maxRoles) throw new Incomplete("BudgetExceeded");
    for (const type of grants) {
      this.visit();
      this.grants.add(
        this.catalog.resolve(
          parseSymbol(type, "/genesisTypes"),
          "type",
          this.ir.context,
          "/genesisTypes",
        ).id,
      );
    }
    for (const role of this.ir.entities) {
      this.visit();
      this.roleIds.add(role.id);
      this.requests.set(role.id, role);
      // Admission also resolves a named subject's exact design. Its registered type is
      // guaranteed even when the director declared a broader interface for the role.
      const design =
        role.design === undefined
          ? undefined
          : this.catalog.resolve(role.design, "design", this.ir.context, "/constructive/design")
              .design;
      this.types.set(role.id, design?.type ?? role.type);
      this.declarations.push(this.node("role", role.id, [role.id], [role.id], ""));
    }
    // Reserve direct IDs first; a conjunct may name the same obligation as a later
    // authored root. In either order, the original constraint remains independently verified.
    const compound: Constraint[] = [];
    for (const constraint of this.ir.constraints) {
      this.visit();
      const { id, expression } = constraint;
      this.constraintIds.add(id);
      if (constraint.strength === "hard" && this.seedCall(expression, id)) continue;
      this.node("constraint", id, [id], []);
      if (constraint.strength === "hard") compound.push(constraint);
    }
    for (const { id, expression } of compound) {
      const complete = collectPositiveTerms(
        expression,
        (term) => this.seedCall(term, id, true),
        (operation) => program.has(operation) || (this.requiredInterfaces?.has(operation) ?? false),
        this.visit,
      );
      if (!complete) throw new Incomplete("UnsupportedExpression");
    }
  }

  /** @param term - A positive ground fragment. @param root - Original hard requirement.
   * @param nested - Whether the enclosing conjunction owns the original ID.
   * @returns Whether the fragment is a plain constructive operation. */
  private seedCall(term: Term, root: LocalId, nested = false): boolean {
    if (
      term.kind !== "call" ||
      term.connective ||
      term.args.length > 2 ||
      !term.args.every(identity)
    )
      return false;
    const args = term.args.map((t) => t.ref);
    const key = canonicalJson([term.op, args]);
    const prior = this.calls.get(key);
    if (prior) {
      // Root constraints are ordered by ID on admission. Repetition inside a single
      // conjunction must not duplicate evidence of that root.
      prior.roots.add(root);
      return true;
    }
    const id = nested ? this.allocate(key, "require.", this.constraintIds) : root;
    if (nested) this.addedConstraints.push({ id, strength: "hard", expression: term });
    const goal = this.node("constraint", id, [root], args, term.op);
    this.indexCall(key, goal);
    const [first, second] = args;
    if (first === undefined) return true;
    const permitted =
      second === undefined
        ? [[canonicalJson([term.op]), first] as const]
        : [
            [canonicalJson([term.op, 0, first]), second] as const,
            [canonicalJson([term.op, 1, second]), first] as const,
          ];
    for (const [address, member] of permitted) {
      const row = this.authoredEdges.get(address) ?? new Map<LocalId, Goal>();
      row.set(member, goal);
      this.authoredEdges.set(address, row);
    }
    return true;
  }

  private node(
    kind: GoalReference["kind"],
    id: LocalId,
    roots: LocalId[],
    args: readonly LocalId[],
    operation?: string,
    parent?: SupportLink,
  ): Goal {
    const goal = {
      ref: { kind, id },
      roots: new Set(roots),
      args,
      supports: new Map<string, SupportLink>(),
      authoredBindings: new Map<string, AuthoredSlotBinding>(),
      used: false,
      ...(operation !== undefined && { operation }),
      ...(parent && { parent }),
    };
    if (kind === "role") this.roles.set(id, goal);
    if (operation !== undefined) {
      this.pending.add(goal);
      for (const role of args) {
        this.visit();
        const dependents = this.affected.get(role) ?? new Set<Goal>();
        dependents.add(goal);
        this.affected.set(role, dependents);
      }
    }
    this.nodes.push(goal);
    return goal;
  }

  /** The hash merely abbreviates a full interned semantic key. A user-controlled name or hash
   * collision probes another unused ID and can never capture a role or replace a constraint. */
  private allocate(key: string, prefix: string, reserved: Set<LocalId>): LocalId {
    const base = prefix + fold(0x811c9dc5, encoder.encode(key)).toString(36);
    for (let suffix = 0; ; suffix++) {
      this.visit();
      const id = parseLocalId(suffix ? base + "." + String(suffix) : base, "/constructive");
      if (!reserved.has(id)) {
        reserved.add(id);
        return id;
      }
    }
  }

  /** Add a nonredundant support. Walking parents only for already-consumed targets detects
   * cycles even when two pre-existing roots acquire edges through independent rules. */
  private support(target: Goal, link: SupportLink): void {
    this.visit();
    const key = canonicalJson([link.rule, link.source.ref, link.premises.map((p) => p.ref)]);
    if (target.supports.has(key)) return;
    if (target === link.source || link.premises.includes(target))
      throw new Incomplete("UnsupportedCycle");
    if (target.used) {
      const pending = [link.source, ...link.premises];
      const seen = new Set<Goal>();
      while (pending.length) {
        this.visit();
        const current = pending.pop();
        if (!current || seen.has(current)) continue;
        if (current === target) throw new Incomplete("UnsupportedCycle");
        seen.add(current);
        for (const parent of current.supports.values()) {
          this.visit();
          pending.push(parent.source, ...parent.premises);
        }
      }
    }
    target.supports.set(key, link);
    link.source.used = true;
    for (const premise of link.premises) premise.used = true;
  }

  /** Select once per owner/slot, including the fresh fallback. A later proof or
   * another rule sharing this slot can add provenance but cannot rebind its identity.
   * @param key - Qualified slot and owner. @param candidates - Ranked eligible identities.
   * @param fallback - Include an independent F03 role as the last choice.
   * @returns The selected declaration/assignment, or an empty set for the fallback. */
  private select(
    key: string,
    candidates: readonly SlotCandidate[],
    fallback: boolean,
  ): SlotCandidate[] {
    if (!this.choose) throw new Incomplete("AmbiguousSlot");
    if (!this.selections.has(key)) {
      const count = candidates.length + Number(fallback);
      const index = this.choose(key, count);
      if (!Number.isSafeInteger(index) || index < 0 || index >= count)
        throw new Incomplete("AmbiguousSlot");
      this.selections.set(key, candidates[index] ?? null);
    }
    const selected = this.selections.get(key);
    if (!selected) return [];
    for (const candidate of candidates) {
      this.visit();
      if (candidate.role === selected.role) return [candidate];
    }
    throw new Incomplete("AmbiguousSlot");
  }

  /** Collect all candidate authored endpoints, preserving their pins and exact source edges.
   * Multiple independent roots can cover an existential without choosing which becomes a
   * preferred member. Further requirements on one selected endpoint require a real choice. */
  private authoredSlots(owner: LocalId | undefined, slot: ConstructiveSlot): SlotCandidate[] {
    const via = slot.satisfiedBy;
    const found: SlotCandidate[] = [];
    const key = canonicalJson([owner ?? null, slot.key]);
    if (via === undefined) return found;
    const candidates = this.authoredEdges.get(
      canonicalJson(
        via.ownerArgument === undefined
          ? [via.operation]
          : [via.operation, via.ownerArgument, owner],
      ),
    );
    for (const [member, edge] of candidates ?? []) {
      this.visit();
      const types = this.matches(member, slot.type);
      if (types.length)
        found.push({
          role: member,
          edge,
          ...(types[0] && { typeProofs: types.filter((p): p is Goal => p !== undefined) }),
        });
    }
    // Only exact type predicates admit this converse. A declared tool does
    // not imply any particular activity or a service edge to another role.
    // An explicit assignment always has precedence over type-only coverage.
    if (
      this.coverDeclaredInterfaces &&
      !found.length &&
      slot.owner === "scope" &&
      this.requiredInterfaces?.get(via.operation) === slot.type
    ) {
      for (const edge of this.declarations) {
        this.visit();
        const role = edge.ref.id;
        const declared = this.types.get(role);
        if (declared && this.catalog.isSubtype(declared, slot.type)) found.push({ role, edge });
      }
      // Activating a dormant capability can introduce additional requirements.
      // Existing active uses have priority. Never equip every idle implementation
      // or pick a particular owner arbitrarily when the choice matters.
      const fresh = this.freshScopeAlternative && slot.reuse === "new" && this.choose !== undefined;
      if (found.length && (found.length > 1 || fresh) && this.demands.has(via.operation)) {
        const active = found.filter(({ role }) => {
          this.visit();
          return (
            this.requests.get(role)?.type === slot.type ||
            this.calls.has(canonicalJson([via.operation, [role]]))
          );
        });
        if (active.length) return active;
        // Type-only coverage by a dormant declaration cannot prove its
        // downstream use. The last digit falls through to the ordinary
        // fresh slot, which still checks its own exact genesis authority.
        return this.select(key, found, fresh);
      }
    }
    if (found.length || !this.choose || slot.reuse === "new") return found;
    // Reuse is a branch decision. Bare membership never creates a positive edge.
    // Existing-only slots can select a compatible declared role that can itself bind
    // existing stock. The final symbolic slot remains available for F03/World lookup.
    const free: typeof found = [],
      shared: typeof found = [];
    for (const edge of this.declarations) {
      this.visit();
      const role = edge.ref.id;
      const types = this.matches(role, slot.type);
      if (!types.length) continue;
      if (slot.reuse === "existing-only" && this.requests.get(role)?.reuse === "new") continue;
      const occupied =
        role === owner ||
        (via.ownerArgument !== undefined &&
          this.participants.has(canonicalJson([via.operation, 1 - via.ownerArgument, role])));
      (occupied ? shared : free).push({
        role,
        edge,
        ...(types[0] && { typeProofs: types.filter((p): p is Goal => p !== undefined) }),
      });
    }
    if (!free.length && !shared.length) return found;
    const selected = this.select(key, [...free, ...shared], true);
    if (
      slot.reuse === "existing-only" &&
      selected[0] &&
      this.requests.get(selected[0].role)?.reuse === "bind-compatible"
    )
      this.existingOnly.add(selected[0].role);
    return selected;
  }

  /** A single symbolic slot per (owner, key) across all rule supports. Actual entities are
   * chosen later by the same F03 search and fresh scopes as any director-declared role. */
  private slot(slot: ConstructiveSlot, owner: LocalId | undefined, link: SupportLink): Goal {
    const key = canonicalJson([owner ?? null, slot.key]);
    let goal = this.slots.get(key);
    if (!goal) {
      for (
        let cursor: SupportLink | undefined = link.source.parent;
        cursor;
        cursor = cursor.source.parent
      ) {
        this.visit();
        if (cursor.rule === link.rule) throw new Incomplete("UnsupportedCycle");
      }
      if (this.types.size >= this.maxRoles) throw new Incomplete("BudgetExceeded");
      let reuse = slot.reuse;
      if (reuse !== "existing-only") {
        let allowed = false;
        for (const grant of this.grants) {
          this.visit();
          if (this.catalog.isSubtype(grant, slot.type)) {
            allowed = true;
            break;
          }
        }
        if (!allowed) {
          if (reuse === "new") throw new Incomplete("GenesisDenied");
          reuse = "existing-only";
        }
      }
      const id = this.allocate(key, "role.", this.roleIds);
      const role = { id, type: slot.type, reuse };
      this.types.set(id, slot.type);
      this.requests.set(id, role);
      this.addedRoles.push(role);
      goal = this.node("role", id, [], [id], "", link);
      this.slots.set(key, goal);
    }
    this.support(goal, link);
    return goal;
  }

  /** Intern mandatory operation applications; verification receives their original signatures. */
  private require(operation: string, args: readonly LocalId[], link: SupportLink): void {
    const key = canonicalJson([operation, args]);
    let goal = this.calls.get(key);
    if (!goal) {
      const id = this.allocate(key, "require.", this.constraintIds);
      const terms: Term[] = args.map((ref) => ({
        kind: "role",
        domain: { kind: "entity" },
        path: [],
        owners: [],
        ref,
      }));
      this.addedConstraints.push({
        id,
        strength: "hard",
        expression: { kind: "call", op: operation, domain: { kind: "boolean" }, args: terms },
      });
      goal = this.node("constraint", id, [], args, operation, link);
      this.indexCall(key, goal);
    }
    this.support(goal, link);
  }

  /**
   * Local positive implications can feed the same existential agenda as pack rules.
   * A mandatory direct edge is a premise of the proposed solution only. Host verification
   * must replay the local rule against concrete endpoints and independently prove the edge.
   * @param source - An authored or inferred membership on the current branch.
   */
  private localRequirements(source: Goal): void {
    const [owner, member] = source.args;
    if (!owner || !member || !source.operation || !this.positiveMemberships?.has(source.operation))
      return;
    for (const rule of this.ir.rules) {
      this.visit();
      const scope = rule.collection;
      if (scope.ownerKind !== "role" || scope.owner !== owner || scope.via !== source.operation)
        continue;
      const types = this.matches(member, scope.type);
      if (!types.length) continue;
      // Never turn property reads, approximate comparisons, disjunction or a measured
      // condition into a symbolic assumption. They still go to the ordinary evaluator.
      const endpoints = (term: Term) => {
        if (term.kind !== "call" || term.connective || term.args.length > 2) return;
        const args: LocalId[] = [];
        for (const operand of term.args) {
          this.visit();
          if (identity(operand)) args.push(operand.ref);
          else if (
            operand.kind === "variable" &&
            operand.binding === rule.binding &&
            !operand.path.length
          )
            args.push(member);
          else return;
        }
        return args;
      };
      let guard: Goal | undefined;
      if (rule.guard) {
        const args = endpoints(rule.guard);
        if (!args || rule.guard.kind !== "call" || !this.positiveMemberships.has(rule.guard.op))
          continue;
        const key = canonicalJson([rule.guard.op, args]);
        guard = this.calls.get(key);
        if (!guard) {
          const row = this.awaiting.get(key) ?? new Set<Goal>();
          row.add(source);
          this.awaiting.set(key, row);
          continue;
        }
      }
      for (const effect of rule.derive) {
        this.visit();
        const term = effect.expression;
        if (
          effect.strength !== "hard" ||
          term.kind !== "call" ||
          !(this.activations.has(term.op) || this.requiredInterfaces?.has(term.op))
        )
          continue;
        const args = endpoints(term);
        if (!args) continue;
        for (const type of types) {
          this.visit();
          const premises = [guard, type].filter((p): p is Goal => p !== undefined);
          this.require(term.op, args, this.link(rule.id, source, premises));
        }
      }
    }
  }

  private fire(rule: PreparedRule, trigger: Goal): void {
    let source = trigger;
    this.visit();
    const bindings: Partial<Record<ConstructiveEndpoint, LocalId>> = {};
    const match = rule.match;
    let ownerProofs: readonly (Goal | undefined)[] = [undefined];
    let memberProofs: readonly (Goal | undefined)[] = [undefined];
    if (match.kind !== "scope") {
      const [owner, member] = trigger.args;
      const first = owner && this.types.get(owner);
      if (!owner || !first) throw new Error("Missing admitted constructive operand");
      if (match.kind === "role" && match.requestedBy !== undefined) {
        const activeByDeclaration = this.requests.get(owner)?.type === match.type;
        if (trigger.ref.kind === "role") {
          if (!activeByDeclaration) return;
        } else {
          if (activeByDeclaration) return;
          const declaration = this.roles.get(owner);
          if (!declaration) throw Error("Missing constructive owner");
          source = declaration;
          // The requestedBy registration guarantees this very marker entails the
          // interface. Other incidental narrowings are not needed for this trigger.
          ownerProofs = [trigger];
        }
      } else
        ownerProofs = this.matches(owner, match.kind === "role" ? match.type : match.ownerType);
      bindings.owner = owner;
      if (match.kind === "relation") {
        if (!member || !this.types.has(member)) throw new Error("Missing admitted relation member");
        memberProofs = this.matches(member, match.memberType);
        bindings.member = member;
      }
    }
    for (const left of ownerProofs) {
      for (const right of memberProofs) {
        this.visit();
        const premises = [left, right].filter((p): p is Goal => p !== undefined && p !== source);
        this.emit(rule, { ...bindings }, this.link(rule.id, source, premises));
      }
    }
  }

  /** Canonicalize a conjunction of premises. Alternatives are separate support
   * links. The primary trigger and repeated endpoints must occur only once. */
  private link(rule: string, source: Goal, premises: readonly Goal[]): SupportLink {
    return {
      rule,
      source,
      premises: [...new Set(premises)]
        .filter((p) => p !== source)
        .sort((a, b) => compare(a.ref.kind, b.ref.kind) || compare(a.ref.id, b.ref.id)),
    };
  }

  /** Bind all suppliers *once* per activation. Several explicit compatible edges can jointly
   * witness a bare existential. Only reading that supplier in a further effect or ownership
   * expression needs a particular choice. Alternative search then reuses that same identity.
   * @param rule - Validated suppliers in parent order. @param bindings - This firing's identities.
   * @param link - Independent sufficient activation.
   * @returns Branch-local role lookup and the proof combinations for each consumed tuple. */
  private ground(
    rule: PreparedRule,
    bindings: Partial<Record<ConstructiveEndpoint, LocalId>>,
    link: SupportLink,
  ) {
    const authored = new Map<SlotEndpoint, { key: string; candidates: SlotCandidate[] }>();
    /** @param endpoint - A declared formal. @returns The single chosen role in this branch. */
    const bound = (endpoint: ConstructiveEndpoint): LocalId => {
      const known = bindings[endpoint];
      if (known) return known;
      const row = isSlotEndpoint(endpoint) && authored.get(endpoint);
      if (!row) throw new Error("Unbound constructive endpoint");
      row.candidates = this.select(row.key, row.candidates, false);
      const selected = row.candidates[0];
      if (!selected) throw new Incomplete("AmbiguousSlot");
      bindings[endpoint] = selected.role;
      return selected.role;
    };
    /** Stream the product of independent proofs, never a Cartesian array of all possibilities.
     * @param parameters - Exact references read by this output.
     * @param accept - Emit one support after all of these suppliers have sufficient evidence. */
    const supports = (
      parameters: readonly ConstructiveEndpoint[],
      accept: (cause: SupportLink) => void,
    ) => {
      const selected: SlotCandidate[] = [];
      for (const name of new Set(parameters)) {
        if (!isSlotEndpoint(name)) continue;
        const row = authored.get(name);
        if (!row) continue;
        bound(name);
        const candidate = row.candidates[0];
        if (candidate) selected.push(candidate);
      }
      if (!selected.length) {
        accept(link);
        return;
      }
      const premises = [...link.premises];
      /** @param index - Next selected supplier. Recursion depth is bounded by the slot ceiling. */
      const visit = (index: number): void => {
        const next = selected[index];
        if (!next) {
          accept(this.link(link.rule, link.source, premises));
          return;
        }
        const start = premises.length;
        for (const proof of next.typeProofs ?? [undefined]) {
          this.visit();
          premises.push(next.edge);
          if (proof) premises.push(proof);
          visit(index + 1);
          premises.length = start;
        }
      };
      visit(0);
    };
    for (const [name, slot] of rule.suppliers) {
      const owner = slot.owner === "scope" ? undefined : bound(slot.owner);
      const candidates = this.authoredSlots(owner, slot);
      if (!candidates.length) {
        const parents = slot.owner === "scope" ? [] : [slot.owner];
        supports(parents, (cause) => {
          bindings[name] = this.slot(slot, owner, cause).ref.id;
        });
        continue;
      }
      for (const { role, edge, typeProofs } of candidates) {
        const assignment: AuthoredSlotBinding = {
          rule: rule.id,
          slot: slot.key,
          ...(owner && { owner }),
          role,
          edge: edge.ref,
          ...(typeProofs && { typeProofs: typeProofs.map((proof) => proof.ref) }),
        };
        const key = canonicalJson([rule.id, slot.key, owner ?? null, role, edge.ref]);
        link.source.authoredBindings.set(key, assignment);
      }
      authored.set(name, { key: canonicalJson([owner ?? null, slot.key]), candidates });
      const single = candidates[0];
      if (candidates.length === 1 && single) bindings[name] = single.role;
    }
    return { authored, bound, supports };
  }

  /** @param rule - Activated catalog program. @param bindings - Exact endpoints on this branch.
   * @param link - One independently sufficient justification for this firing. */
  private emit(
    rule: PreparedRule,
    bindings: Partial<Record<ConstructiveEndpoint, LocalId>>,
    link: SupportLink,
  ): void {
    const { authored, bound, supports } = this.ground(rule, bindings, link);
    outputs: for (const out of rule.require ?? []) {
      this.visit();
      for (const name of out.args) {
        if (!isSlotEndpoint(name)) continue;
        const row = authored.get(name);
        if (!row) continue;
        const slot = rule.suppliers.get(name);
        // Reify only the unary marker implied by certified scope membership.
        if (
          slot?.owner === "scope" &&
          assignsSlot(slot, out, name) &&
          row.candidates[0]?.edge.ref.kind === "role"
        ) {
          for (const { role, edge } of row.candidates) {
            this.visit();
            this.require(
              out.operation,
              [role],
              this.link(link.rule, link.source, [...link.premises, edge]),
            );
          }
          continue outputs;
        }
        // Compare grounded calls, including direction and aliases. An authored source
        // is already checked independently and cannot become a proof of itself.
        if (
          row.candidates.every(({ role, edge }) => {
            this.visit();
            return (
              edge.operation === out.operation &&
              edge.args.length === out.args.length &&
              out.args.every(
                (endpoint, i) => edge.args[i] === (endpoint === name ? role : bound(endpoint)),
              )
            );
          })
        )
          continue outputs;
      }
      const args = out.args.map(bound);
      supports(out.args, (cause) => {
        this.require(out.operation, args, cause);
      });
    }
    for (const { constraint, slots } of rule.templates) {
      this.visit();
      const expression = instantiate(constraint.expression, bound, this.visit);
      // A scoped override selects the first supplier read by the predicate. The
      // complete tuple, including every other supplier, determines its grounding.
      const supplied = slots.map(bound);
      const target = supplied[0] ?? bindings.member ?? bindings.owner;
      const key = canonicalJson([
        rule.id,
        constraint.id,
        bindings.owner ?? null,
        bindings.member ?? null,
        supplied,
      ]);
      let goal = this.predicates.get(key);
      if (!goal) {
        const id = this.allocate(key, "effect.", this.constraintIds);
        const grounded = { ...constraint, id, expression };
        this.addedConstraints.push(grounded);
        goal = this.node("constraint", id, [], [], undefined, link);
        this.predicates.set(key, goal);
        if (grounded.strength === "default")
          this.defaults.push({
            rule: rule.id,
            effect: constraint.id,
            constraint: grounded,
            reads: [bindings.owner, bindings.member, ...supplied].filter(
              (ref): ref is LocalId => ref !== undefined,
            ),
            ...(target && { target }),
          });
      }
      const output = goal;
      supports(slots, (cause) => {
        this.visit();
        this.support(output, cause);
        // Only logical consequences of a mandatory expression may seed the next
        // stratum. Never infer a positive trigger from a preference or a disjunction.
        if (
          constraint.strength === "hard" &&
          !collectPositiveTerms(
            expression,
            (term) => {
              if (
                term.kind !== "call" ||
                term.connective ||
                !term.args.every(identity) ||
                term.args.length > 2
              )
                return false;
              if (!this.activations.has(term.op) && !this.requiredInterfaces?.has(term.op))
                return true;
              this.require(
                term.op,
                term.args.map((a) => a.ref),
                cause,
              );
              return true;
            },
            (op) => this.activations.has(op) || !!this.requiredInterfaces?.has(op),
            this.visit,
          )
        )
          throw new Incomplete("UnsupportedExpression");
      });
    }
  }

  /** Saturate only positive interned nodes and return a detached provenance graph. */
  public run(program: ReadonlyMap<string, readonly PreparedRule[]>, grants: readonly string[]) {
    for (const operation of program.keys()) this.activations.add(operation);
    for (const { match } of program.get("") ?? []) {
      if (match.kind === "role" && match.requestedBy !== undefined) {
        this.visit();
        if (this.requiredInterfaces?.get(match.requestedBy) !== match.type)
          throw new RangeError("Missing requested interface contract");
        this.demands.add(match.requestedBy);
      }
    }
    this.seed(grants, program);
    // Settle non-allocating implications first. An authored edge can already cover
    // an existential once an independent rule supplies its missing type premise;
    // allocating (or denying) a fresh role before that proof would be premature.
    const existential = new Set<Goal>();
    while (this.pending.size || existential.size) {
      for (const node of this.pending) {
        this.pending.delete(node);
        this.visit();
        this.localRequirements(node);
        for (const rule of program.get(node.operation ?? "") ?? []) {
          this.visit();
          if (rule.slot) existential.add(node);
          else this.fire(rule, node);
        }
      }
      const next = existential.values().next();
      if (!next.done) {
        const node = next.value;
        existential.delete(node);
        for (const rule of program.get(node.operation ?? "") ?? []) {
          this.visit();
          if (rule.slot) this.fire(rule, node);
        }
      }
    }
    const ir =
      !this.addedRoles.length && !this.addedConstraints.length && !this.existingOnly.size
        ? this.ir
        : freezeData({
            ...this.ir,
            entities: [...this.ir.entities, ...this.addedRoles]
              .map((role) =>
                this.existingOnly.has(role.id)
                  ? { ...role, reuse: "existing-only" as const }
                  : role,
              )
              .sort((a, b) => compare(a.id, b.id)),
            constraints: [...this.ir.constraints, ...this.addedConstraints].sort((a, b) =>
              compare(a.id, b.id),
            ),
          });
    const provenance = this.nodes
      .map((n) => ({
        ...n.ref,
        roots: [...n.roots].sort(compare),
        ...(n.authoredBindings.size && { authoredBindings: [...n.authoredBindings.values()] }),
        supports: [...n.supports]
          .sort(([a], [b]) => compare(a, b))
          .map(([, link]) => ({
            rule: link.rule,
            source: link.source.ref,
            ...(link.premises[0] && { via: link.premises[0].ref }),
            ...(link.premises.length > 1 && { also: link.premises.slice(1).map((p) => p.ref) }),
          })),
      }))
      .sort((a, b) => compare(a.kind, b.kind) || compare(a.id, b.id));
    return { ir, provenance };
  }
}

/** A checked default is replaceable only on its selected branch-local role. */
export interface ConstructiveDefault {
  readonly rule: string;
  readonly effect: LocalId;
  readonly constraint: Constraint;
  readonly target?: LocalId;
  /** Only these matched roles affect this grounding. Unrelated assignments may vary. */
  readonly reads: readonly LocalId[];
}

/** Runtime receipts prevent a string allowlist or forged/spread result from completing unseen catalog rules. */
const prepared = new WeakMap<
  ExpandedConstructiveGoals,
  {
    readonly catalog: Catalog;
    readonly rules: ReadonlySet<string>;
    readonly defaults: readonly ConstructiveDefault[];
  }
>();

/** Verify the exact pinned expansion used for this session. A host may add scoped ordinary
 * override evidence without changing immutable inputs to constructive matches.
 * @param result - Original successful closure object.
 * @param ir - IR being solved by the normal logical session.
 * @param catalog - Exact loaded catalog.
 * @returns The constructive programs actually covered by that closure.
 */
export function coveredConstructiveRules(
  result: ExpandedConstructiveGoals,
  ir: GenerationIR,
  catalog: Catalog,
): ReadonlySet<string> {
  const receipt = prepared.get(result);
  const expected = result.ir;
  if (
    !receipt ||
    receipt.catalog !== catalog ||
    expected.world !== ir.world ||
    expected.timeline !== ir.timeline ||
    expected.catalog !== ir.catalog ||
    expected.commandId !== ir.commandId ||
    expected.effectiveSeed !== ir.effectiveSeed ||
    expected.expectedRevision !== ir.expectedRevision ||
    expected.context !== ir.context ||
    expected.scope !== ir.scope ||
    expected.shapes !== ir.shapes ||
    expected.commit !== ir.commit ||
    expected.rules !== ir.rules ||
    expected.entities !== ir.entities ||
    expected.constraints !== ir.constraints
  )
    throw new RangeError("Constructive closure does not cover this logical session");
  return receipt.rules;
}

/** @param result - Already checked closure. @returns Trusted default origins only for this receipt. */
export function constructiveDefaults(
  result: ExpandedConstructiveGoals,
): readonly ConstructiveDefault[] {
  return prepared.get(result)?.defaults ?? [];
}

/**
 * Saturate the admitted role/constraint schema with trusted, typed positive catalog effects.
 * This synchronous preparation owns no World facts. Expanded predicates are obligations for
 * the normal semantic and physical verifiers, and a failed attempt publishes no partial graph.
 * @param ir - Immutable output of the existing generation gateway.
 * @param catalog - Its exact loaded catalog.
 * @param rules - Installed constructive programs pinned with the pack.
 * @param options - Independent host authority, work limits, cancellation and telemetry.
 * @param choose - Optional branch-local selector for authorized provisional alternatives.
 * @returns Effective IR and support graph, or a classified unresolved outcome.
 */
export function expandConstructiveBranch(
  ir: GenerationIR,
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  options: ConstructiveOptions,
  choose?: (key: string, count: number) => number,
): ConstructiveExpansion {
  const maxWork = options.maxWork ?? 100_000,
    maxRoles = options.maxRoles ?? 128;
  if (
    !Number.isSafeInteger(maxWork) ||
    maxWork < 0 ||
    !Number.isSafeInteger(maxRoles) ||
    maxRoles < 0
  )
    throw new RangeError("Invalid constructive closure limits");
  let work = 0;
  const visit = () => {
    if (options.signal?.aborted) throw new Incomplete("Cancelled");
    if (work >= maxWork) throw new Incomplete("BudgetExceeded");
    work++;
  };
  return observeLogical(
    options.instrumentation,
    "solver.goals.expand",
    (): ConstructiveExpansion => {
      try {
        visit();
        const program = constructiveProgram(rules, ir, catalog, visit);
        const agenda = new GoalAgenda(
          ir,
          catalog,
          Math.min(maxRoles, 128),
          visit,
          options.requiredInterfaces,
          options.coverDeclaredInterfaces,
          options.positiveMemberships,
          options.freshScopeAlternative === true && !options.retainChoices,
          choose,
        );
        const data = agenda.run(program, options.genesisTypes);
        const result = freezeData({ kind: "Expanded" as const, ...data, work });
        prepared.set(result, {
          catalog,
          rules: new Set(rules.map((rule) => rule.id)),
          defaults: freezeData(agenda.defaults),
        });
        return result;
      } catch (error) {
        if (!(error instanceof Incomplete)) throw error;
        return { kind: "Unresolved", reason: error.reason, work };
      }
    },
    (result) => ({
      reason:
        result.kind === "Expanded"
          ? "Prepared"
          : result.reason === "Cancelled"
            ? "Cancelled"
            : "Unresolved",
      attributes: {
        "scenurgy.solver.goal_visits": work,
        "scenurgy.solver.goal_nodes": result.kind === "Expanded" ? result.provenance.length : 0,
      },
    }),
  );
}

/** Expand unambiguous constructive obligations; callers that can test physical
 * alternatives use expandConstructiveAlternatives. Both use the same branch evaluator.
 * @param ir - Admitted immutable roots. @param catalog - Exact catalog lock.
 * @param rules - Trusted programs. @param options - Grants, limits and instrumentation.
 * @returns Closed graph or the reason this deterministic expansion stopped. */
export function expandConstructiveGoals(
  ir: GenerationIR,
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  options: ConstructiveOptions,
): ConstructiveExpansion {
  return expandConstructiveBranch(ir, catalog, rules, options);
}
