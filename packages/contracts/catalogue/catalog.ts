import { canonicalHash, canonicalJson } from "../values/canonical";
import { ContractFault, childPath } from "../values/fault";
import { exportOperationSchema } from "../admission/wire-schema";
import type { DirectorSchema } from "../admission/wire-schema";
import { decodeProviderParameterChoices } from "./provider-parameters";
import type { ProviderParameterChoice } from "./provider-parameters";
import { decodeProviderPlanReads } from "./provider-reads";
import { parseLocalId, parseSymbol } from "../values/identity";
import type { FieldChannelSchema, MetricSchema, OperandSchema, OperationSignature, PropertySchema } from "../admission/schema";

/** Catalog vocabulary is open through independent pack registration, not a closed enum of objects. */
export type SymbolKind = "type" | "property" | "operation" | "setting" | "design" | "subject" | "profile" | "rule" | "provider" | "value" | "metric" | "fieldChannel";

/** Effect metadata is immutable and explicitly states whether local replacement is allowed. */
export interface RuleEffectSchema {
  readonly id: string;
  readonly replaceable: boolean;
  readonly strength: "invariant" | "hard" | "default" | "soft";
}

/** Exact authored design metadata, separate from a repeatable entity class and a named individual. */
export interface DesignSchema {
  /** Type guaranteed by the exact authored design. */
  readonly type: string;
  /** Stable edition key owned by the pack. */
  readonly edition: string;
  /** Optional independently pinned immutable artifact. */
  readonly artifactDigest?: string;
}

/** Named subject identifies one individual per authorized continuity, not a singleton class. */
export interface SubjectSchema {
  /** Exact registered design of this subject. */
  readonly design: string;
}

/** Metadata-only registration: resolving a symbol never loads executable provider code. */
export interface SymbolDefinition {
  /** Globally qualified, immutable at the pinned pack version. */
  readonly id: string;
  /** Semantic category used by the typed operand decoder. */
  readonly kind: SymbolKind;
  /** Human-readable discovery label. */
  readonly label: string;
  /** Explicit aliases, never automatically derived from the label. */
  readonly aliases?: readonly string[];
  /** Allowed settings; omitted means shared vocabulary. */
  readonly settings?: readonly string[];
  /** Parent type symbols; only type registrations may declare them. */
  readonly parents?: readonly string[];
  /** Provider output types; claims are metadata, not verified evidence. */
  readonly outputs?: readonly string[];
  /** Optional, finite construction inputs explicitly supported on exact provider outputs. */
  readonly parameterChoices?: readonly ProviderParameterChoice[];
  /** Versioned dependency reads the linked provider may request during planning, not an execution grant. */
  readonly planReads?: readonly string[];
  /** Typed operation metadata, with ordered arguments. */
  readonly signature?: OperationSignature;
  /** Property applicability, domain and owner. */
  readonly property?: PropertySchema;
  /** Tolerance domain for a registered metric. */
  readonly metric?: MetricSchema;
  /** Sparse field channel definition. */
  readonly fieldChannel?: FieldChannelSchema;
  /** Stable catalog rule effects; their solver expressions live in the pinned pack. */
  readonly effects?: readonly RuleEffectSchema[];
  /** Authored design contract. */
  readonly design?: DesignSchema;
  /** Named individual contract. */
  readonly subject?: SubjectSchema;
}

/** Trusted metadata manifest; resource digest pins the separately distributed pack. */
export interface CatalogPack {
  /** Namespace owned exclusively by this pack in a resolved lock. */
  readonly namespace: string;
  /** Exact version, not a semver range. */
  readonly version: string;
  /** SHA-256 of the pinned pack artifact. */
  readonly digest: string;
  /** Data-only metadata registrations. */
  readonly symbols: readonly SymbolDefinition[];
}

/** Exact pack entry in a lock; no fallback to current/latest. */
export interface PackPin {
  /** Namespace. */
  readonly namespace: string;
  /** Exact version. */
  readonly version: string;
  /** Artifact digest. */
  readonly digest: string;
}

/** Authorized discovery input. Host chooses the setting; callers cannot broaden it. */
export interface CatalogScope {
  /** Exact active setting. */
  readonly setting: string;
}

/** One bounded page from immutable registered metadata. */
export interface DiscoveryPage {
  /** Lock identity computed from pins and canonical metadata. */
  readonly lock: string;
  /** Active setting used for eligibility. */
  readonly setting: string;
  /** Matching registrations in stable ID order. */
  readonly symbols: readonly SymbolDefinition[];
  /** Next page cursor, if more entries exist. */
  readonly next?: string;
}

/** Filter parameters; page size is bounded by the host. */
export interface DiscoveryQuery {
  /** Optional vocabulary category. */
  readonly kind?: SymbolKind;
  /** Case-insensitive label, ID and alias substring. */
  readonly search?: string;
  /** Page size, 1..100. */
  readonly limit: number;
  /** Continuation from exactly the same scope and query. */
  readonly cursor?: string;
}

/** @param message - Diagnostic. @param path - Source pointer. @returns Never. */
function invalid(message: string, path: string): never {
  throw new ContractFault("InvalidRequirement", path, message);
}

/** @param a - Canonical key. @param b - Canonical key. @returns Locale-independent ordering. */
function compare(a: string, b: string): number { return a < b ? -1 : a > b ? 1 : 0; }

/** @param values - Set-valued metadata. @param path - Source pointer. @returns Sorted unique copy. */
function sortedSet(values: readonly string[], path: string): readonly string[] {
  const result = [...values].sort(compare);
  if (new Set(result).size !== result.length) invalid("Duplicate metadata member", path);
  return Object.freeze(result);
}

/** @param pin - Exact package pin. @param path - Source pointer. */
function validatePin(pin: PackPin, path: string): void {
  parseSymbol(pin.namespace + ":pack", childPath(path, "namespace"));
  if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/u.test(pin.version)) invalid("Expected exact pack version", childPath(path, "version"));
  if (!/^[0-9a-f]{64}$/u.test(pin.digest)) invalid("Expected SHA-256 pack digest", childPath(path, "digest"));
}

/** @param schema - Trusted operand declaration. @param path - Source pointer. @returns Immutable normalized schema. */
function freezeOperand(schema: OperandSchema, path: string): OperandSchema {
  if (schema.kind !== "variable") return Object.freeze({ ...schema });
  if (schema.name.length === 0 || schema.allowed.length === 0) invalid("Empty domain variable", path);
  const allowed = [...schema.allowed].sort(compare);
  if (new Set(allowed).size !== allowed.length) invalid("Duplicate allowed domain", path);
  return Object.freeze({ ...schema, allowed: Object.freeze(allowed) });
}

/**
 * Immutable, metadata-only view of exact pack pins. No mutation or provider loading
 * is performed by discovery, alias resolution or subtype checks.
 */
export class Catalog {
  private readonly symbols: ReadonlyMap<string, SymbolDefinition>;
  private readonly pins: ReadonlyMap<string, PackPin>;
  /** Only registrations that can contribute an effect to an active solve. */
  private readonly rules: readonly SymbolDefinition[];
  /** Provider declarations indexed separately from material and semantic symbols. */
  private readonly providers:readonly SymbolDefinition[];
  /** One entry per declared output edge, not a materialized transitive type closure. */
  private readonly outputProviders: ReadonlyMap<string, readonly SymbolDefinition[]>;

  /** @param lock - Canonical metadata+pin digest. @param symbols - Fully validated frozen definitions. @param pins - Exact pack lock. */
  private constructor(public readonly lock: string, symbols: readonly SymbolDefinition[],pins:readonly PackPin[]) {
    this.symbols = new Map(symbols.map((symbol) => [symbol.id, symbol]));
    this.pins=new Map(pins.map(pin=>[pin.namespace,Object.freeze({...pin})]));
    this.rules = Object.freeze(symbols.filter(symbol => symbol.kind === "rule" && (symbol.effects?.length ?? 0) > 0));
    this.providers=Object.freeze(symbols.filter(symbol=>symbol.kind==="provider"));
    const outputs = new Map<string, SymbolDefinition[]>();
    for (const provider of this.providers)
      for (const output of provider.outputs ?? []) {
        const rows = outputs.get(output);
        if (rows) rows.push(provider);
        else outputs.set(output, [provider]);
      }
    this.outputProviders = outputs;
  }

  /**
   * Resolve a complete lock from installed trusted manifests. Unrelated installed
   * versions are ignored; missing/mismatched pinned bytes cannot fall back.
   * @param pins - Required pack identities.
   * @param installed - Available metadata manifests.
   * @returns Immutable catalog, or a classified registration failure.
   */
  public static async open(pins: readonly PackPin[], installed: readonly CatalogPack[]): Promise<Catalog> {
    canonicalJson({ pins, installed }); // Bound and reject non-data metadata first.
    const namespaces = new Set<string>();
    const definitions = new Map<string, SymbolDefinition>();
    for (const [index, pin] of pins.entries()) {
      const path = "/pins/" + String(index);
      validatePin(pin, path);
      if (namespaces.has(pin.namespace)) invalid("Duplicate pack namespace in lock", path);
      namespaces.add(pin.namespace);
      const candidates = installed.filter((pack) => pack.namespace === pin.namespace && pack.version === pin.version && pack.digest === pin.digest);
      const pack = candidates[0];
      if (pack === undefined) throw new ContractFault("PackageUnavailable", path, "Pinned pack unavailable");
      if (candidates.length !== 1) invalid("Duplicate installed manifest", path);
      for (const [symbolIndex, definition] of pack.symbols.entries()) {
        const source = path + "/symbols/" + String(symbolIndex);
        parseSymbol(definition.id, source + "/id");
        if (!definition.id.startsWith(pin.namespace + ":")) invalid("Symbol is outside pack namespace", source + "/id");
        if (definitions.has(definition.id)) invalid("Duplicate qualified symbol", source + "/id");
        if (definition.label.trim().length === 0) invalid("Missing discovery label", source + "/label");
        if (definition.parents !== undefined && definition.kind !== "type") invalid("Only types may have parents", source + "/parents");
        if (definition.outputs !== undefined && definition.kind !== "provider") invalid("Only providers declare outputs", source + "/outputs");
        if (definition.parameterChoices !== undefined && definition.kind !== "provider") invalid("Only providers declare input choices", source + "/parameterChoices");
        const parameterChoices = definition.parameterChoices === undefined ? undefined :
          decodeProviderParameterChoices(definition.parameterChoices, definition.outputs, source + "/parameterChoices");
        if (definition.planReads !== undefined && definition.kind !== "provider") invalid("Only providers declare plan reads", source + "/planReads");
        const planReads = definition.planReads === undefined ? undefined : decodeProviderPlanReads(definition.planReads, source + "/planReads");
        if (definition.signature !== undefined && definition.kind !== "operation") invalid("Signature requires an operation", source + "/signature");
        if (definition.property !== undefined && definition.kind !== "property") invalid("Property schema requires a property", source + "/property");
        const signature = definition.signature;
        const property = definition.property;
        if (definition.metric !== undefined && definition.kind !== "metric") invalid("Metric schema requires a metric", source + "/metric");
        if (definition.fieldChannel !== undefined) {
          if (definition.kind !== "fieldChannel") invalid("Channel schema requires a field channel", source + "/fieldChannel");
          const { min, max } = definition.fieldChannel;
          if (min !== undefined && max !== undefined && min > max) invalid("Invalid field channel range", source + "/fieldChannel");
        }
        const effects = definition.effects;
        if (effects !== undefined) {
          if (definition.kind !== "rule") invalid("Effect schema requires a rule", source + "/effects");
          const ids = new Set<string>();
          for (const [effectIndex, effect] of effects.entries()) {
            const effectPath = source + "/effects/" + String(effectIndex);
            parseLocalId(effect.id, effectPath + "/id");
            if (ids.has(effect.id)) invalid("Duplicate rule effect", effectPath + "/id");
            ids.add(effect.id);
            if (effect.strength === "invariant" && effect.replaceable) invalid("Invariant cannot be replaceable", effectPath);
          }
        }
        if (definition.design !== undefined) {
          if (definition.kind !== "design") invalid("Design schema requires a design symbol", source + "/design");
          parseLocalId(definition.design.edition, source + "/design/edition");
          const digest = definition.design.artifactDigest;
          if (digest !== undefined && (!/^[0-9a-f]{64}$/u.test(digest) || digest.length !== 64)) invalid("Invalid design artifact digest", source + "/design/artifactDigest");
        }
        if (definition.subject !== undefined && definition.kind !== "subject") invalid("Subject schema requires a subject symbol", source + "/subject");
        const frozen: SymbolDefinition = Object.freeze({
          id: definition.id, kind: definition.kind, label: definition.label,
          ...(definition.aliases === undefined ? {} : { aliases: sortedSet(definition.aliases, source + "/aliases") }),
          ...(definition.settings === undefined ? {} : { settings: sortedSet(definition.settings, source + "/settings") }),
          ...(definition.parents === undefined ? {} : { parents: sortedSet(definition.parents, source + "/parents") }),
          ...(definition.outputs === undefined ? {} : { outputs: sortedSet(definition.outputs, source + "/outputs") }),
          ...(parameterChoices === undefined ? {} : { parameterChoices }),
          ...(planReads === undefined ? {} : { planReads }),
          ...(signature === undefined ? {} : { signature: Object.freeze({
            args: Object.freeze(signature.args.map((domain) => freezeOperand(domain, source + "/signature/args"))),
            result: freezeOperand(signature.result, source + "/signature/result"),
            ...(signature.relation === undefined ? {} : { relation: Object.freeze({ ...signature.relation }) }),
            ...(signature.connective === undefined ? {} : { connective: signature.connective }),
            ...(signature.binder === undefined ? {} : { binder: signature.binder }),
          }) }),
          ...(definition.design === undefined ? {} : { design: Object.freeze({ ...definition.design }) }),
          ...(definition.subject === undefined ? {} : { subject: Object.freeze({ ...definition.subject }) }),
          ...(effects === undefined ? {} : { effects: Object.freeze(effects.map((effect) => Object.freeze({ ...effect })).sort((a, b) => compare(a.id, b.id))) }),
          ...(definition.fieldChannel === undefined ? {} : { fieldChannel: Object.freeze({ ...definition.fieldChannel }) }),
          ...(definition.metric === undefined ? {} : { metric: Object.freeze({ ...definition.metric }) }),
          ...(property === undefined ? {} : { property: Object.freeze({
            appliesTo: sortedSet(property.appliesTo, source + "/property/appliesTo"),
            domain: Object.freeze({ ...property.domain }), owner: property.owner,
            ...(property.targetType === undefined ? {} : { targetType: property.targetType }),
          }) }),
        });
        definitions.set(frozen.id, frozen);
      }
    }
    const symbols = [...definitions.values()].sort((a, b) => compare(a.id, b.id));
    // Check cross-pack references after all manifests are registered, independent
    // of installation order. Reject type cycles rather than recursing forever.
    for (const symbol of symbols) {
      const signature = symbol.signature;
      if (signature?.connective !== undefined && (
        !["and", "or", "not"].includes(signature.connective) || signature.args.length < 1 ||
        (signature.connective === "not" && signature.args.length !== 1) ||
        signature.args.some((arg) => arg.kind !== "boolean") || signature.result.kind !== "boolean" ||
        signature.binder !== undefined || signature.relation !== undefined
      )) invalid("Invalid boolean connective signature", "/symbols/" + symbol.id + "/signature");
      if (signature?.binder !== undefined) {
        if (!["forall", "exists"].includes(signature.binder) || signature.args.length !== 2 || signature.args[0]?.kind !== "collection" || signature.args[1]?.kind !== "boolean" || signature.result.kind !== "boolean" || signature.relation !== undefined) invalid("Invalid quantifier signature", "/symbols/" + symbol.id + "/signature");
      }
      if (signature?.relation !== undefined) {
        if (signature.args.length !== 2 || signature.args.some((arg) => arg.kind !== "entity") || signature.result.kind !== "boolean") invalid("Relation must be a binary entity predicate", "/symbols/" + symbol.id + "/signature");
        const inverse = signature.relation.inverse;
        if (inverse !== undefined && definitions.get(inverse)?.signature?.relation?.inverse !== symbol.id) invalid("Relation inverse must be reciprocal", "/symbols/" + symbol.id + "/signature/relation");
      }
      if (signature?.result.kind === "variable") {
        const result = signature.result;
        if (!signature.args.some((arg) => arg.kind === "variable" && arg.name === result.name)) invalid("Unbound result domain", "/symbols/" + symbol.id + "/signature/result");
      }
      if (symbol.subject !== undefined && definitions.get(symbol.subject.design)?.design === undefined) invalid("Subject requires a registered exact design", "/symbols/" + symbol.id + "/subject/design");
      for (const [references, kind] of [[symbol.settings ?? [], "setting"], [symbol.parents ?? [], "type"], [symbol.outputs ?? [], "type"], [symbol.property?.appliesTo ?? [], "type"], [symbol.property?.targetType === undefined ? [] : [symbol.property.targetType], "type"], [symbol.design === undefined ? [] : [symbol.design.type], "type"]] as const) {
        for (const id of references) {
          if (definitions.get(id)?.kind !== kind) invalid("Unknown or wrong-kind metadata reference", "/symbols/" + symbol.id);
        }
      }
    }
    const visiting = new Set<string>();
    const visited = new Set<string>();
    const visit = (id: string, depth: number): void => {
      if (visiting.has(id)) invalid("Cyclic type inheritance", "/symbols/" + id + "/parents");
      if (visited.has(id)) return;
      if (depth > 128) invalid("Type inheritance depth exceeded", "/symbols/" + id + "/parents");
      visiting.add(id);
      for (const parent of definitions.get(id)?.parents ?? []) visit(parent, depth + 1);
      visiting.delete(id);
      visited.add(id);
    };
    for (const symbol of symbols) if (symbol.kind === "type") visit(symbol.id, 0);
    // Copy pin records before hashing can yield. An externally owned pin
    // object must not be able to change the lock's later provider lookup.
    const orderedPins = pins.map(pin=>({...pin})).sort((a, b) => compare(a.namespace, b.namespace));
    return new Catalog(await canonicalHash({ version: 1, pins: orderedPins, symbols }), symbols,orderedPins);
  }

  /** @param scope - Host-selected setting. */
  private validateScope(scope: CatalogScope): void {
    if (this.symbols.get(scope.setting)?.kind !== "setting") invalid("Inactive or unknown setting", "/context/setting");
  }

  /** @param symbol - Registration. @param scope - Active setting. @returns Eligibility. */
  private eligible(symbol: SymbolDefinition, scope: CatalogScope): boolean {
    return symbol.settings === undefined || symbol.settings.includes(scope.setting);
  }

  /** @param scope - Authorized setting. @returns Visible effect-bearing rule metadata in stable catalog order. */
  public rulesForScope(scope: CatalogScope): readonly SymbolDefinition[] {
    this.validateScope(scope);
    return Object.freeze(this.rules.filter(symbol => this.eligible(symbol, scope)));
  }

  /** @param namespace - Package metadata owner. @returns Immutable exact manifest pin, if installed in this lock. */
  public packPin(namespace:string):PackPin|undefined { return this.pins.get(namespace); }

  /**
   * @param type - Requested type or authorized alias.
   * @param scope - Active setting.
   * @returns Scoped discovery metadata. Loading and code availability are separate checks.
   */
  public providersForType(type:string,scope:CatalogScope):readonly SymbolDefinition[] {
    const providers = new Set<SymbolDefinition>();
    for (const row of this.providerOutputsForType(type, scope)) providers.add(row.provider);
    return Object.freeze([...providers]);
  }

  /**
   * Enumerate exact registered outputs of eligible providers. One provider can advertise
   * several types, including an unrelated or inactive one; neither may become a candidate
   * simply because another output of that provider matches.
   * @param type - Admitted requirement or eligible type alias.
   * @param scope - Host-selected active setting of the pinned catalog.
   * @param exact - Optional canonical keys. An authored design can fix an output without
   * also fixing which registered implementation builds it. Neither narrows by label.
   * @yields Compatible provider/output pairs in canonical provider then output order. A caller
   * can stop at its row budget without allocating a Cartesian product or loading any code.
   */
  public *providerOutputsForType(
    type: string,
    scope: CatalogScope,
    exact?: { readonly provider?: string; readonly output?: string },
  ) {
    const required = this.resolve(type, "type", scope, "/type").id;
    const pinned = exact?.provider === undefined ? undefined : this.symbols.get(exact.provider);
    const output = exact?.output;
    const providers =
      exact?.provider !== undefined
        ? pinned?.kind === "provider"
          ? [pinned]
          : []
        : output !== undefined
          ? this.outputProviders.get(output) ?? []
          : this.providers;
    const eligibleTypes = new Map<string, boolean>();
    for (const provider of providers) {
      if (!this.eligible(provider, scope)) continue;
      for (const type of provider.outputs ?? []) {
        if (output !== undefined && output !== type) continue;
        let eligible = eligibleTypes.get(type);
        if (eligible === undefined) {
          const definition = this.symbols.get(type);
          eligible = !!definition && this.eligible(definition, scope) && this.isSubtype(type, required);
          eligibleTypes.set(type, eligible);
        }
        if (eligible) yield { provider, type } as const;
      }
    }
  }

  /**
   * @param provider - Exact qualified provider, not a discovery alias.
   * @param output - Exact advertised type. @param scope - Host-owned active setting.
   * @returns Whether this particular runtime recipe pair is visible in the setting.
   * A mixed provider can expose one output without licensing a restricted sibling.
   */
  public hasActiveProviderOutput(provider: string, output: string, scope: CatalogScope): boolean {
    this.validateScope(scope);
    const suppliedBy = this.symbols.get(provider);
    const type = this.symbols.get(output);
    return (
      suppliedBy?.kind === "provider" &&
      type?.kind === "type" &&
      this.eligible(suppliedBy, scope) &&
      this.eligible(type, scope) &&
      suppliedBy.outputs?.includes(output) === true
    );
  }

  /** @param id - Exact canonical type name, not a discovery alias.
   * @param scope - Host-selected setting. @returns Whether this type itself is eligible. */
  public hasActiveType(id: string, scope: CatalogScope): boolean {
    this.validateScope(scope);
    const type = this.symbols.get(id);
    return type?.kind === "type" && this.eligible(type, scope);
  }

  /**
   * Resolve exact qualified names or explicit aliases within one active setting.
   * Never choose arbitrarily from multiple candidates, and never search inactive packs.
   * @param name - Requested symbol or alias.
   * @param kind - Expected category.
   * @param scope - Authorized setting.
   * @param path - Original source pointer.
   * @returns Canonical frozen registration.
   */
  public resolve(name: string, kind: SymbolKind, scope: CatalogScope, path: string): SymbolDefinition {
    this.validateScope(scope);
    const exact = this.symbols.get(name);
    if (exact !== undefined) {
      if (exact.kind !== kind || !this.eligible(exact, scope)) invalid("Wrong-kind or inactive symbol", path);
      return exact;
    }
    const candidates = name.includes(":") ? [] : [...this.symbols.values()].filter((symbol) =>
      symbol.kind === kind && this.eligible(symbol, scope) && symbol.aliases?.includes(name));
    const first = candidates[0];
    if (first === undefined) throw new ContractFault("UnknownVocabulary", path, "Unknown catalog symbol");
    if (candidates.length > 1) throw new ContractFault("InvalidRequirement", path, "Ambiguous alias", candidates.map((symbol) => symbol.id));
    return first;
  }

  /**
   * Export the call grammar from the same eligible registered signature used
   * by the decoder. A caller cannot inspect an inactive operation by ID.
   * @param name - Canonical operation or scoped alias. @param scope - Active setting.
   * @returns Self-contained structural JSON Schema.
   */
  public operationSchema(name: string, scope: CatalogScope): DirectorSchema {
    const operation = this.resolve(name, "operation", scope, "/op");
    if (operation.signature === undefined) throw new ContractFault("UnsupportedOperation", "/op", "Operation has no registered signature");
    return exportOperationSchema(operation.id, operation.signature);
  }

  /**
   * Check inheritance without implying construction feasibility.
   * @param child - Canonical child type.
   * @param parent - Canonical ancestor type.
   * @returns Whether child is the same type or inherits from parent.
   */
  public isSubtype(child: string, parent: string): boolean {
    if (this.symbols.get(child)?.kind !== "type" || this.symbols.get(parent)?.kind !== "type") return false;
    const pending = [child];
    const seen = new Set<string>();
    while (pending.length > 0) {
      const id = pending.pop();
      if (id === undefined || seen.has(id)) continue;
      if (id === parent) return true;
      seen.add(id);
      pending.push(...(this.symbols.get(id)?.parents ?? []));
    }
    return false;
  }

  /**
   * Traverse only the union of declared lineages reached by exact active roots.
   * Inactive intermediate types are traversed, not returned: nominal inheritance
   * is independent of setting while the requested type itself must be eligible.
   * @param roots - Exact output types already linked by the caller, never aliases.
   * @param scope - Host-selected setting.
   * @returns Active roots and ancestors in deterministic catalog-key order.
   */
  public activeTypeLineage(
    roots: readonly string[],
    scope: CatalogScope,
  ): readonly SymbolDefinition[] {
    this.validateScope(scope);
    const pending: string[] = [];
    for (const id of roots) {
      const root = this.symbols.get(id);
      if (root?.kind === "type" && this.eligible(root, scope)) pending.push(id);
    }
    const seen = new Set<string>();
    const active: SymbolDefinition[] = [];
    while (pending.length > 0) {
      const id = pending.pop();
      if (id === undefined || seen.has(id)) continue;
      seen.add(id);
      const type = this.symbols.get(id);
      if (type?.kind !== "type") continue;
      if (this.eligible(type, scope)) active.push(type);
      // The catalog already validated these edges and rejected cycles.
      for (const parent of type.parents ?? []) pending.push(parent);
    }
    return Object.freeze(active.sort((a, b) => compare(a.id, b.id)));
  }

  /**
   * Page the complete eligible metadata view. Cursor is bound to lock, scope,
   * query and page size; it is not an authority token or a solver domain.
   * @param scope - Authorized setting.
   * @param query - Bounded filter and optional continuation.
   * @returns Deterministically ordered page.
   */
  public async discover(scope: CatalogScope, query: DiscoveryQuery): Promise<DiscoveryPage> {
    this.validateScope(scope);
    if (!Number.isInteger(query.limit) || query.limit < 1 || query.limit > 100) invalid("Invalid page size", "/limit");
    const search = (query.search ?? "").toLowerCase();
    if (search.length > 256) invalid("Search text too long", "/search");
    const key = await canonicalHash([this.lock, scope.setting, query.kind ?? null, search, query.limit]);
    let offset = 0;
    if (query.cursor !== undefined) {
      const prefix = key + ":";
      const suffix = query.cursor.slice(prefix.length);
      if (!query.cursor.startsWith(prefix) || !/^[1-9][0-9]*$/u.test(suffix)) invalid("Cursor does not match discovery query", "/cursor");
      offset = Number(suffix);
      if (!Number.isSafeInteger(offset)) invalid("Invalid cursor offset", "/cursor");
    }
    const matches = [...this.symbols.values()].filter((symbol) =>
      this.eligible(symbol, scope) && (query.kind === undefined || symbol.kind === query.kind) &&
      [symbol.id, symbol.label, ...(symbol.aliases ?? [])].some((value) => value.toLowerCase().includes(search)));
    if (offset > 0 && (offset >= matches.length || offset % query.limit !== 0)) invalid("Invalid cursor offset", "/cursor");
    const symbols = matches.slice(offset, offset + query.limit);
    const next = offset + symbols.length;
    return { lock: this.lock, setting: scope.setting, symbols, ...(next < matches.length ? { next: key + ":" + String(next) } : {}) };
  }
}
