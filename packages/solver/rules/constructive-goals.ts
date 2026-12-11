import { canonicalJson, freezeData, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, Constraint, GenerationIR, LocalId, Role, Term } from "@scenurgy/contracts";
import { observeLogical } from "../solving/instrumentation";
import type { LogicalInstrumentation } from "../solving/instrumentation";
import { fold } from "../solving/ties";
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
  /** The authored assignment or interface requirement supporting this activation. */
  readonly via?: GoalReference;
}

/** An authored declaration or relation/role pair that covers a requested existential slot in the provisional IR. */
export interface AuthoredSlotBinding {
  readonly rule: string;
  readonly slot: string;
  /** Omitted when the command scope owns the slot. */
  readonly owner?: LocalId;
  readonly role: LocalId;
  readonly edge: GoalReference;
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
  /** Trusted unary hard roots that require an additional role interface. These
   * refine matching and slot reuse only. Offer search must verify every root. */
  readonly requiredInterfaces?: ReadonlyMap<string, string>;
  /** Opt in only when declared membership also entails the corresponding unary
   * interface marker. Higher-level activities and binary assignments need their own roots. */
  readonly coverDeclaredInterfaces?: boolean;
  /** Maximum total role declarations, including authored roots, within the F03 ceiling of 128. */
  readonly maxRoles?: number;
  /** Cumulative indexing, matching, dependency traversal and output work. Default 100,000. */
  readonly maxWork?: number;
  readonly signal?: AbortSignal;
  readonly instrumentation?: LogicalInstrumentation;
}

/** No partial graph escapes an unresolved expansion. None of these reasons is a refutation. */
export type ConstructiveFailure =
  | "BudgetExceeded"
  | "GenesisDenied"
  | "Cancelled"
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
  readonly via?: Goal;
}

/** Only fresh goals enter the agenda. Later proofs for an existing goal attach to its node. */
interface Goal {
  readonly ref: GoalReference;
  readonly roots: LocalId[];
  readonly supports: Map<string, SupportLink>;
  readonly authoredBindings: AuthoredSlotBinding[];
  /** Bare role or operation trigger and ordered endpoints. Undefined for root-only expressions. */
  readonly operation?: string;
  readonly args: readonly LocalId[];
  /** First discovering support, for tracking unsupported unbounded existential recursion. */
  readonly parent?: SupportLink;
  /** A goal with no dependents cannot close a support cycle when adding a new parent. */
  used: boolean;
}

const encoder = new TextEncoder();
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** A bare symbolic entity endpoint, never a computed property or lexical variable. */
function identity(term: Term): term is Extract<Term, { kind: "role" }> {
  return term.kind === "role" && term.domain.kind === "entity" && term.path.length === 0;
}

/** One bounded immutable-root rebuild, with no World reads or writes. */
class GoalAgenda {
  private readonly nodes: Goal[] = [];
  private readonly types = new Map<LocalId, string>();
  private readonly declarations: Goal[] = [];
  private readonly roles = new Map<LocalId, Goal>();
  private readonly demands = new Set<string>();
  private readonly additional = new Map<LocalId, Map<string, Goal>>();
  private readonly calls = new Map<string, Goal>();
  private readonly slots = new Map<string, Goal>();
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
  ) {}

  /** @param role - Admitted operand. @param expected - Required catalog interface.
   * @returns The declared type guard or its additional, explicitly required root.
   * A merely eligible subtype must never trigger incidental provider capabilities. */
  private matches(role: LocalId, expected: string): Goal | true | false {
    const declared = this.types.get(role);
    if (declared && this.catalog.isSubtype(declared, expected)) return true;
    for (const [type, source] of this.additional.get(role) ?? []) {
      this.visit();
      if (this.catalog.isSubtype(type, expected)) return source;
    }
    return false;
  }

  /** Reserve every root name before allocating any symbolic slot; duplicate authored predicates
   * retain each source ID even though downstream rules need to inspect the normalized goal once. */
  private seed(grants: readonly string[]): void {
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
    for (const constraint of this.ir.constraints) {
      this.visit();
      const { id, expression } = constraint;
      this.constraintIds.add(id);
      if (
        constraint.strength !== "hard" ||
        expression.kind !== "call" ||
        expression.args.length > 2 ||
        !expression.args.every(identity)
      ) {
        this.node("constraint", id, [id], []);
        continue;
      }
      const args = expression.args.map((term) => term.ref);
      const key = canonicalJson([expression.op, args]);
      const prior = this.calls.get(key);
      if (prior) {
        prior.roots.push(id);
        continue;
      }
      const goal = this.node("constraint", id, [id], args, expression.op);
      this.calls.set(key, goal);
      const [first, second] = args;
      if (first !== undefined && second === undefined) {
        // Index all authored hard requirements before firing any rule. The same
        // role may need several independent services without changing its identity.
        const required = this.requiredInterfaces?.get(expression.op);
        if (required !== undefined) {
          const type = this.catalog.resolve(
            parseSymbol(required, "/requiredInterfaces"),
            "type",
            this.ir.context,
            "/requiredInterfaces",
          ).id;
          const row = this.additional.get(first) ?? new Map<string, Goal>();
          if (!row.has(type)) row.set(type, goal);
          this.additional.set(first, row);
        }
        const address = canonicalJson([expression.op]);
        const row = this.authoredEdges.get(address) ?? new Map<LocalId, Goal>();
        row.set(first, goal);
        this.authoredEdges.set(address, row);
      } else if (first !== undefined && second !== undefined) {
        // Index only admitted hard roots for named-slot reuse. Inferred edges cannot
        // authorize merging unrelated fresh offers by virtue of their iteration order.
        for (const [index, owner, member] of [
          [0, first, second],
          [1, second, first],
        ] as const) {
          const address = canonicalJson([expression.op, index, owner]);
          const row = this.authoredEdges.get(address) ?? new Map<LocalId, Goal>();
          row.set(member, goal);
          this.authoredEdges.set(address, row);
        }
      }
    }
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
      roots,
      args,
      supports: new Map<string, SupportLink>(),
      authoredBindings: [],
      used: false,
      ...(operation !== undefined && { operation }),
      ...(parent && { parent }),
    };
    if (kind === "role") this.roles.set(id, goal);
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
    const key = canonicalJson([link.rule, link.source.ref, link.via?.ref ?? null]);
    if (target.supports.has(key)) return;
    if (target === link.source || target === link.via) throw new Incomplete("UnsupportedCycle");
    if (target.used) {
      const pending = link.via ? [link.source, link.via] : [link.source];
      const seen = new Set<Goal>();
      while (pending.length) {
        this.visit();
        const current = pending.pop();
        if (!current || seen.has(current)) continue;
        if (current === target) throw new Incomplete("UnsupportedCycle");
        seen.add(current);
        for (const parent of current.supports.values()) {
          this.visit();
          pending.push(parent.source);
          if (parent.via) pending.push(parent.via);
        }
      }
    }
    target.supports.set(key, link);
    link.source.used = true;
    if (link.via) link.via.used = true;
  }

  /** Collect all candidate authored endpoints, preserving their pins and exact source edges.
   * Multiple independent roots can cover an existential without choosing which becomes a
   * preferred member. Further requirements on one selected endpoint require a real choice. */
  private authoredSlots(
    owner: LocalId | undefined,
    slot: ConstructiveSlot,
  ): { role: LocalId; edge: Goal }[] {
    const via = slot.satisfiedBy;
    const found: { role: LocalId; edge: Goal }[] = [];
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
      if (this.matches(member, slot.type)) found.push({ role: member, edge });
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
      if (found.length > 1 && this.demands.has(via.operation)) {
        const active = found.filter(({ role }) => this.types.get(role) === slot.type);
        if (!active.length) throw new Incomplete("AmbiguousSlot");
        return active;
      }
    }
    return found;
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
      this.calls.set(key, goal);
    }
    this.support(goal, link);
  }

  private fire(rule: ConstructiveRule, trigger: Goal): void {
    let source = trigger;
    this.visit();
    const bindings: Partial<Record<ConstructiveEndpoint, LocalId>> = {};
    const match = rule.match;
    let supportingRoot: Goal | undefined;
    if (match.kind !== "scope") {
      const [owner, member] = source.args;
      const first = owner && this.types.get(owner);
      if (!owner || !first) throw new Error("Missing admitted constructive operand");
      if (match.kind === "role" && match.requestedBy !== undefined) {
        if (source.ref.kind === "role") {
          if (first !== match.type) return;
        } else {
          if (first === match.type) return; // Already triggered by its declaration.
          const declared = this.roles.get(owner);
          if (!declared) throw Error("Missing constructive owner");
          supportingRoot = source;
          source = declared;
        }
      }
      const applicable = this.matches(owner, match.kind === "role" ? match.type : match.ownerType);
      if (!applicable) return;
      if (applicable !== true && applicable !== source) supportingRoot ??= applicable;
      bindings.owner = owner;
      if (match.kind === "relation") {
        const second = member && this.types.get(member);
        if (!member || !second || !this.matches(member, match.memberType)) return;
        bindings.member = member;
      }
    }
    const bound = (endpoint: ConstructiveEndpoint): LocalId => {
      const id = bindings[endpoint];
      if (id === undefined) throw new Error("Unbound constructive endpoint");
      return id;
    };
    const link: SupportLink = {
      rule: rule.id,
      source,
      ...(supportingRoot && { via: supportingRoot }),
    };
    const slot = rule.slot;
    const outputs = rule.require ?? [];
    const ownerId = slot && slot.owner !== "scope" ? bound(slot.owner) : undefined;
    const authored = slot ? this.authoredSlots(ownerId, slot) : [];
    if (slot) {
      if (authored.length === 0) {
        bindings.slot = this.slot(slot, ownerId, link).ref.id;
      } else {
        for (const { role, edge } of authored) {
          source.authoredBindings.push({
            rule: rule.id,
            slot: slot.key,
            ...(ownerId && { owner: ownerId }),
            role,
            edge: edge.ref,
          });
        }
        const single = authored[0];
        if (authored.length === 1 && single) bindings.slot = single.role;
      }
    }
    for (const out of outputs) {
      this.visit();
      // Each matching authored edge is independently verified. A bare existential
      // is covered by any of them. Do not assign additional constraints to all
      // candidates or guess one identity for an endpoint-specific requirement.
      const usesAuthoredSlot = authored.length > 0 && out.args.includes("slot");
      if (usesAuthoredSlot) {
        // Reify the membership already implied by each covered declaration.
        // The ordinary verifier must still check it against the chosen offer.
        // Only this exact marker is entailed. Other effects still need a
        // unique binding below, even if every role has the right interface.
        if (slot && assignsSlot(slot, out) && authored[0]?.edge.ref.kind === "role") {
          for (const { role, edge } of authored) {
            this.visit();
            this.require(out.operation, [role], { ...link, via: edge });
          }
          continue;
        }
        // Lexical endpoints may alias the same role. Compare the grounded call,
        // including direction, so its own authored source never becomes a proof of itself.
        const covered = authored.every(({ role, edge }) => {
          this.visit();
          return (
            edge.operation === out.operation &&
            edge.args.length === out.args.length &&
            out.args.every(
              (endpoint, i) => edge.args[i] === (endpoint === "slot" ? role : bound(endpoint)),
            )
          );
        });
        if (covered) continue;
        if (authored.length !== 1) throw new Incomplete("AmbiguousSlot");
      }
      const selected = usesAuthoredSlot ? authored[0] : undefined;
      this.require(
        out.operation,
        out.args.map(bound),
        selected ? { ...link, via: selected.edge } : link,
      );
    }
  }

  /** Saturate only positive interned nodes and return a detached provenance graph. */
  public run(program: ReadonlyMap<string, readonly ConstructiveRule[]>, grants: readonly string[]) {
    for (const { match } of program.get("") ?? []) {
      if (match.kind === "role" && match.requestedBy !== undefined) {
        this.visit();
        if (this.requiredInterfaces?.get(match.requestedBy) !== match.type)
          throw new RangeError("Missing requested interface contract");
        this.demands.add(match.requestedBy);
      }
    }
    this.seed(grants);
    for (const node of this.nodes) {
      this.visit();
      if (node.operation !== undefined)
        for (const rule of program.get(node.operation) ?? []) this.fire(rule, node);
    }
    const ir =
      !this.addedRoles.length && !this.addedConstraints.length
        ? this.ir
        : freezeData({
            ...this.ir,
            entities: [...this.ir.entities, ...this.addedRoles].sort((a, b) => compare(a.id, b.id)),
            constraints: [...this.ir.constraints, ...this.addedConstraints].sort((a, b) =>
              compare(a.id, b.id),
            ),
          });
    const provenance = this.nodes
      .map((n) => ({
        ...n.ref,
        roots: n.roots,
        ...(n.authoredBindings.length && { authoredBindings: n.authoredBindings }),
        supports: [...n.supports]
          .sort(([a], [b]) => compare(a, b))
          .map(([, link]) => ({
            rule: link.rule,
            source: link.source.ref,
            ...(link.via && { via: link.via.ref }),
          })),
      }))
      .sort((a, b) => compare(a.kind, b.kind) || compare(a.id, b.id));
    return { ir, provenance };
  }
}

/** Runtime receipts prevent a string allowlist or forged/spread result from completing unseen catalog rules. */
const prepared = new WeakMap<
  ExpandedConstructiveGoals,
  { readonly catalog: Catalog; readonly rules: ReadonlySet<string> }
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

/**
 * Saturate the admitted role/constraint schema with trusted, typed positive catalog effects.
 * This synchronous preparation owns no World facts. Expanded predicates are obligations for
 * the normal semantic and physical verifiers, and a failed attempt publishes no partial graph.
 * @param ir - Immutable output of the existing generation gateway.
 * @param catalog - Its exact loaded catalog.
 * @param rules - Installed constructive programs pinned with the pack.
 * @param options - Independent host authority, work limits, cancellation and telemetry.
 * @returns Effective IR and support graph, or a classified unresolved outcome.
 */
export function expandConstructiveGoals(
  ir: GenerationIR,
  catalog: Catalog,
  rules: readonly ConstructiveRule[],
  options: ConstructiveOptions,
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
        const data = new GoalAgenda(
          ir,
          catalog,
          Math.min(maxRoles, 128),
          visit,
          options.requiredInterfaces,
          options.coverDeclaredInterfaces,
        ).run(program, options.genesisTypes);
        const result = freezeData({ kind: "Expanded" as const, ...data, work });
        prepared.set(result, { catalog, rules: new Set(rules.map((rule) => rule.id)) });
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
