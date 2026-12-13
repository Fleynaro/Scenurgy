import { verifyArtifactBytes } from "./artifact";
import { Catalog } from "./catalog";
import { decodeProviderParameterChoices } from "./provider-parameters";
import { decodeProviderPlanReads } from "./provider-reads";
import type { CatalogPack, PackPin, SymbolDefinition, SymbolKind, RuleEffectSchema } from "./catalog";
import { array, bool, choice, finite, record, reject, text } from "../admission/decode";
import { ContractFault } from "../values/fault";
import { parseLocalId, parseSymbol } from "../values/identity";
import type { OperandDomain, OperandSchema, OperationSignature, PropertySchema } from "../admission/schema";
import { canonicalUnit } from "../values/units";
import type { Dimension } from "../values/units";
import { decodeStrictJson } from "../admission/wire";

const kinds: readonly SymbolKind[] = ["type", "property", "operation", "setting", "design", "subject", "profile", "rule", "provider", "value", "metric", "fieldChannel"];
const operandKinds = ["entity", "number", "boolean", "text", "symbol", "geometry", "collection", "profile", "metric", "field", "graph"] as const;
const dimensions: readonly Dimension[] = ["length", "area", "volume", "mass", "time", "angle", "density", "dimensionless"];

/** @param value - Raw dimension. @param path - Source pointer. @returns Supported physical dimension. */
function dimension(value: unknown, path: string): Dimension {
  const result = choice(value, dimensions, path);
  canonicalUnit(result);
  return result;
}

/** @param value - Raw string list. @param path - Source pointer. @returns Checked list. */
function strings(value: unknown, path: string): readonly string[] {
  return array(value, path).map((item, i) => text(item, path + "/" + String(i)));
}

/** @param value - Raw concrete domain. @param path - Source pointer. @returns Concrete domain. */
function domain(value: unknown, path: string): OperandDomain {
  const raw = record(value, path, ["kind"], ["dimension"]);
  const kind = choice(raw.kind, operandKinds, path + "/kind");
  if (raw.dimension === undefined) return { kind };
  if (kind !== "number") reject("Only numeric domains have a physical dimension", path + "/dimension");
  const dim = dimension(raw.dimension, path + "/dimension");
  return dim === "dimensionless" ? { kind } : { kind, dimension: dim };
}

/** @param value - Raw operand signature. @param path - Source pointer. @returns Concrete or variable domain. */
function operand(value: unknown, path: string): OperandSchema {
  const raw = record(value, path, ["kind"], ["dimension", "name", "allowed"]);
  if (raw.kind !== "variable") return domain(value, path);
  const item = record(value, path, ["kind", "name", "allowed"]);
  return { kind: "variable", name: parseLocalId(item.name, path + "/name"),
    allowed: array(item.allowed, path + "/allowed").map((v, i) => choice(v, operandKinds, path + "/allowed/" + String(i))) };
}

/** @param value - Raw signature. @param path - Source pointer. @returns Checked operation signature. */
function signature(value: unknown, path: string): OperationSignature {
  const raw = record(value, path, ["args", "result"], ["binder", "relation", "connective"]);
  const relation = raw.relation === undefined ? undefined : record(raw.relation, path + "/relation", ["traversal"], ["inverse"]);
  return {
    args: array(raw.args, path + "/args").map((item, i) => operand(item, path + "/args/" + String(i))),
    result: operand(raw.result, path + "/result"),
    ...(raw.connective === undefined ? {} : { connective: choice(raw.connective, ["and", "or", "not"], path + "/connective") }),
    ...(raw.binder === undefined ? {} : { binder: choice(raw.binder, ["forall", "exists"], path + "/binder") }),
    ...(relation === undefined ? {} : { relation: { traversal: choice(relation.traversal, ["direct"], path + "/relation/traversal"),
      ...(relation.inverse === undefined ? {} : { inverse: parseSymbol(relation.inverse, path + "/relation/inverse") }) } }),
  };
}

/** @param value - Raw property. @param path - Source pointer. @returns Checked property schema. */
function property(value: unknown, path: string): PropertySchema {
  const raw = record(value, path, ["appliesTo", "domain", "owner"], ["targetType"]);
  const result = domain(raw.domain, path + "/domain");
  if (raw.targetType !== undefined && result.kind !== "entity") reject("Only an entity domain can traverse a target type", path + "/targetType");
  return { appliesTo: strings(raw.appliesTo, path + "/appliesTo"), domain: result,
    owner: choice(raw.owner, ["generation", "specialist", "world", "projection", "action"], path + "/owner"),
    ...(raw.targetType === undefined ? {} : { targetType: parseSymbol(raw.targetType, path + "/targetType") }) };
}

/** @param value - Raw rule effect. @param path - Source pointer. @returns Checked effect metadata. */
function effect(value: unknown, path: string): RuleEffectSchema {
  const raw = record(value, path, ["id", "replaceable", "strength"]);
  return { id: parseLocalId(raw.id, path + "/id"), replaceable: bool(raw.replaceable, path + "/replaceable"),
    strength: choice(raw.strength, ["invariant", "hard", "default", "soft"], path + "/strength") };
}

/** @param value - Raw symbol metadata. @param path - Source pointer. @returns Validated data-only symbol. */
function symbol(value: unknown, path: string): SymbolDefinition {
  const raw = record(value, path, ["id", "kind", "label"], ["aliases", "settings", "parents", "outputs", "parameterChoices", "planReads", "signature", "property", "metric", "fieldChannel", "effects", "design", "subject"]);
  const outputs = raw.outputs === undefined ? undefined : strings(raw.outputs, path + "/outputs");
  const metric = raw.metric === undefined ? undefined : record(raw.metric, path + "/metric", ["dimension"]);
  const channel = raw.fieldChannel === undefined ? undefined : record(raw.fieldChannel, path + "/fieldChannel", ["dimension"], ["min", "max"]);
  const design = raw.design === undefined ? undefined : record(raw.design, path + "/design", ["type", "edition"], ["artifactDigest"]);
  const subject = raw.subject === undefined ? undefined : record(raw.subject, path + "/subject", ["design"]);
  return {
    id: parseSymbol(raw.id, path + "/id"), kind: choice(raw.kind, kinds, path + "/kind"), label: text(raw.label, path + "/label"),
    ...(raw.aliases === undefined ? {} : { aliases: strings(raw.aliases, path + "/aliases") }),
    ...(raw.settings === undefined ? {} : { settings: strings(raw.settings, path + "/settings") }),
    ...(raw.parents === undefined ? {} : { parents: strings(raw.parents, path + "/parents") }),
    ...(outputs === undefined ? {} : { outputs }),
    ...(raw.parameterChoices === undefined ? {} : { parameterChoices: decodeProviderParameterChoices(raw.parameterChoices, outputs, path + "/parameterChoices") }),
    ...(raw.planReads === undefined ? {} : { planReads: decodeProviderPlanReads(raw.planReads, path + "/planReads") }),
    ...(raw.signature === undefined ? {} : { signature: signature(raw.signature, path + "/signature") }),
    ...(raw.property === undefined ? {} : { property: property(raw.property, path + "/property") }),
    ...(metric === undefined ? {} : { metric: { dimension: dimension(metric.dimension, path + "/metric/dimension") } }),
    ...(channel === undefined ? {} : { fieldChannel: { dimension: dimension(channel.dimension, path + "/fieldChannel/dimension"),
      ...(channel.min === undefined ? {} : { min: finite(channel.min, path + "/fieldChannel/min") }),
      ...(channel.max === undefined ? {} : { max: finite(channel.max, path + "/fieldChannel/max") }) } }),
    ...(raw.effects === undefined ? {} : { effects: array(raw.effects, path + "/effects").map((item, i) => effect(item, path + "/effects/" + String(i))) }),
    ...(design === undefined ? {} : { design: { type: parseSymbol(design.type, path + "/design/type"), edition: parseLocalId(design.edition, path + "/design/edition"),
      ...(design.artifactDigest === undefined ? {} : { artifactDigest: text(design.artifactDigest, path + "/design/artifactDigest") }) } }),
    ...(subject === undefined ? {} : { subject: { design: parseSymbol(subject.design, path + "/subject/design") } }),
  };
}

/** Host-resolved manifest bytes; digest covers the complete JSON manifest, not a self-referential digest field. */
export interface ManifestSource {
  /** @param pin - Exact required manifest pin. @returns Raw bytes or missing artifact. */
  read(pin: PackPin): Promise<Uint8Array | undefined>;
}

/** Trusted bound on cumulative manifest work, independent of world dimensions. */
export interface ManifestLimits {
  readonly maxPacks: number;
  readonly maxManifestBytes: number;
  readonly maxTotalBytes: number;
}

/**
 * Load a pinned data-only catalog. Each manifest is verified before decoding,
 * dependencies must refer to exact pins in the same lock, and no executable
 * code is imported. The trusted direct Catalog.open path remains useful for
 * statically linked metadata. Binary model verification remains independent.
 * @param pins - Host-authorized manifest pins.
 * @param source - Host-controlled content resolver.
 * @param limits - Trusted aggregate work budget.
 * @returns Resolved catalog or a classified failure; no partial installation.
 */
export async function loadCatalog(pins: readonly PackPin[], source: ManifestSource,
  limits: ManifestLimits = { maxPacks: 64, maxManifestBytes: 1024 * 1024, maxTotalBytes: 8 * 1024 * 1024 }): Promise<Catalog> {
  for (const n of Object.values(limits)) if (!Number.isSafeInteger(n) || n < 0) throw new RangeError("Invalid manifest budget");
  if (pins.length > limits.maxPacks) throw new ContractFault("BudgetExceeded", "/pins", "Pack count exceeded");
  // Capture exact trusted pins before any async resolver can yield.
  const snapshot = structuredClone(pins);
  const lookup = new Map<string, PackPin>();
  for (const [index, pin] of snapshot.entries()) {
    const path = "/pins/" + String(index);
    parseSymbol(pin.namespace + ":pack", path + "/namespace");
    if (lookup.has(pin.namespace)) reject("Duplicate pack namespace", path);
    if (!/^[0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?$/u.test(pin.version) || !/^[0-9a-f]{64}$/u.test(pin.digest) || pin.digest.length !== 64) reject("Invalid exact pin", path);
    lookup.set(pin.namespace, pin);
  }
  const installed: CatalogPack[] = [];
  let total = 0;
  for (const [index, pin] of snapshot.entries()) {
    const path = "/pins/" + String(index);
    const bytes = await verifyArtifactBytes(await source.read(Object.freeze({ ...pin })), pin.digest, Math.min(limits.maxManifestBytes, limits.maxTotalBytes - total), path);
    total += bytes.byteLength;
    let raw: unknown;
    try { raw = decodeStrictJson(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch (error) {
      if (error instanceof ContractFault) throw new ContractFault(error.code, path + error.path, error.message);
      return reject("Invalid UTF-8 manifest", path);
    }
    const manifest = record(raw, path, ["schemaVersion", "namespace", "version", "dependencies", "symbols"], ["surfaceProfiles"]);
    // The pinned artifact covers appearance data, but the catalog does not
    // resolve PBR factors or infer optical/physical substance from them.
    if (manifest.surfaceProfiles !== undefined &&
      array(manifest.surfaceProfiles, path + "/surfaceProfiles").length > 128)
      throw new ContractFault("BudgetExceeded", path + "/surfaceProfiles", "Manifest surface profile limit exceeded");
    if (manifest.schemaVersion !== 1 || manifest.namespace !== pin.namespace || manifest.version !== pin.version) reject("Manifest identity does not match pin", path);
    const dependencies = new Set<string>();
    for (const [i, item] of array(manifest.dependencies, path + "/dependencies").entries()) {
      const depPath = path + "/dependencies/" + String(i);
      const dep = record(item, depPath, ["namespace", "version", "digest"]);
      const namespace = text(dep.namespace, depPath + "/namespace");
      if (namespace === pin.namespace || dependencies.has(namespace)) reject("Invalid duplicate or self dependency", depPath);
      dependencies.add(namespace);
      const match = lookup.get(namespace);
      if (match === undefined || match.version !== dep.version || match.digest !== dep.digest) throw new ContractFault("PackageUnavailable", depPath, "Exact dependency pin unavailable");
    }
    installed.push({ ...pin, symbols: array(manifest.symbols, path + "/symbols").map((item, i) => symbol(item, path + "/symbols/" + String(i))) });
  }
  return Catalog.open(snapshot, installed);
}
