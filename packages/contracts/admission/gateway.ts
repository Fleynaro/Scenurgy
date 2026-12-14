import { contextualConstraints } from "./contexts";
import { observed, phase } from "./instrumentation";
import type { AdmissionInstrumentation } from "./instrumentation";
import { GeometryBudget } from "../spatial/polygon";
import { freezeData } from "../values/immutable";
import type { ConstraintDraft, GenerationDraft, LocalRuleDraft } from "./authoring";
import { canonicalHash, canonicalJson } from "../values/canonical";
import type { Catalog, CatalogScope, DiscoveryPage, SymbolKind } from "../catalogue/catalog";
import { array, choice, finite, record, reject, text } from "./decode";
import type { JsonRecord } from "./decode";
import { childPath, ContractFault } from "../values/fault";
import { decimalNumber, exactDecimal } from "../values/decimal";
import { parseDurableId, parseLocalId, parseSymbol } from "../values/identity";
import type { DurableId, LocalId } from "../values/identity";
import { parseWorldSeed } from "../values/seed";
import type { WorldSeed } from "../values/seed";
import { decodeShape } from "../spatial/shape";
import type { RequestShape, Vec3 } from "../spatial/shape";
import { sameDomain } from "./schema";
import type { OperandDomain, OperandKind, OperationSignature, PropertyOwner } from "./schema";
import { canonicalUnit, normalizeQuantity, unitDimension } from "../values/units";
import type { Quantity } from "../values/units";
import { decodeStrictJson, decodeWithNumberSource } from "./wire";
import type { WireNumberSource } from "./wire";
import { authorizedScopeBounds } from "../spatial/length-scope";
import { decodeCommitment } from "./commitment";
import type { CommitmentIntent, PartialGroupGrant } from "./commitment";
import { wireRecord } from "./wire-schema";

/** Trusted host admission envelope. No caller-supplied field broadens authority. */
export interface GenerationAuthority {
  /** Exact authorized world. */ readonly world: DurableId;
  /** Exact authorized timeline. */ readonly timeline: DurableId;
  /** Selected catalog handle, distinct from its actual digest. */ readonly catalogId: string;
  /** Active setting and continuity. */ readonly context: { readonly setting: string; readonly continuity: DurableId };
  /** Stored immutable World seed. */ readonly seed: WorldSeed;
  /** Maximum permitted spatial region in the named frame. */
  readonly scope: { readonly frame: DurableId; readonly min: Vec3; readonly max: Vec3 };
  /** Whether independent partial commitment is authorized. */
  readonly allowPartial: boolean;
  /** Exact optional roots the host permits leaving pending for this request. */
  readonly partialGroups?: readonly PartialGroupGrant[];
  /** Host permits request-local declarative rules; never implies mutation authority. */
  readonly allowLocalRules?: boolean;
  /** Maximum aggregate polygon edge-pair work during admission. */
  readonly maxPolygonPairs?: number;
  /** Explicit allowlist of catalog rule/effect pairs the host permits replacing. */
  readonly replaceableEffects?: readonly { readonly rule: string; readonly effect: string }[];
}

/** Role declaration is a variable, never a materialized entity. */
export interface Role {
  readonly id: LocalId;
  readonly type: string;
  readonly reuse: "bind-compatible" | "existing-only" | "new";
  readonly worldRef?: DurableId;
  readonly design?: string;
  readonly subject?: string;
}

/** Common expression IR; type metadata is explicit and solver-independent. */
export type Term =
  | { readonly kind: "literal"; readonly domain: OperandDomain; readonly value: string | number | boolean }
  | { readonly kind: "quantity"; readonly domain: OperandDomain; readonly value: Quantity }
  | { readonly kind: "role"; readonly domain: OperandDomain; readonly ref: LocalId; readonly path: readonly string[]; readonly owners: readonly PropertyOwner[] }
  | { readonly kind: "variable"; readonly domain: OperandDomain; readonly binding: LocalId; readonly path: readonly string[]; readonly owners: readonly PropertyOwner[] }
  | { readonly kind: "quantifier"; readonly domain: OperandDomain; readonly op: string; readonly mode: "forall" | "exists"; readonly collection: CollectionTerm; readonly binding: LocalId; readonly predicate: Term }
  | { readonly kind: "shape"; readonly domain: OperandDomain; readonly shape: LocalId }
  | CollectionTerm
  | { readonly kind: "metric"; readonly domain: OperandDomain; readonly metric: string; readonly tolerance: Quantity }
  | { readonly kind: "call"; readonly domain: OperandDomain; readonly op: string; readonly args: readonly Term[]; readonly connective?: OperationSignature["connective"] };

/** Membership is a symbolic, bounded relation query; never a resident mesh list. */
export interface CollectionTerm {
  readonly kind: "collection";
  readonly domain: OperandDomain;
  readonly owner: LocalId;
  readonly ownerKind: "role" | "variable";
  readonly via: string;
  readonly type: string;
}

/** Request-local rule matches a bounded membership and derives constraints, not events. */
export interface LocalRule {
  readonly id: string;
  readonly binding: LocalId;
  readonly collection: CollectionTerm;
  readonly guard?: Term;
  readonly derive: readonly Constraint[];
}

/** Scope-specific override references a pinned catalog effect, never mutates its registration. */
export interface RuleOverride {
  readonly id: LocalId;
  readonly rule: string;
  readonly effect: LocalId;
  readonly selector: { readonly role: LocalId };
  readonly replacement: Constraint;
}

export interface Constraint {
  /** Origin of a resolved request-local parameter, if inherited. */
  readonly inherited?: { readonly from: LocalId; readonly context: LocalId };
  readonly id: LocalId;
  readonly strength: "hard" | "default" | "soft";
  readonly tier?: number;
  readonly weight?: number;
  readonly expression: Term;
}

/** Normalized command admission, not a generation success or committed receipt. */
export interface GenerationIR {
  readonly schemaVersion: 1;
  readonly op: "World.Generate";
  readonly commandId: DurableId;
  readonly world: DurableId;
  readonly timeline: DurableId;
  /** Client precondition kept distinct from a server-owned attempt base revision. */
  readonly expectedRevision?: number;
  readonly catalog: string;
  readonly seed?: WorldSeed;
  readonly effectiveSeed: WorldSeed;
  readonly context: GenerationAuthority["context"];
  readonly scope: GenerationAuthority["scope"];
  readonly commit: CommitmentIntent;
  readonly entities: readonly Role[];
  readonly shapes: Readonly<Record<string, RequestShape>>;
  readonly constraints: readonly Constraint[];
  readonly rules: readonly LocalRule[];
  readonly overrides: readonly RuleOverride[];
}

export type Admission =
  | { readonly kind: "Admitted"; readonly ir: GenerationIR; readonly hash: string }
  | { readonly kind: "Discovery"; readonly page: DiscoveryPage };

/** @param kind - Operand category. @returns Dimensionless static domain. */
function domain(kind: OperandKind): OperandDomain { return { kind }; }

/** @param values - Records with stable keys. @param path - Source array pointer. @returns Stable ID-ordered set. */
function uniqueById<T extends { readonly id: string }>(values: readonly T[], path: string): readonly T[] {
  const seen = new Set<string>();
  for (const [index, value] of values.entries()) {
    if (seen.has(value.id)) reject("Duplicate ID", path + "/" + String(index) + "/id");
    seen.add(value.id);
  }
  return [...values].sort((a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Metadata-driven expression decoder for the first director fixture. */
class ExpressionDecoder {
  /**
   * @param catalog - Pinned metadata. @param scope - Authorized setting.
   * @param roles - Request-local role table. @param shapes - Request-local shapes.
   * @param numberSource - Lexical evidence for numeric wire operands.
   * @param bindings - Active lexical variable names and their types.
   */
  public constructor(private readonly catalog: Pick<Catalog, "resolve" | "isSubtype">, private readonly scope: CatalogScope,
    private readonly roles: ReadonlyMap<string, Role>, private readonly shapes: Readonly<Record<string, RequestShape>>,
    private readonly numberSource: WireNumberSource, private readonly bindings: ReadonlyMap<string, string> = new Map()) {}

  /** @param id - Unknown reference. @param path - Original pointer. @returns Declared role. */
  private role(id: unknown, path: string): Role {
    const name = parseLocalId(id, path);
    const role = this.roles.get(name);
    if (role === undefined) reject("Unknown request-local role", path);
    return role;
  }

  /** @param initialType - Starting entity type. @param input - Ordered property keys. @param path - Source pointer. @returns Resolved property path and owner metadata. */
  private path(initialType: string, input: unknown, path: string): { readonly domain: OperandDomain; readonly path: readonly string[]; readonly owners: readonly PropertyOwner[] } {
    const keys = input === undefined ? [] : array(input, path + "/path");
    let currentType = initialType;
    let result = domain("entity");
    const resolved: string[] = [];
    const owners: PropertyOwner[] = [];
    for (const [index, key] of keys.entries()) {
      const source = path + "/path/" + String(index);
      const property = this.catalog.resolve(text(key, source), "property", this.scope, source);
      const schema = property.property;
      if (schema === undefined || !schema.appliesTo.some((type) => this.catalog.isSubtype(currentType, type))) reject("Property is not applicable", source);
      // Temporal action values are not legal static generation requirements.
      if (schema.owner === "action") reject("Temporal property is outside static generation", source);
      result = schema.domain;
      resolved.push(property.id);
      owners.push(schema.owner);
      if (index + 1 < keys.length) {
        if (schema.targetType === undefined) reject("Non-reference property cannot be traversed", source);
        currentType = schema.targetType;
      }
    }
    return { domain: result, path: resolved, owners };
  }

  /** Lexical bindings cannot escape their rule or quantifier, or shadow an active variable.
   * @param binding - Local binder name. @param type - Registered member type. @param path - Source pointer.
   * @returns A decoder scoped to this binder.
   */
  private bind(binding: LocalId, type: string, path: string): ExpressionDecoder {
    if (this.bindings.has(binding) || this.roles.has(binding)) reject("Binder shadows an active name", path);
    return new ExpressionDecoder(this.catalog, this.scope, this.roles, this.shapes, this.numberSource, new Map([...this.bindings, [binding, type]]));
  }

  /** @param value - Wire operand. @param path - Source pointer. @returns Typed expression. */
  public term(value: unknown, path: string): Term {
    if (typeof value === "number") {
      const scalar = decimalNumber(exactDecimal(this.numberSource(path) ?? String(finite(value, path)), path), path);
      return { kind: "literal", domain: domain("number"), value: scalar };
    }
    if (typeof value === "boolean") return { kind: "literal", domain: domain("boolean"), value };
    if (typeof value === "string") return { kind: "literal", domain: domain("text"), value };
    const raw = record(value, path, [], ["ref", "var", "path", "shape", "membersOf", "via", "type", "op", "args", "profile", "symbol", "metric", "tolerance", "unit", "value"]);
    if (Object.hasOwn(raw, "ref")) {
      const entry = wireRecord(value, path, "roleRef");
      const role = this.role(entry.ref, path + "/ref");
      return { kind: "role", ref: role.id, ...this.path(role.type, entry.path, path) };
    }
    if (Object.hasOwn(raw, "var")) {
      const entry = wireRecord(value, path, "variableRef");
      const binding = parseLocalId(entry.var, path + "/var");
      const type = this.bindings.get(binding);
      if (type === undefined) reject("Unbound lexical variable", path + "/var");
      return { kind: "variable", binding, ...this.path(type, entry.path, path) };
    }
    if (Object.hasOwn(raw, "shape")) {
      const entry = wireRecord(value, path, "shapeRef");
      const shape = parseLocalId(entry.shape, path + "/shape");
      if (!Object.hasOwn(this.shapes, shape)) reject("Unknown request-local shape", path + "/shape");
      const resolvedShape = this.shapes[shape];
      if (resolvedShape === undefined) reject("Unknown request-local shape", path + "/shape");
      return { kind: "shape", domain: domain(resolvedShape.kind === "field" || resolvedShape.kind === "graph" ? resolvedShape.kind : "geometry"), shape };
    }
    if (Object.hasOwn(raw, "membersOf")) {
      const entry = wireRecord(value, path, "collection");
      const owner = parseLocalId(entry.membersOf, path + "/membersOf");
      const ownerKind = this.bindings.has(owner) ? "variable" : "role";
      if (ownerKind === "role") this.role(owner, path + "/membersOf");
      const via = this.catalog.resolve(text(entry.via, path + "/via"), "operation", this.scope, path + "/via");
      const type = this.catalog.resolve(text(entry.type, path + "/type"), "type", this.scope, path + "/type");
      if (via.signature?.relation?.traversal !== "direct") reject("Expected binary entity relation", path + "/via");
      return { kind: "collection", domain: domain("collection"), owner, ownerKind, via: via.id, type: type.id };
    }
    if (Object.hasOwn(raw, "op")) {
      const entry = wireRecord(value, path, "call");
      return this.call(entry, path);
    }
    for (const [field, kind, result] of [["profile", "profile", "profile"], ["symbol", "value", "symbol"]] as const) {
      if (Object.hasOwn(raw, field)) {
        const entry = record(value, path, [field]);
        const symbol = this.catalog.resolve(text(entry[field], path + "/" + field), kind, this.scope, path + "/" + field);
        return { kind: "literal", domain: domain(result), value: symbol.id };
      }
    }
    if (Object.hasOwn(raw, "metric")) {
      const entry = wireRecord(value, path, "metric");
      const metric = this.catalog.resolve(text(entry.metric, path + "/metric"), "metric", this.scope, path + "/metric");
      if (metric.metric === undefined) throw new ContractFault("UnsupportedOperation", path + "/metric", "Metric has no registered tolerance schema");
      const valuePath = path + "/tolerance";
      const tolerance = normalizeQuantity(entry.tolerance, entry.unit, metric.metric.dimension, path, {
        valuePath, token: this.numberSource(valuePath),
      });
      if (tolerance.value < 0) reject("Negative metric tolerance", path + "/tolerance");
      return { kind: "metric", domain: domain("metric"), metric: metric.id, tolerance };
    }
    if (Object.hasOwn(raw, "value")) {
      const entry = wireRecord(value, path, "quantity");
      const dimension = unitDimension(entry.unit, path + "/unit");
      return { kind: "quantity", domain: { kind: "number", ...(dimension === "dimensionless" ? {} : { dimension }) },
        value: normalizeQuantity(entry.value, entry.unit, dimension, path, { token: this.numberSource(path + "/value") }) };
    }
    return reject("Unknown operand form", path);
  }

  /** @param value - Call record. @param path - Source pointer. @returns Typed call. */
  public call(value: JsonRecord, path: string): Term {
    const operation = this.catalog.resolve(text(value.op, path + "/op"), "operation", this.scope, path + "/op");
    const signature = operation.signature;
    if (signature === undefined) throw new ContractFault("UnsupportedOperation", path + "/op", "Operation has no registered signature");
    const args = array(value.args, path + "/args");
    if (args.length !== signature.args.length) reject("Incorrect argument count", path + "/args");
    if (signature.binder !== undefined) {
      // The collection is decoded in the outer scope. Only the predicate sees
      // the new binding, so a variable cannot select its own membership domain.
      const collection = this.term(args[0], path + "/args/0");
      if (collection.kind !== "collection") reject("Expected bounded membership", path + "/args/0");
      const body = wireRecord(args[1], path + "/args/1", "binder");
      const binding = parseLocalId(body.as, path + "/args/1/as");
      const predicate = this.bind(binding, collection.type, path + "/args/1/as").term(body.where, path + "/args/1/where");
      if (predicate.domain.kind !== "boolean") reject("Quantifier body must be a predicate", path + "/args/1/where");
      return { kind: "quantifier", domain: domain("boolean"), op: operation.id, mode: signature.binder, collection, binding, predicate };
    }
    const variables = new Map<string, OperandDomain>();
    const terms = args.map((arg, index) => {
      const source = path + "/args/" + String(index);
      const expected = signature.args[index];
      if (expected === undefined) reject("Missing argument schema", source);
      let term = this.term(arg, source);
      // A concrete numeric schema supplies the canonical SI unit for its bare
      // scalar shorthand. A domain variable never invents a physical dimension.
      if (expected.kind === "number" && expected.dimension !== undefined && typeof arg === "number") {
        term = { kind: "quantity", domain: expected, value: normalizeQuantity(
          arg, canonicalUnit(expected.dimension), expected.dimension, source, { valuePath: source, token: this.numberSource(source) },
        ) };
      }
      // An explicit unit-one quantity remains untyped in legacy scalar operations,
      // just like a bare literal. At a concrete dimensionless operand it must normalize
      // to exactly the same typed term as the bare shorthand, before the request is hashed.
      if (
        expected.kind === "number" &&
        expected.dimension === "dimensionless" &&
        term.kind === "quantity" &&
        term.domain.dimension === undefined &&
        term.value.unit === "1"
      ) term = { ...term, domain: expected };
      if (expected.kind === "variable") {
        if (!expected.allowed.includes(term.domain.kind)) reject("Operand domain not allowed", source);
        const bound = variables.get(expected.name);
        if (bound !== undefined && !sameDomain(bound, term.domain)) reject("Incompatible operand domains", source);
        variables.set(expected.name, term.domain);
      } else if (!sameDomain(term.domain, expected)) reject("Operand domain mismatch", source);
      return term;
    });
    const result = signature.result.kind === "variable" ? variables.get(signature.result.name) : signature.result;
    if (result === undefined) reject("Unbound result domain", path + "/op");
    return { kind: "call", domain: result, op: operation.id, args: terms, ...(signature.connective && { connective: signature.connective }) };
  }

  /** @param entry - Wire constraint. @param path - Source pointer. @returns Typed predicate and strength. */
  public constraint(entry: unknown, path: string): Constraint {
    const item = wireRecord(entry, path, "constraint");
    const id = parseLocalId(item.id, path + "/id");
    const strength = item.strength === undefined ? "hard" : choice(item.strength, ["hard", "default", "soft"], path + "/strength");
    const expression = this.call(item, path);
    if (expression.domain.kind !== "boolean") reject("Constraint must be a predicate", path + "/op");
    if (strength === "soft") {
      const tier = finite(item.tier, path + "/tier");
      const weight = finite(item.weight, path + "/weight");
      if (!Number.isSafeInteger(tier) || tier < 0 ||
          exactDecimal(this.numberSource(path + "/tier") ?? String(tier), path + "/tier").exponent < 0)
        reject("Preference tier must be an exact nonnegative integer", path + "/tier");
      if (weight <= 0) reject("Preference weight must be positive", path + "/weight");
      return { id, strength, tier, weight, expression } satisfies Constraint;
    }
    if (item.tier !== undefined || item.weight !== undefined) reject("Only soft constraints have ranking weights", path);
    return { id, strength, expression } satisfies Constraint;
  }

  /**
   * Match one typed member of a bounded collection. Derivations may constrain
   * provisional choices, but cannot create committed events or write state.
   * @param input - Declarative local rule. @param path - Source pointer.
   * @returns Symbolic rule, retaining stable effect identifiers for T04.
   */
  public rule(input: unknown, path: string): LocalRule {
    const raw = wireRecord(input, path, "rule");
    const id = parseSymbol(raw.id, path + "/id");
    if (!id.startsWith("local:")) reject("Request rule must use local namespace", path + "/id");
    const match = wireRecord(raw.match, path + "/match", "ruleMatch");
    const within = record(match.within, path + "/match/within", ["ref"]);
    const binding = parseLocalId(match.as, path + "/match/as");
    const owner = this.role(within.ref, path + "/match/within/ref");
    const type = this.catalog.resolve(text(match.type, path + "/match/type"), "type", this.scope, path + "/match/type");
    const via = this.catalog.resolve(text(match.via, path + "/match/via"), "operation", this.scope, path + "/match/via");
    if (via.signature?.relation?.traversal !== "direct") reject("Expected direct membership relation", path + "/match/via");
    const collection: CollectionTerm = { kind: "collection", domain: domain("collection"), owner: owner.id, ownerKind: "role", via: via.id, type: type.id };
    const inner = this.bind(binding, collection.type, path + "/match/as");
    const guard = raw.guard === undefined ? undefined : inner.term(raw.guard, path + "/guard");
    if (guard !== undefined && guard.domain.kind !== "boolean") reject("Rule guard must be a predicate", path + "/guard");
    const derive = uniqueById(array(raw.derive, path + "/derive").map((effect, index) => {
      const source = path + "/derive/" + String(index);
      const constraint = inner.constraint(effect, source);
      // A local rule is a constraint source, not a runtime assignment. All
      // paths retain ownership for the later solver and authority validation.
      return constraint;
    }), path + "/derive");
    if (derive.length === 0) reject("Rule requires at least one effect", path + "/derive");
    return { id, binding, collection, ...(guard === undefined ? {} : { guard }), derive };
  }
}

/**
 * Trusted pack declarations use exactly the same expression validation as director JSON.
 * Formal parameters identify role *types* only and grant no authority to create those roles.
 * Metadata-only packs can supply their own vocabulary before an installed lock exists.
 * @param catalog - Pinned catalog or the pack's formal metadata projection.
 * @param scope - Visibility of the registered operations.
 * @param types - Free parameter names and their published semantic types.
 * @returns Synchronous decoders for typed constraints and collection rules, never a command.
 */
export function packExpressions(
  catalog: Pick<Catalog, "resolve" | "isSubtype">,
  scope: CatalogScope,
  types: Readonly<Record<string, string>>,
) {
  const path = "/catalogRules";
  const roles = new Map<string, Role>();
  for (const [name, type] of Object.entries(types)) {
    const id = parseLocalId(name, path);
    const declared = catalog.resolve(parseSymbol(type, path), "type", scope, path);
    roles.set(id, { id, type: declared.id, reuse: "existing-only" });
  }
  const decoder = new ExpressionDecoder(catalog, scope, roles, {}, () => undefined);
  return {
    /** @param draft - One mandatory or ranked effect. @returns Checked, immutable predicate. */
    constraint(draft: ConstraintDraft): Constraint {
      return freezeData(decoder.constraint(decodeStrictJson(canonicalJson(draft)), path));
    },
    /** @param draft - A bounded rule over a formal owner. @returns Checked collection and effects. */
    rule(draft: LocalRuleDraft): LocalRule {
      return freezeData(decoder.rule(decodeStrictJson(canonicalJson(draft)), path));
    },
  };
}

/** Strict shared JSON/TypeScript admission boundary; it never invokes a builder or World writer. */
export class GenerationGateway {
  private readonly authority: GenerationAuthority;
  /** @param catalog - Pinned metadata. @param authority - Trusted host envelope. @param instrumentation - Optional diagnostic adapter. */
  public constructor(private readonly catalog: Catalog, authority: GenerationAuthority,
    private readonly instrumentation?: AdmissionInstrumentation) {
    // Snapshot the trusted envelope at construction, not after an asynchronous
    // hash or instrumentation phase has allowed other host work to run.
    this.authority = freezeData(structuredClone(authority));
  }

  /**
   * Both form/TS objects and director JSON flow through identical schema admission.
   * @param input - External JSON text or trusted authoring data.
   * @returns Discovery page or admitted typed command with canonical hash.
   */
  public async admit(input: unknown): Promise<Admission> {
    const instrumentation = this.instrumentation;
    return observed(instrumentation === undefined ? undefined : () => instrumentation.start("gateway.admit"), async (span) => {
      const { data: raw, numberSource } = await phase(span, "gateway.decode", () =>
        typeof input === "string"
          ? decodeWithNumberSource(input)
          : { data: decodeStrictJson(canonicalJson(input)), numberSource: () => undefined });
      if (typeof raw !== "object" || raw === null || !("op" in raw)) reject("Missing operation", "/op");
      if (raw.op === "Catalog.Discover") return phase(span, "gateway.discover", () => this.discover(raw));
      if (raw.op !== "World.Generate") throw new ContractFault("UnsupportedOperation", "/op", "Operation not implemented by admission gateway");
      const ir = await phase(span, "gateway.normalize", () => freezeData(this.normalize(raw, numberSource)));
      const hash = await phase(span, "gateway.hash", () => canonicalHash(ir));
      return { kind: "Admitted", ir, hash };
    });
  }

  /**
   * Trusted TypeScript entry uses the exact same admission path as JSON.
   * @param draft - Typed authoring data; still subject to all runtime validation.
   * @returns Normalized command admission or classified rejection.
   */
  public async admitDraft(draft: GenerationDraft): Promise<Admission> { return this.admit(draft); }

  /** @param input - Discovery wire request. @returns Scoped metadata page. */
  private async discover(input: unknown): Promise<Admission> {
    const value = wireRecord(input, "", "discovery");
    if (value.schemaVersion !== 1) reject("Unsupported schema version", "/schemaVersion");
    if (value.catalog !== this.authority.catalogId) reject("Catalog pin mismatch", "/catalog");
    if (value.setting !== this.authority.context.setting) reject("Setting outside authority", "/setting");
    const kinds: readonly SymbolKind[] = ["type", "property", "operation", "setting", "design", "subject", "profile", "rule", "provider", "value", "metric", "fieldChannel"];
    const page = await this.catalog.discover(this.authority.context, {
      limit: finite(value.limit, "/limit"),
      ...(value.kind === undefined ? {} : { kind: choice(value.kind, kinds, "/kind") }),
      ...(value.search === undefined ? {} : { search: text(value.search, "/search") }),
      ...(value.cursor === undefined ? {} : { cursor: text(value.cursor, "/cursor") }),
    });
    return { kind: "Discovery", page };
  }

  /** @param input - Generation wire request. @param numberSource - Preserved numeric tokens. @returns Canonical typed IR. */
  private normalize(input: unknown, numberSource: WireNumberSource): GenerationIR {
    const value = wireRecord(input, "", "generation");
    if (value.schemaVersion !== 1) reject("Unsupported schema version", "/schemaVersion");
    const world = parseDurableId(value.world, "/world");
    const timeline = parseDurableId(value.timeline, "/timeline");
    if (world !== this.authority.world) reject("World outside authority", "/world");
    if (timeline !== this.authority.timeline) reject("Timeline outside authority", "/timeline");
    if (value.catalog !== this.authority.catalogId) reject("Catalog pin mismatch", "/catalog");
    const revisionPath = "/expectedRevision";
    const revision = value.expectedRevision === undefined ? undefined : finite(value.expectedRevision, revisionPath);
    // Distinguish an omitted precondition from explicit zero. Fractional wire
    // values cannot acquire authority by rounding onto a safe integer.
    if (revision !== undefined && (!Number.isSafeInteger(revision) || revision < 0 ||
        exactDecimal(numberSource(revisionPath) ?? String(revision), revisionPath).exponent < 0))
      reject("Invalid revision", revisionPath);
    const context = wireRecord(value.context, "/context", "context");
    if (context.setting !== this.authority.context.setting) reject("Setting outside authority", "/context/setting");
    if (context.continuity !== this.authority.context.continuity) reject("Continuity outside authority", "/context/continuity");
    const scope = wireRecord(value.scope, "/scope", "scope");
    const frame = parseDurableId(scope.frame, "/scope/frame");
    if (frame !== this.authority.scope.frame) reject("Frame outside authority", "/scope/frame");
    const unit = text(scope.unit, "/scope/unit");
    if (unitDimension(unit, "/scope/unit") !== "length") reject("Scope requires a length unit", "/scope/unit");
    const { min, max } = authorizedScopeBounds(scope.min, scope.max, unit, this.authority.scope, numberSource);
    // A portable seed re-enters this same gateway as form/Director JSON. A fractional
    // numeric lexeme must not gain an integer identity by rounding during JSON.parse.
    if (typeof value.seed === "number" && exactDecimal(numberSource("/seed") ?? String(value.seed), "/seed").exponent < 0)
      reject("World seed must be an exact integer", "/seed");
    const seed = value.seed === undefined ? undefined : parseWorldSeed(value.seed);
    if (seed !== undefined && seed !== this.authority.seed) reject("Seed does not match World", "/seed");
    const entities = uniqueById(array(value.entities, "/entities").map((entry, index) => this.decodeRole(entry, "/entities/" + String(index))), "/entities");
    const shapes: Record<string, RequestShape> = {};
    const geometryBudget = new GeometryBudget(this.authority.maxPolygonPairs);
    if (value.shapes !== undefined) {
      if (typeof value.shapes !== "object" || value.shapes === null || Array.isArray(value.shapes)) reject("Expected named shapes", "/shapes");
      for (const [key, shape] of Object.entries(value.shapes as JsonRecord)) {
        const path = childPath("/shapes", key);
        const id = parseLocalId(key, path);
        let decoded = decodeShape(shape, path, geometryBudget, numberSource);
        if (decoded.kind === "field") {
          const channel = this.catalog.resolve(decoded.channel, "fieldChannel", this.authority.context, path + "/channel");
          const schema = channel.fieldChannel;
          if (schema === undefined || unitDimension(decoded.unit, path + "/unit") !== schema.dimension) reject("Field channel dimension mismatch", path + "/unit");
          // Preserve source sample index for range errors even though the
          // canonical field samples have already been sorted by coordinate.
          const original = wireRecord(shape, path, "field");
          for (const [index, sample] of array(original.samples, path + "/samples").entries()) {
            const source = path + "/samples/" + String(index) + "/2";
            normalizeQuantity(array(sample, source)[2], original.unit, schema.dimension, source, {
              valuePath: source, token: numberSource(source), bounds: schema,
            });
          }
          decoded = { ...decoded, channel: channel.id };
        }
        Object.defineProperty(shapes, id, { value: decoded, enumerable: true });
      }
    }
    const roleMap = new Map(entities.map((role) => [role.id, role]));
    const decoder = new ExpressionDecoder(this.catalog, this.authority.context, roleMap, shapes, numberSource);
    const roots = uniqueById(array(value.constraints, "/constraints").map((entry, index) => {
      const path = "/constraints/" + String(index);
      return decoder.constraint(entry, path);
    }), "/constraints");
    const inherited = contextualConstraints(value.contexts, entities, roots, (entry, path) => {
      const member = new ExpressionDecoder(this.catalog, this.authority.context, roleMap, shapes,
        (key) => numberSource(key.replace(path + "/args/1", path + "/value")));
      return member.constraint(entry, path);
    });
    const constraints = inherited.length ? uniqueById([...roots, ...inherited], "/constraints") : roots;
    if (value.rules !== undefined && this.authority.allowLocalRules !== true) reject("Local rules outside authority", "/rules");
    const rules = value.rules === undefined ? [] : uniqueById(array(value.rules, "/rules").map((rule, index) => decoder.rule(rule, "/rules/" + String(index))), "/rules");
    const targets = new Set<string>();
    const overrides = value.overrides === undefined ? [] : uniqueById(array(value.overrides, "/overrides").map((entry, index) => {
      const path = "/overrides/" + String(index);
      const raw = wireRecord(entry, path, "override");
      const rule = this.catalog.resolve(text(raw.rule, path + "/rule"), "rule", this.authority.context, path + "/rule");
      const effect = parseLocalId(raw.effect, path + "/effect");
      const definition = rule.effects?.find((item) => item.id === effect);
      if (definition === undefined || !definition.replaceable || definition.strength === "invariant") reject("Effect is not replaceable", path + "/effect");
      if (this.authority.replaceableEffects?.some((item) => item.rule === rule.id && item.effect === effect) !== true) reject("Effect replacement outside authority", path + "/effect");
      const selector = record(raw.selector, path + "/selector", ["ref"]);
      const role = parseLocalId(selector.ref, path + "/selector/ref");
      if (!entities.some((item) => item.id === role)) reject("Unknown override selector role", path + "/selector/ref");
      const key = canonicalJson([rule.id, effect, role]);
      if (targets.has(key)) reject("Duplicate scoped override target", path);
      targets.add(key);
      const replacement = decoder.constraint(raw.replacement, path + "/replacement");
      // The replacement is a scoped symbolic predicate. It does not erase
      // the original source or mutate the pinned catalog. T04 must join it
      // against actual matches and preserve the original support for rollback.
      return { id: parseLocalId(raw.id, path + "/id"), rule: rule.id, effect, selector: { role }, replacement };
    }), "/overrides");
    const commit = decodeCommitment(value.commit, entities.map(role => role.id),
      constraints.filter(constraint => constraint.strength === "hard").map(constraint => constraint.id), this.authority);
    return {
      schemaVersion: 1, op: "World.Generate", commandId: parseDurableId(value.commandId, "/commandId"),
      world, timeline, catalog: this.catalog.lock,
      ...(revision === undefined ? {} : { expectedRevision: revision }),
      ...(seed === undefined ? {} : { seed }), effectiveSeed: this.authority.seed,
      context: { ...this.authority.context }, scope: { frame, min, max }, commit,
      entities, shapes, constraints, rules, overrides,
    };
  }

  /** @param input - Role declaration. @param path - Source pointer. @returns Typed role. */
  private decodeRole(input: unknown, path: string): Role {
    const raw = wireRecord(input, path, "role");
    const type = this.catalog.resolve(text(raw.type, path + "/type"), "type", this.authority.context, path + "/type").id;
    const reuse = raw.reuse === undefined ? "bind-compatible" : choice(raw.reuse, ["bind-compatible", "existing-only", "new"], path + "/reuse");
    const worldRef = raw.worldRef === undefined ? undefined : parseDurableId(raw.worldRef, path + "/worldRef");
    if (reuse === "new" && worldRef !== undefined) reject("New role cannot pin an existing identity", path + "/worldRef");
    const subject = raw.subject === undefined ? undefined : this.catalog.resolve(text(raw.subject, path + "/subject"), "subject", this.authority.context, path + "/subject");
    const subjectDesign = subject?.subject?.design;
    if (subject !== undefined && subjectDesign === undefined) throw new ContractFault("UnsupportedOperation", path + "/subject", "Subject has no registered design contract");
    const designName = raw.design === undefined ? subjectDesign : text(raw.design, path + "/design");
    const designPath = raw.design === undefined ? path + "/subject" : path + "/design";
    const design = designName === undefined ? undefined : this.catalog.resolve(designName, "design", this.authority.context, designPath);
    if (design !== undefined) {
      if (design.design === undefined) throw new ContractFault("UnsupportedOperation", designPath, "Design has no registered type contract");
      if (!this.catalog.isSubtype(design.design.type, type)) reject("Exact design incompatible with requested type", designPath);
      if (subjectDesign !== undefined && subjectDesign !== design.id) reject("Subject requires a different exact design", designPath);
    }
    return {
      id: parseLocalId(raw.id, path + "/id"), type, reuse,
      ...(worldRef === undefined ? {} : { worldRef }),
      ...(design === undefined ? {} : { design: design.id }),
      ...(subject === undefined ? {} : { subject: subject.id }),
    };
  }
}
