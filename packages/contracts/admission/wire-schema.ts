import type { OperationSignature, OperandSchema } from "./schema";
import { record } from "./decode";
import type { JsonRecord } from "./decode";

/** Small JSON Schema 2020-12 fragment vocabulary used by the public wire grammar. */
export interface JsonSchema {
  readonly $ref?: string;
  readonly type?: "object" | "array" | "string" | "number" | "integer" | "boolean";
  readonly const?: string | number | boolean;
  readonly enum?: readonly string[];
  readonly pattern?: string;
  readonly minimum?: number;
  readonly maximum?: number;
  readonly minItems?: number;
  readonly maxItems?: number;
  readonly uniqueItems?: boolean;
  readonly items?: JsonSchema | false;
  readonly prefixItems?: readonly JsonSchema[];
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly additionalProperties?: boolean | JsonSchema;
  readonly propertyNames?: JsonSchema;
  readonly anyOf?: readonly JsonSchema[];
  readonly oneOf?: readonly JsonSchema[];
  readonly description?: string;
}

/** Record schemas share their exact key sets with the runtime boundary decoder. */
interface RecordSchema extends JsonSchema {
  readonly type: "object";
  readonly properties: Readonly<Record<string, JsonSchema>>;
  readonly required: readonly string[];
  readonly additionalProperties: false;
}

/** @param properties - Field schemas. @param optional - Optional keys. @returns Strict record shape. */
function object(properties: Readonly<Record<string, JsonSchema>>, optional: readonly string[] = []): RecordSchema {
  return { type: "object", properties, required: Object.keys(properties).filter((key) => !optional.includes(key)), additionalProperties: false };
}

/** @param name - Shared definition name. @returns Recursive reference. */
function ref(name: string): JsonSchema { return { $ref: "#/$defs/" + name }; }
/** @param item - Item schema. @returns Array schema. */
function list(item: JsonSchema): JsonSchema { return { type: "array", items: item }; }
/** @param values - Allowed choices. @returns Enum schema. */
function choices(...values: readonly string[]): JsonSchema { return { type: "string", enum: values }; }
/** @param items - Ordered tuple item schemas. @returns Fixed tuple schema. */
function tuple(...items: readonly JsonSchema[]): JsonSchema {
  return { type: "array", prefixItems: items, minItems: items.length, maxItems: items.length, items: false };
}

const str = { type: "string" } as const;
const num = { type: "number" } as const;
const bool = { type: "boolean" } as const;
const uint = { type: "integer", minimum: 0, maximum: Number.MAX_SAFE_INTEGER } as const;
const local = { type: "string", pattern: "^[A-Za-z][A-Za-z0-9_.-]{0,127}$" } as const;
const durable = { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9_.:-]{0,191}$" } as const;
const op = ref("operand");
const vec2 = tuple(num, num);
const vec3 = tuple(num, num, num);
const quantity = object({ value: num, unit: str });
const collection = object({ membersOf: local, via: str, type: str });
const call = object({ op: str, args: list(op) });
const roleRef = object({ ref: local, path: list(str) }, ["path"]);
const variableRef = object({ var: local, path: list(str) }, ["path"]);
const binder = object({ as: local, where: op });
const shapeRef = object({ shape: local });
const profile = object({ profile: str });
const symbol = object({ symbol: str });
const metric = object({ metric: str, tolerance: { type: "number", minimum: 0 }, unit: str });
const constraint = object({ id: local, op: str, args: list(op), strength: choices("hard", "default", "soft"), tier: uint, weight: num }, ["strength", "tier", "weight"]);
const hardConstraint = object({ id: local, op: str, args: list(op), strength: choices("hard", "default") }, ["strength"]);
const softConstraint = object({ id: local, op: str, args: list(op), strength: { const: "soft" }, tier: uint, weight: num });
const role = object({ id: local, type: str, reuse: choices("bind-compatible", "existing-only", "new"), worldRef: durable, design: str, subject: str }, ["reuse", "worldRef", "design", "subject"]);
const ruleMatch = object({ type: str, as: local, within: object({ ref: local }), via: str });
const rule = object({ id: { type: "string", pattern: "^local:[A-Za-z][A-Za-z0-9_.-]{0,127}$" }, match: ruleMatch, guard: op, derive: { ...list(ref("constraint")), minItems: 1 } }, ["guard"]);
const override = object({ id: local, rule: str, effect: local, selector: object({ ref: local }), replacement: ref("constraint") });
const point = object({ kind: { const: "point" }, position: vec3 });
const volume = object({ kind: { const: "volume" }, min: vec3, max: vec3 });
const path = object({ kind: { const: "path" }, vertices: { ...list(vec2), minItems: 2 } });
const region = object({ kind: { const: "region" }, vertices: { ...list(vec2), minItems: 3 } });
// Signed grid indices are legal; use a signed integer schema for cell coordinates.
const gridIndex = { type: "integer", minimum: -Number.MAX_SAFE_INTEGER, maximum: Number.MAX_SAFE_INTEGER } as const;
const signedField = object({ kind: { const: "field" }, channel: str, unit: str, origin: vec2, cellSize: num,
  samples: list(tuple(gridIndex, gridIndex, num)), interpolation: { const: "cellConstant" }, bounds: tuple(gridIndex, gridIndex, gridIndex, gridIndex) });
const graph = object({ kind: { const: "graph" }, directed: bool, nodes: list(local), edges: list(object({ id: local, from: local, to: local })) });
const context = object({ setting: str, continuity: durable });
const scope = object({ frame: durable, unit: str, min: vec3, max: vec3 });
/** Evidence-delivery policies shared by the structural schema and normalized IR. */
export const commitmentPolicies = Object.freeze(["requiredNow", "guaranteedLater", "optionalLater"] as const);
const localSet = { ...list(local), uniqueItems: true } satisfies JsonSchema;
const commitmentGroup = {
  ...object({ id: local, policy: choices(...commitmentPolicies), roles: localSet, constraints: localSet }),
  anyOf: [{ properties: { roles: { minItems: 1 } } }, { properties: { constraints: { minItems: 1 } } }],
} satisfies RecordSchema;
const commit = object({
  extent: { const: "declaredRoles" }, evidence: { const: "staticGeometry" }, allowPartial: bool,
  groups: list(ref("commitmentGroup")),
}, ["groups"]);
const parameterDefault = object({ op: str, value: { anyOf: [str, bool, num, quantity] } });
const parameterContext = object({ id: local, parent: local, roles: localSet, defaults: list(ref("parameterDefault")) }, ["parent"]);
const generation = object({
  schemaVersion: { const: 1 }, op: { const: "World.Generate" }, commandId: durable, world: durable, timeline: durable,
  expectedRevision: uint, catalog: str, seed: { anyOf: [uint, { type: "string", pattern: "^(0|[1-9][0-9]*)$" }] },
  context, scope, commit,
  entities: list(ref("role")), contexts: list(ref("parameterContext")), shapes: { type: "object", propertyNames: local, additionalProperties: ref("shape") },
  constraints: list(ref("constraint")), rules: list(ref("rule")), overrides: list(ref("override")),
}, ["expectedRevision", "seed", "contexts", "shapes", "rules", "overrides"]);
const discovery = object({ schemaVersion: { const: 1 }, op: { const: "Catalog.Discover" }, catalog: str, setting: str,
  limit: { type: "integer", minimum: 1, maximum: 100 }, kind: choices("type", "property", "operation", "setting", "design", "subject", "profile", "rule", "provider", "value", "metric", "fieldChannel"), search: str, cursor: str }, ["kind", "search", "cursor"]);

/** Shared runtime record shapes. This is the structural grammar, not a second solver. */
const records = {
  generation, parameterDefault, parameterContext, discovery, role, constraint, rule, ruleMatch, override, call, roleRef, variableRef, binder,
  shapeRef, collection, profile, symbol, metric, quantity, point, volume, path, region, field: signedField, graph,
  context, scope, commit, commitmentGroup,
};

/**
 * Validate exact record keys using the same definitions exported to forms and LLMs.
 * Field values, catalog references, unit conversions and authority still go through
 * the ordinary runtime validator; JSON Schema alone cannot prove these.
 * @param input - Raw record. @param path - Original JSON pointer. @param name - Grammar record.
 * @returns Narrowed record.
 */
export function wireRecord(input: unknown, path: string, name: keyof typeof records): JsonRecord {
  const shape = records[name];
  return record(input, path, shape.required, Object.keys(shape.properties).filter((key) => !shape.required.includes(key)));
}

/** Fully self-contained structural schema, plus per-operation semantic annotations. */
export interface DirectorSchema extends JsonSchema {
  readonly $schema: "https://json-schema.org/draft/2020-12/schema";
  readonly $defs: Readonly<Record<string, JsonSchema>>;
}

/**
 * Return a detached schema document so consumers cannot mutate runtime grammar.
 * Catalog-specific signatures are exported separately from the same registered
 * definitions the expression decoder uses.
 * @returns Draft 2020-12 structural request schema.
 */
export function exportDirectorSchema(): DirectorSchema {
  return structuredClone({
    $schema: "https://json-schema.org/draft/2020-12/schema",
    oneOf: [ref("generation"), ref("discovery")],
    $defs: {
      ...records,
      operand: { anyOf: [num, bool, str, roleRef, variableRef, shapeRef, collection, call, profile, symbol, metric, quantity, binder] },
      constraint: { oneOf: [hardConstraint, softConstraint] },
      shape: { oneOf: [point, volume, path, region, signedField, graph] },
    },
  });
}

/** @param domain - Registered operand schema. @returns Structural candidates for this argument. */
function argument(domain: OperandSchema): JsonSchema {
  const candidates: JsonSchema[] = [roleRef, variableRef, call];
  const kinds = domain.kind === "variable" ? domain.allowed : [domain.kind];
  for (const kind of kinds) {
    switch (kind) {
      case "number": candidates.push(num, quantity); break;
      case "boolean": candidates.push(bool); break;
      case "text": candidates.push(str); break;
      case "symbol": candidates.push(symbol); break;
      case "profile": candidates.push(profile); break;
      case "metric": candidates.push(metric); break;
      case "collection": candidates.push(collection); break;
      case "geometry": case "field": case "graph": candidates.push(shapeRef); break;
      case "entity": break;
    }
  }
  return { anyOf: candidates };
}

/**
 * Build a self-contained, catalog-signature-derived call schema. Dynamic
 * path typing and domain-variable unification are still runtime checks.
 * @param id - Canonical operation symbol.
 * @param signature - Exact registered signature.
 * @returns A draft 2020-12 document for this operation's wire call.
 */
export function exportOperationSchema(id: string, signature: OperationSignature): DirectorSchema {
  const args = signature.binder === undefined ? signature.args.map(argument) : [collection, binder];
  return structuredClone({
    ...object({ op: { const: id }, args: tuple(...args) }),
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $defs: exportDirectorSchema().$defs,
    description: "Structural call schema; catalog, scope, units, lexical binding and semantic domains are validated by the gateway.",
  });
}
