import type { GenerationDecision } from "@scenurgy/generation";
import type { GenerationIR } from "@scenurgy/contracts";
import type { GeneratedEntity } from "@scenurgy/generation/planning";
import type { InspectorCatalog, InspectorRule } from "./catalog-types";
import type { InspectionRun } from "./run";
import { describeDirectorRule } from "./catalog";
import { expression, human, references, shapeSummary, spatialInputs, traceEffects } from "./trace";
import type { GroundedEffect } from "./trace";

/** An index key never doubles as a solver identifier, even when a Director
 * supplies a rule, a shape, a role and a constraint with identical local names. */
export const ruleKey = (installation: string, id: string, local = false) =>
  [local ? "local" : "pack", installation, id].join("/");
export const symbolKey = (installation: string, id: string) =>
  ["symbol", installation, id].join("/");
export const inputKey = (kind: string, id: string) => [kind, id].join("/");
export const entityKey = (id: string) => inputKey("entity", id);
export const keyOf = (rule: InspectorRule) =>
  ruleKey(rule.installation, rule.id, rule.kind === "Director");

export interface Requirement {
  readonly kind: "role" | "constraint" | "shape" | "override" | "rule";
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly strength: string;
  readonly roles: readonly string[];
  readonly links: readonly string[];
  readonly data: unknown;
}

/** @param ir - Original admitted roots, before population or constructive expansion.
 * @param installation - Recipient installation, independent from Director symbol prefixes.
 * @param rules - Request programs with discoverable display names.
 * @returns Readable input rows with exact expressions, units, strength and typed links. */
function requirements(
  ir: GenerationIR,
  installation: string,
  rules: readonly InspectorRule[],
): Requirement[] {
  const symbol = (id: string) => symbolKey(installation, id);
  return [
    ...ir.constraints.map((c) => {
      const term = c.expression;
      return {
        kind: "constraint" as const,
        id: c.id,
        title: expression(term),
        description: c.inherited ? "Context " + c.inherited.context + " · inherited from " + c.inherited.from : term.kind === "call" ? term.op : c.id,
        strength: c.strength,
        roles: references(term),
        data: c,
        links: [
          ...(term.kind === "call" ? [symbol(term.op)] : []),
          ...spatialInputs(ir, term).map((id) => inputKey("shape", id)),
        ],
      };
    }),
    ...ir.entities.map((r) => ({
      kind: "role" as const,
      id: r.id,
      title: r.id + " · " + human(r.type),
      description: r.type + " · " + r.reuse,
      strength: "Role",
      roles: [r.id],
      links: [symbol(r.type), ...(r.design ? [symbol(r.design)] : [])],
      data: r,
    })),
    ...Object.entries(ir.shapes).map(([id, shape]) => ({
      kind: "shape" as const,
      id,
      title: human(shape.kind) + " · " + id,
      description: shapeSummary(shape),
      strength: "Shape",
      roles: shape.kind === "graph" ? shape.nodes : [],
      links: [],
      data: shape,
    })),
    ...ir.overrides.map((o) => ({
      kind: "override" as const,
      id: o.id,
      title: "Replace " + o.effect + " for " + o.selector.role,
      description: expression(o.replacement.expression),
      strength: "Override",
      roles: [o.selector.role],
      links: [ruleKey(installation, o.rule)],
      data: o,
    })),
    ...rules.map((r) => {
      const rule = r.definition;
      const terms =
        "collection" in rule
          ? [
              rule.collection,
              ...(rule.guard ? [rule.guard] : []),
              ...rule.derive.map((c) => c.expression),
            ]
          : [];
      return {
        kind: "rule" as const,
        id: r.id,
        title: r.name,
        description: r.description,
        strength: "Local rule",
        roles: [...new Set(terms.flatMap(references))],
        links: [
          keyOf(r),
          ...terms.flatMap((t) => spatialInputs(ir, t)).map((id) => inputKey("shape", id)),
        ],
        data: rule,
      };
    }),
  ];
}

export type ListPage =
  | "requirements"
  | "applied"
  | "entities"
  | "rules"
  | "vocabulary"
  | "decisions";
export interface Summary {
  readonly key: string;
  readonly title: string;
  readonly subtitle: string;
  readonly tags: readonly string[];
  readonly facets: Readonly<Record<string, string | readonly string[]>>;
  readonly search: string;
  readonly applied?: boolean;
}
export type Item = Summary &
  (
    | {
        readonly kind: "rule";
        readonly rule: InspectorRule;
        readonly effects: readonly GroundedEffect[];
      }
    | {
        readonly kind: "decision";
        readonly event: GenerationDecision;
        readonly offers: NonNullable<GenerationDecision["offers"]>;
        readonly related: readonly string[];
      }
    | { readonly kind: "symbol"; readonly symbol: InspectorCatalog["symbols"][number] }
    | { readonly kind: "input"; readonly input: Requirement }
    | { readonly kind: "entity"; readonly entity: GeneratedEntity }
  );

/** @param row - Identity and display metadata. @param more - Synonyms, role IDs, operations and bindings.
 * @returns Stable search text, computed once per report, never per render or per keystroke. */
function searchable<T extends Omit<Summary, "search">>(row: T, more: unknown): T & Summary {
  return {
    ...row,
    search: [
      row.title,
      row.key,
      row.subtitle,
      ...row.tags,
      ...Object.values(row.facets),
      JSON.stringify(more),
    ]
      .join(" ")
      .toLowerCase(),
  };
}

const phases = {
  expansion: "Goal expansion",
  providers: "Provider selection",
  specialist: "Specialist call",
  verification: "Joint verification",
  resolution: "Resolution",
  limit: "Trace limit",
} satisfies Record<GenerationDecision["phase"], string>;

/** @param event - Bounded, detached observation from the generation coordinator.
 * @param order - Zero-based position in the delivered trace. Distinct attempts can examine
 * the same role, type and provider. Keep each observation, including its refusal reason.
 * @param related - Keys of related observations on exactly this provisional branch.
 * @param offers - The candidate associated with this branch, if recorded.
 * @returns A searchable event with no applied status or ownership of a published entity. */
function decisionRow(
  event: GenerationDecision,
  order: number,
  related: string[],
  offers: NonNullable<GenerationDecision["offers"]>,
) {
  const phase = phases[event.phase],
    outcome = human(event.outcome);
  const branch = event.branch === undefined ? undefined : "Branch " + String(event.branch);
  const summary = offers.slice(0, 2).map((o) => o.role + " → " + o.provider);
  if (offers.length > 2) summary.push("+" + String(offers.length - 2) + " more");
  return searchable(
    {
      kind: "decision" as const,
      event,
      related,
      offers,
      key: inputKey("decision", String(order + 1)),
      title: String(order + 1) + " · " + phase,
      subtitle: event.reason ?? (summary.join(" · ") || event.specialist),
      tags: [outcome, ...(branch ? [branch] : [])],
      facets: {
        Phase: phase,
        Outcome: outcome,
        Specialist: event.specialist,
        ...(branch && { Branch: branch }),
      },
    },
    [event.phase, event.specialist, offers],
  );
}

/** @param events - Bounded observations ordered by delivery.
 * @returns The provider assignment and feedback linked by explicit branch and specialist.
 * A fresh attempt can reuse an ordinal. Drop the associations at a retry, terminal record
 * or trace gap. A later event never changes the original record in the exported trace. */
function decisionRows(events: readonly GenerationDecision[]) {
  const branches = new Map<
    string,
    { keys: string[]; offers: NonNullable<GenerationDecision["offers"]> }
  >();
  return events.map((event, order) => {
    if (event.phase === "expansion" || event.phase === "resolution" || event.phase === "limit")
      branches.clear();
    if (event.branch === undefined) return decisionRow(event, order, [], event.offers ?? []);
    const branch = event.specialist + "/" + String(event.branch);
    const group = branches.get(branch) ?? { keys: [], offers: [] };
    const offers = event.offers ?? group.offers;
    const row = decisionRow(event, order, group.keys, offers);
    group.keys.push(row.key);
    branches.set(branch, { keys: group.keys, offers });
    return row;
  });
}

/** @param catalog - Trusted installation snapshots. @param run - One attempt, if available.
 * @returns A bidirectional, UI-only index over immutable input and observed output.
 * A rule is listed as applied only if there is an unsuppressed effect on this exact installation. */
export function inspectionIndex(catalog: InspectorCatalog, run?: InspectionRun) {
  const ir = run?.request?.ir;
  // A speculative observation and a matching catalog declaration prove no effect.
  const published =
    run?.phase === "Committed" || run?.phase === "Restored" ? run.evidence : undefined;
  const decisions = decisionRows(run?.trace ?? []);
  const installation = run?.installation ?? "";
  const local =
    ir?.rules.map((rule) =>
      describeDirectorRule(
        rule,
        installation,
        catalog.symbols,
        new Map(ir.entities.map((r) => [r.id, r.type])),
      ),
    ) ?? [];
  const effects = new Map<string, GroundedEffect[]>();
  for (const effect of traceEffects(published)) {
    const key = ruleKey(installation, effect.rule, effect.kind === "local");
    const rows = effects.get(key) ?? [];
    rows.push(effect);
    effects.set(key, rows);
  }
  const inputs = ir ? requirements(ir, installation, local) : [];
  const installations = new Map(catalog.installations.map((i) => [i.id, i]));
  const rules: Item[] = [...catalog.rules, ...local].map((rule) => {
    const key = keyOf(rule);
    const active = rule.installation === installation;
    const otherEdition =
      active &&
      rule.scope !== "Director" &&
      run?.lock !== undefined &&
      (rule.editionLock ?? installations.get(installation)?.lock) !== run.lock;
    const matches = otherEdition ? [] : (effects.get(key) ?? []);
    const applied = matches.some((e) => !e.suppressed);
    const status = otherEdition
      ? "Other edition"
      : applied
        ? "Applied"
        : matches.length
          ? "Suppressed"
          : !active
            ? "Other installation"
            : run?.phase === "Committed" && !run.evidence?.partial
              ? "No recorded effect"
              : "No evidence";
    return searchable(
      {
        kind: "rule" as const,
        rule,
        effects: matches,
        key,
        applied,
        title: rule.name,
        subtitle: rule.description,
        tags: [
          rule.pack,
          rule.kind,
          ...(otherEdition
            ? ["Other edition"]
            : rule.scope === "Player" || rule.scope === "Director"
              ? []
              : [rule.scope]),
        ],
        facets: {
          "Asset pack": rule.pack,
          "Rule kind": rule.kind,
          Scope: rule.scope,
          "Entity type": [...rule.entities, ...rule.compatibleTypes],
          ...(run && { "Run status": status }),
        },
      },
      [
        rule.id,
        rule.source,
        rule.triggers,
        rule.outputs,
        rule.entities,
        rule.operations,
        rule.providers,
        rule.compatibleTypes,
        installations.get(rule.installation)?.name,
        rule.effects,
        matches.map((m) => [m.description, m.roles]),
      ],
    );
  });
  const vocabulary: Item[] = catalog.symbols.map((symbol) =>
    searchable(
      {
        kind: "symbol" as const,
        symbol,
        key: symbolKey(symbol.installation, symbol.id),
        title: symbol.label || human(symbol.id),
        subtitle: symbol.id,
        tags: [symbol.pack, symbol.kind],
        facets: {
          "Asset pack": symbol.pack,
          "Symbol kind": symbol.kind,
          Installation: installations.get(symbol.installation)?.name ?? symbol.installation,
        },
      },
      symbol,
    ),
  );
  const requirementsList: Item[] = inputs.map((input) =>
    searchable(
      {
        kind: "input" as const,
        input,
        key: inputKey(input.kind, input.id),
        title: input.title,
        subtitle: input.id,
        tags: [input.strength],
        facets: { Requirement: input.strength },
      },
      [input.description, input.roles, input.links],
    ),
  );
  const entities: Item[] = (published?.entities ?? []).map((entity) => {
    const origin = !ir
      ? "Readback"
      : entity.group
        ? "Group"
        : ir.entities.some((e) => e.id === entity.role)
          ? "Declared"
          : "Inferred";
    return searchable(
      {
        kind: "entity" as const,
        entity,
        key: entityKey(entity.role),
        title: human(entity.type) + " · " + entity.role,
        subtitle: entity.description ?? entity.owner,
        tags: [origin],
        facets: {
          "Entity type": entity.type,
          Origin: origin,
          Provider: entity.provider ?? "Unspecified",
        },
      },
      [entity.group, entity.owner, entity.type, entity.provider],
    );
  });
  // Place prerequisite programs before their consumers. The same rule can
  // appear at several depths. Never interpret this as the solver's wall clock.
  const applied: Item[] = [];
  const emitted = new Set<string>();
  const remaining = rules.filter((r) => r.applied);
  const dependencies = new Map<string, Set<string>>();
  const producers = new Map<string, string[]>();
  for (const item of remaining)
    if (item.kind === "rule")
      for (const effect of item.effects) {
        if (!effect.result || effect.suppressed) continue;
        const ref = inputKey(effect.result.kind, effect.result.id);
        producers.set(ref, [...(producers.get(ref) ?? []), item.key]);
      }
  for (const item of remaining)
    if (item.kind === "rule") {
      const prior = new Set<string>();
      for (const e of item.effects) {
        for (const p of e.premises ?? [])
          for (const key of producers.get(inputKey(p.kind, p.id)) ?? []) prior.add(key);
        for (const a of e.antecedents ?? [])
          prior.add(ruleKey(installation, a.rule, a.kind === "local"));
      }
      prior.delete(item.key);
      dependencies.set(item.key, prior);
    }
  while (remaining.length) {
    const i = remaining.findIndex((r) =>
      [...(dependencies.get(r.key) ?? [])].every((key) => emitted.has(key)),
    );
    const next = remaining.splice(Math.max(i, 0), 1)[0];
    if (!next) break;
    emitted.add(next.key);
    applied.push(next);
  }
  // Keep observed evidence visible even when an older or third-party policy
  // has no linked display declaration. Never guess an asset from an ID prefix.
  const known = new Set(
    rules.filter((r) => r.kind === "rule" && r.effects.length).map((r) => r.key),
  );
  const unlinked = [...effects].filter(([key]) => !known.has(key)).flatMap(([, rows]) => rows);
  const lists = { requirements: requirementsList, rules, vocabulary, entities, applied, decisions };
  const index = new Map(
    [...rules, ...vocabulary, ...requirementsList, ...entities, ...decisions].map((item) => [
      item.key,
      item,
    ]),
  );
  return { lists, index, installations, run, unlinked };
}

export type InspectionIndex = ReturnType<typeof inspectionIndex>;

/** @param items - One list. @param query - Space-separated words or IDs.
 * @param filters - Exact facets. @returns Intersection with the current list, in declaration order. */
export function filterItems(
  items: readonly Item[],
  query: string,
  filters: Readonly<Record<string, string>>,
) {
  const terms = query.trim().toLowerCase().split(/\s+/u);
  return items.filter(
    (item) =>
      terms.every((t) => item.search.includes(t)) &&
      Object.entries(filters).every(([k, v]) => {
        const facet = item.facets[k];
        return !v || (typeof facet === "string" ? facet === v : facet?.includes(v));
      }),
  );
}
