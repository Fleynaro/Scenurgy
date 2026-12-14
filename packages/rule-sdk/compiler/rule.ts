import {
  canonicalJson,
  freezeData,
  packExpressions,
  parseSymbol,
  slotEndpoint,
  isSlotEndpoint,
} from "@scenurgy/contracts";
import type {
  CatalogScope,
  ConstraintDraft,
  LocalRule,
  LocalRuleDraft,
  RuleEffectSchema,
  SymbolDefinition,
} from "@scenurgy/contracts";
import type {
  ConstructiveEndpoint,
  ConstructiveRequirement,
  ConstructiveRule,
  ConstructiveSlot,
} from "@scenurgy/solver";
import type { GroupEffect, Predicate, Requirement } from "../authoring/effects";
import type { Demand, Entity, Existence, Member } from "../authoring/references";
import { bind, lookup, lower, operand } from "./lower";
import type { Bindings, Usage } from "./lower";

/** Human copy and eligibility belong to the declaration, outside the executable payload. */
interface Identity {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Stable module location, supplied by the pack. */
  readonly source?: string;
  /** Only for retaining a published manifest label independently of editorial copy. */
  readonly label?: string;
  readonly settings?: readonly string[];
}
type Effect = Requirement | GroupEffect;
type ObservationRule = Identity & {
  readonly match: Member<Entity>;
  readonly when?: Predicate;
  readonly then: readonly Effect[];
};
type DemandRule = Identity & {
  readonly match: Demand;
  readonly when?: Predicate;
  readonly then: readonly (Effect | Existence)[];
};
/** A typed pack declaration. Observation guards never authorize speculative creation. */
export type Rule = ObservationRule | DemandRule;

/** Read-only discovery data from the same traversal that emits the executable body. */
export interface RuleMetadata {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly source: string;
  readonly effects: readonly RuleEffectSchema[];
  /** Interfaces encountered in matches, groups and slots. */
  readonly types: readonly string[];
  /** Canonical operations that activate this declaration. */
  readonly triggers: readonly string[];
  /** Includes guards, nested predicates and aggregate operations. */
  readonly operations: readonly string[];
  /** Free formal names and their declared interfaces, never bound entity IDs. */
  readonly owners: Readonly<Record<string, string>>;
}
interface Published {
  readonly symbol: SymbolDefinition & { readonly effects: readonly RuleEffectSchema[] };
  readonly metadata: RuleMetadata;
}
export interface DemandProgram extends Published {
  readonly constructive: ConstructiveRule;
}
export interface ObservationProgram extends Published {
  readonly relational: LocalRuleDraft;
}

/** @param constraint - Lowered effect. @returns Catalog protection for the registered predicate. */
function protection(constraint: ConstraintDraft): RuleEffectSchema {
  return {
    id: constraint.id,
    strength: constraint.strength ?? "invariant",
    replaceable: constraint.strength === "default",
  };
}

/** @param role - Formal endpoint. @returns Positional key for the compact positive agenda. */
function endpoint(role: string): ConstructiveEndpoint {
  if (role === "owner" || isSlotEndpoint(role) || role === "member") return role;
  throw new RangeError("Unknown constructive endpoint");
}

/** @param existence - A declared existential. @param scope - Endpoints from the match.
 * @returns The compact slot shape retained by historical catalogs. */
function slotFor(existence: Existence, scope: Bindings): ConstructiveSlot {
  const { key, type, reuse, via, ownerArgument = 0 } = existence;
  const bound = existence.owner && lookup(existence.owner, scope);
  const owner = bound && "ref" in bound ? endpoint(bound.ref) : "scope";
  return {
    key,
    type,
    reuse,
    owner,
    ...(via && { satisfiedBy: { operation: via, ...(owner !== "scope" && { ownerArgument }) } }),
  };
}

/** @param effect - A hard unary or binary predicate may trigger later rules.
 * @returns Compact implication if every operand is a bare entity. More complex obligations
 * keep their complete drafts for the common expression decoder. */
function edge(effect: ConstraintDraft): ConstructiveRequirement | undefined {
  if (effect.strength || effect.args.length < 1 || effect.args.length > 2) return undefined;
  const args: ConstructiveEndpoint[] = [];
  for (const arg of effect.args) {
    if (typeof arg !== "object" || !("ref" in arg)) return undefined;
    args.push(endpoint(arg.ref));
  }
  return { operation: effect.op, args };
}

/** @param rule - A single declaration. @returns Immutable publication, inspector data and
 * serializable executable drafts. Installation checks operation schemas against its actual lock. */
export function defineRule(rule: ObservationRule): ObservationProgram;
export function defineRule(rule: DemandRule): DemandProgram;
export function defineRule(rule: Rule): ObservationProgram | DemandProgram;
export function defineRule(rule: Rule): ObservationProgram | DemandProgram {
  // Prevent malformed/oversized nested terms, accessors or callbacks from entering pack artifacts.
  canonicalJson(rule);
  const {
    match,
    id,
    name,
    description,
    source = "Installed manifest",
    label = name,
    settings,
  } = rule;
  parseSymbol(id, "/rule/id");
  if (!name.trim() || !description.trim() || !label.trim() || !source.trim())
    throw new RangeError("Missing rule documentation");
  if (!rule.then.length || rule.then.length > 128) throw new RangeError("Invalid rule effects");
  const condition: unknown = rule.when;
  // A deserialized invalid condition must never silently become an unguarded rule.
  if (
    condition !== undefined &&
    (!condition ||
      typeof condition !== "object" ||
      !("kind" in condition) ||
      condition.kind !== "call" ||
      !("result" in condition) ||
      condition.result !== "boolean")
  )
    throw new RangeError("Invalid rule condition");
  const usage: Usage = { types: new Set(), operations: new Set() };
  const owners: Record<string, string> = {};
  const triggers: string[] = [];
  let bindings: Bindings = new Map();
  let demand: ConstructiveRule["match"] | undefined;
  if (match.kind === "scope") {
    demand = { kind: "scope", operation: match.operation };
    triggers.push(match.operation);
  } else if (match.kind === "entity") {
    const { type, operation, requestedBy } = match;
    bindings = bind(bindings, match, { ref: "owner" });
    usage.types.add(type);
    owners[match.name] = type;
    // A positive unary premise is evaluated by the existing goal agenda. Arbitrary
    // observations are available only later in a bounded membership projection.
    let premise = operation;
    if (rule.when) {
      const guard = operand(rule.when, bindings, usage);
      const first = typeof guard === "object" && "op" in guard ? guard.args[0] : undefined;
      if (
        operation ||
        requestedBy ||
        typeof guard !== "object" ||
        !("op" in guard) ||
        guard.args.length !== 1 ||
        typeof first !== "object" ||
        !("ref" in first) ||
        first.ref !== "owner"
      )
        throw new RangeError("A role demand needs a single positive unary premise");
      premise = guard.op;
    }
    const trigger = premise ?? requestedBy;
    if (trigger !== undefined) triggers.push(trigger);
    demand = {
      kind: "role",
      type,
      ...(premise && { operation: premise }),
      ...(requestedBy && { requestedBy }),
    };
  } else {
    const member = match.kind === "relation" ? match.edge : match;
    const { owner, via, type } = member;
    if (owner.operation || owner.requestedBy || owner.name === member.name)
      throw new RangeError("Membership requires distinct, plain formal bindings");
    owners[owner.name] = owner.type;
    usage.types.add(owner.type).add(type);
    triggers.push(via);
    if (match.kind === "relation") {
      demand = { kind: "relation", operation: via, ownerType: owner.type, memberType: type };
      bindings = bind(bind(bindings, owner, { ref: "owner" }), member, { ref: "member" });
    } else
      bindings = bind(bind(bindings, owner, { ref: owner.name }), member, { var: member.name });
  }
  if (rule.when && match.kind !== "entity" && match.kind !== "member")
    throw new RangeError("A constructive trigger cannot read observations");
  for (const trigger of triggers) usage.operations.add(parseSymbol(trigger, "/match"));
  const predicates: Effect[] = [];
  const suppliers: Existence[] = [];
  for (const effect of rule.then) {
    if (effect.kind === "exists") suppliers.push(effect);
    else predicates.push(effect);
  }
  // A slot can own further roles. Allocate parents first and break ties by the
  // semantic key, so reordering a conjunction cannot redirect another effect.
  const pending = suppliers
    .map((effect) => ({
      effect,
      key: canonicalJson(effect),
      ownerKey: effect.owner && canonicalJson(effect.owner),
    }))
    .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
  const slots = new Map<ConstructiveEndpoint, ConstructiveSlot>();
  while (pending.length) {
    if (!demand) throw new RangeError("A supplier needs a positive demand");
    const next = pending.findIndex(({ ownerKey }) => !ownerKey || bindings.has(ownerKey));
    const selected = next < 0 ? undefined : pending.splice(next, 1)[0];
    if (!selected) throw new RangeError("Unbound or cyclic supplier owner");
    const { effect } = selected;
    const slot = slotFor(effect, bindings);
    if ((match.kind === "scope") !== (slot.owner === "scope") && !isSlotEndpoint(slot.owner))
      throw new RangeError("Invalid slot owner");
    usage.types.add(slot.type);
    const name = slotEndpoint(slots.size);
    slots.set(name, slot);
    bindings = bind(bindings, effect, { ref: name });
  }
  const derive = lower(predicates, bindings, usage);
  if (derive.length > 128 || new Set(derive.map((e) => e.id)).size !== derive.length)
    throw new RangeError("Excess or duplicate effect IDs");
  const effects: RuleEffectSchema[] = [];
  const published = (): Published => ({
    symbol: { id, kind: "rule", label, effects, ...(settings && { settings: [...settings] }) },
    metadata: {
      id,
      name,
      description,
      source,
      effects,
      types: [...usage.types].sort(),
      owners,
      operations: [...usage.operations].sort(),
      triggers,
    },
  });
  if (match.kind === "member") {
    const guard = rule.when && operand(rule.when, bindings, usage);
    effects.push(...derive.map(protection));
    const relational: LocalRuleDraft = {
      id: "local:" + id.slice(id.indexOf(":") + 1),
      match: {
        type: match.type,
        as: match.name,
        within: { ref: match.owner.name },
        via: match.via,
      },
      ...(guard !== undefined && { guard }),
      derive,
    };
    return freezeData({ ...published(), relational });
  }
  if (!demand) throw new RangeError("Missing demand trigger");
  const required: ConstructiveRequirement[] = [];
  const rest: ConstraintDraft[] = [];
  effects.push({ id: "construct", strength: "invariant", replaceable: false });
  for (const effect of derive) {
    const compact = edge(effect);
    if (compact) required.push(compact);
    else {
      if (effect.id === "construct") throw new RangeError("Reserved effect ID");
      rest.push(effect);
      effects.push(protection(effect));
    }
  }
  // An authored supplier can cover only the corresponding positive edge in its exact direction.
  for (const [name, slot] of slots) {
    const via = slot.satisfiedBy;
    if (!via) continue;
    const expected =
      slot.owner === "scope"
        ? [name]
        : via.ownerArgument === 1
          ? [name, slot.owner]
          : [slot.owner, name];
    if (
      !required.some(
        (out) =>
          out.operation === via.operation &&
          out.args.length === expected.length &&
          out.args.every((a, i) => a === expected[i]),
      )
    )
      throw new RangeError("Missing required slot assignment");
  }
  const [slot, ...additionalSlots] = slots.values();
  return freezeData({
    ...published(),
    constructive: {
      id,
      match: demand,
      ...(slot && { slot }),
      ...(additionalSlots.length && { additionalSlots }),
      ...(required.length && { require: required }),
      ...(rest.length && { derive: rest }),
    },
  });
}

/** @param rules - One edition's declarations. @returns An ID-indexed guide with no callbacks. */
export function ruleGuide(rules: readonly Published[]): Readonly<Record<string, RuleMetadata>> {
  const guide = Object.fromEntries(rules.map(({ metadata }) => [metadata.id, metadata]));
  if (Object.keys(guide).length !== rules.length) throw new RangeError("Duplicate rule ID");
  return freezeData(guide);
}

/** Compile a pack's bounded collection rules before a host supplies its exact lock.
 * @param declaration - Rule with an observation match. @param vocabulary - Published types
 * and operations in this pack. @param scope - Visibility used by the metadata projection.
 * @returns Normal validated IR. This projection resolves exact symbols only and cannot admit a command. */
export function projectRule(
  declaration: ObservationProgram,
  vocabulary: readonly SymbolDefinition[],
  scope: CatalogScope,
): LocalRule {
  const { relational, metadata } = declaration;
  const decoder = packExpressions(
    {
      resolve(name, kind, active) {
        const symbol = vocabulary.find(
          (s) =>
            s.id === name &&
            s.kind === kind &&
            (!s.settings || s.settings.includes(active.setting)),
        );
        if (!symbol) throw new RangeError("Unavailable formal vocabulary symbol " + name);
        return symbol;
      },
      isSubtype: (a, b) => a === b,
    },
    scope,
    metadata.owners,
  );
  return freezeData({ ...decoder.rule(relational), id: metadata.id });
}
