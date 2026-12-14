import type { LocalRule, OperandDraft, RuleEffectSchema, Term } from "@scenurgy/contracts";
import type { ConstructiveRule } from "@scenurgy/solver";
import type { InspectorRule, InspectorSymbol } from "./catalog-types";

/** Split machine spellings only for presentation. Search, links and joins retain exact IDs. */
function words(text: string) {
  return text.replace(/([a-z])([A-Z])/gu, "$1 $2").replace(/[._-]+/gu, " ");
}
function title(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
function unique(values: Iterable<string>) {
  return [...new Set(values)].sort();
}

/** A display index over one setting. Subtype closure follows the approved manifest, including
 * contributions from other packs. Its candidates describe compatibility, never run evidence. */
export function indexSymbols(symbols: readonly InspectorSymbol[]) {
  const byId = new Map(symbols.map((s) => [s.id, s]));
  function label(id: string) {
    const declared = byId.get(id)?.label ?? id;
    return words(declared.includes(":") ? (declared.split(":")[1] ?? declared) : declared);
  }
  function related(types: Iterable<string>, outputOps: readonly string[]) {
    const entities = unique(types);
    const outputs = new Set<string>();
    const providers: string[] = [];
    const stock = symbols.filter((s) => s.kind === "provider");
    const advertised = new Set(stock.flatMap((s) => s.capabilities ?? []));
    const required = outputOps.filter((op) => advertised.has(op));
    // Traverse upward from each output. A diamond in the type graph still counts only once.
    function compatible(type: string) {
      const pending = [type];
      const seen = new Set<string>();
      for (const item of pending) {
        if (entities.includes(item)) return true;
        if (seen.has(item)) continue;
        seen.add(item);
        pending.push(...(byId.get(item)?.parents ?? []));
      }
      return false;
    }
    for (const provider of stock) {
      const eligible = (provider.outputs ?? []).filter(compatible);
      if (!eligible.length || !required.every((op) => provider.capabilities?.includes(op)))
        continue;
      providers.push(provider.id);
      for (const type of eligible) outputs.add(type);
    }
    return { entities, compatibleTypes: unique(outputs), providers: providers.sort() };
  }
  return { byId, label, related };
}
type SymbolIndex = ReturnType<typeof indexSymbols>;
type Origin = Pick<InspectorRule, "installation" | "pack" | "source" | "pin" | "scope">;

/** @param value - Typed draft attached to a constructive program.
 * @param types - Referenced membership interfaces for catalog links.
 * @param operations - Operations found while following nested groups and aggregates.
 * @returns An ordered expression, preserving the difference between formal references,
 * lexical variables and literal values. No interpretation or rule execution is involved. */
function draftExpression(value: OperandDraft, types: string[], operations: string[]): string {
  const child = (arg: OperandDraft) => draftExpression(arg, types, operations);
  if (typeof value !== "object") return JSON.stringify(value);
  if ("op" in value) {
    operations.push(value.op);
    return value.op + "(" + value.args.map(child).join(", ") + ")";
  }
  if ("membersOf" in value) {
    types.push(value.type);
    operations.push(value.via);
    return value.membersOf + " → " + value.via + " (" + value.type + ")";
  }
  if ("as" in value) return "$" + value.as + " where " + child(value.where);
  if ("ref" in value) return [value.ref, ...(value.path ?? [])].join(".");
  if ("var" in value) return "$" + [value.var, ...(value.path ?? [])].join(".");
  if ("value" in value) return String(value.value) + " " + value.unit;
  if ("metric" in value) return value.metric + " ± " + String(value.tolerance) + " " + value.unit;
  if ("shape" in value) return "#" + value.shape;
  return "symbol" in value ? value.symbol : value.profile;
}

/** @param rule - Executable rule from the installed program. @param index - Visible vocabulary.
 * @param origin - Declaration site. @returns Match, owned slots and ordered requirements. */
export function describeConstructive(
  rule: ConstructiveRule,
  index: SymbolIndex,
  origin: Origin,
): InspectorRule {
  const { label } = index;
  const { match, slot } = rule;
  const symbol = index.byId.get(rule.id);
  const entities: string[] = [],
    operations: string[] = [];
  const outputs: string[] = [];
  const triggers: string[] = [];
  let name = title(words(symbol?.label ?? rule.id));
  let condition: string;
  if (match.kind === "scope") {
    operations.push(match.operation);
    triggers.push(`Scope goal · ${label(match.operation)} (${match.operation})`);
    condition = `When the scope requests “${label(match.operation)}”`;
  } else if (match.kind === "relation") {
    entities.push(match.ownerType, match.memberType);
    operations.push(match.operation);
    triggers.push(`${match.operation}(${match.ownerType}, ${match.memberType})`);
    condition = `When “${label(match.operation)}” links ${label(match.ownerType)} to ${label(match.memberType)}`;
  } else {
    entities.push(match.type);
    if (match.requestedBy) {
      operations.push(match.requestedBy);
      triggers.push(`Declared type ${match.type} or explicit use ${match.requestedBy}(owner)`);
      condition = `When a role requests “${label(match.type)}” by type or explicit use`;
      if (slot) name = `${title(label(match.type))} requires ${label(slot.type)}`;
    } else {
      triggers.push(`Role assignable to ${match.type}`);
      if (match.operation) {
        operations.push(match.operation);
        triggers.push(`${match.operation}(owner)`);
      }
      condition = `When a role of type “${label(match.type)}”${match.operation ? ` has the goal “${label(match.operation)}”` : " is present"}`;
    }
  }
  const slots = slot ? [slot, ...(rule.additionalSlots ?? [])] : [];
  for (const [i, supplier] of slots.entries()) {
    const alias = i === 0 ? "slot" : "slot." + String(i + 1);
    const via = supplier.satisfiedBy?.operation;
    if (via) operations.push(via);
    entities.push(supplier.type);
    outputs.push(
      `Require a ${label(supplier.type)} role · ${alias} owned by ${supplier.owner} · ${supplier.key} · ${supplier.reuse}` +
        (via ? " · covered by " + via : ""),
    );
  }
  const outputOps = (rule.require ?? []).map((req) => req.operation);
  operations.push(...outputOps);
  for (const req of rule.require ?? [])
    outputs.push(`${label(req.operation)} · ${req.operation}(${req.args.join(", ")})`);
  for (const effect of rule.derive ?? []) {
    const expression = draftExpression(effect, entities, operations);
    const strength =
      effect.strength === "soft"
        ? "soft · tier " + String(effect.tier) + " · weight " + String(effect.weight)
        : (effect.strength ?? "hard");
    // Preferences can rank offers. They cannot evict an otherwise valid provider.
    if (strength === "hard") outputOps.push(effect.op);
    outputs.push(effect.id + " · " + strength + " · " + expression);
  }
  let description =
    condition +
    (slots.length > 1
      ? ", require the following roles in ownership order."
      : slot
        ? `, require a “${label(slot.type)}” role for ${slot.owner === "scope" ? "the scope" : `this ${slot.owner}`}.`
        : `, derive the listed requirements.`);
  if (slots.length === 1 && slot?.satisfiedBy)
    description += ` An authored ${slot.satisfiedBy.ownerArgument === undefined ? "goal" : "assignment"} for “${label(slot.satisfiedBy.operation)}” can fill this slot.`;
  return {
    ...origin,
    id: rule.id,
    name,
    description,
    kind: "Constructive",
    ...index.related(entities, outputOps),
    operations: unique(operations),
    triggers,
    outputs,
    effects: symbol?.effects ?? [],
    definition: rule,
    retained: [],
  };
}

/** Preserve bound names, ordered arguments, dimensional values and nested quantifiers when
 * displaying predicate rules. Only actual term nodes contribute operation/type references. */
function formatTerm(
  term: Term,
  types: Set<string>,
  ops: Set<string>,
  ownerTypes: ReadonlyMap<string, string>,
): string {
  const child = (part: Term) => formatTerm(part, types, ops, ownerTypes);
  switch (term.kind) {
    case "role": {
      const type = ownerTypes.get(term.ref);
      if (type) types.add(type);
      return [term.ref, ...term.path].join(".");
    }
    case "variable":
      return [term.binding, ...term.path].join(".");
    case "literal":
      return JSON.stringify(term.value);
    case "quantity":
      return `${String(term.value.value)} ${term.value.unit}`;
    case "shape":
      return term.shape;
    case "metric":
      return `${term.metric} ± ${String(term.tolerance.value)} ${term.tolerance.unit}`;
    case "collection": {
      types.add(term.type);
      const owner = term.ownerKind === "role" ? ownerTypes.get(term.owner) : undefined;
      if (owner) types.add(owner);
      ops.add(term.via);
      return `${term.via}(${term.owner}, ${term.type})`;
    }
    case "quantifier":
      ops.add(term.op);
      return `${term.op}(${term.binding} in ${child(term.collection)}, ${child(term.predicate)})`;
    case "call":
      ops.add(term.op);
      return `${term.op}(${term.args.map(child).join(", ")})`;
  }
}

/** @param rule - Ordinary predicate program as admitted or linked. @param index - Its catalog.
 * @param origin - Actual source or current Director command. @param ownerTypes - Known formal roles.
 * @returns The bounded membership, optional guard and all effects with their real strengths. */
export function describeRelations(
  rule: LocalRule,
  index: SymbolIndex,
  origin: Origin,
  ownerTypes: ReadonlyMap<string, string>,
): InspectorRule {
  const types = new Set<string>(),
    ops = new Set<string>();
  const { collection } = rule;
  const membership = formatTerm(collection, types, ops, ownerTypes);
  const triggers = [`Each ${rule.binding} in ${membership}`];
  if (rule.guard) triggers.push(`Guard · ${formatTerm(rule.guard, types, ops, ownerTypes)}`);
  const symbol = index.byId.get(rule.id);
  const effects: readonly RuleEffectSchema[] =
    symbol?.effects ??
    rule.derive.map(({ id, strength }) => ({ id, strength, replaceable: false }));
  const outputOps = new Set<string>();
  const outputs = rule.derive.map((c) => {
    const expr = formatTerm(c.expression, types, outputOps, ownerTypes);
    const policy = effects.find((e) => e.id === c.id);
    return `${c.id} · ${policy?.strength ?? c.strength}${policy?.replaceable ? ", replaceable" : ""} · ${expr}`;
  });
  const required = rule.derive.map((c) =>
    c.expression.kind === "call" ? `“${index.label(c.expression.op)}”` : `“${c.id}”`,
  );
  const guard = rule.guard
    ? ` when ${rule.guard.kind === "call" ? `“${index.label(rule.guard.op)}” holds` : "the declared guard holds"}`
    : "";
  const description = `For each “${index.label(collection.type)}” member of ${collection.owner} through “${index.label(collection.via)}”, apply ${required.join(" and ")}${guard}.`;
  return {
    ...origin,
    id: rule.id,
    name: title(words(symbol?.label ?? rule.id.replace(/^local:/u, ""))),
    description,
    kind: origin.scope === "Director" ? "Director" : "Relational",
    ...index.related(types, [...outputOps]),
    operations: unique([...ops, ...outputOps]),
    triggers,
    outputs,
    effects,
    definition: rule,
    retained: [],
  };
}

/** @param rule - Admitted command rule. @param installation - The matching host installation ID.
 * @param symbols - Catalog records. @param ownerTypes - Declared role types of the reviewed command.
 * @returns The same read-only model as an installed rule with explicit request provenance. */
export function describeDirectorRule(
  rule: LocalRule,
  installation: string,
  symbols: readonly InspectorSymbol[],
  ownerTypes: ReadonlyMap<string, string> = new Map(),
): InspectorRule {
  const scoped = symbols.filter((s) => s.installation === installation);
  const historical = scoped.find((s) => s.editionLock)?.editionLock;
  return describeRelations(
    rule,
    indexSymbols(historical ? scoped.filter((s) => s.editionLock === historical) : scoped),
    { installation, pack: "Request", source: "World.Generate.rules", scope: "Director" },
    ownerTypes,
  );
}
