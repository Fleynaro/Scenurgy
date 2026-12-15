import { ContractFault, childPath } from "./fault";

/** Explicit finite admission budget for external or trusted authoring input. */
export interface InputLimits {
  /** Maximum UTF-8 bytes of input and canonical output. */
  readonly maxBytes: number;
  /** Root is depth zero; nested object/array values add one. */
  readonly maxDepth: number;
  /** Total visited scalar/container nodes, counting repeated references separately. */
  readonly maxNodes: number;
  /** Maximum elements in any single ordered array. */
  readonly maxArrayItems: number;
  /** Maximum own enumerable string fields in any single object. */
  readonly maxObjectFields: number;
}

/** Initial boundary profile, adjustable by a trusted bounded gateway policy. */
export const defaultInputLimits: Readonly<InputLimits> = Object.freeze({
  maxBytes: 1024 * 1024,
  maxDepth: 64,
  maxNodes: 100_000,
  maxArrayItems: 10_000,
  maxObjectFields: 10_000,
});

const encoder = new TextEncoder();

/**
 * Guard configuration independently of the untrusted payload. The absolute
 * recursion bound avoids a JS stack failure even under an incorrect host policy.
 * @param limits - Trusted admission policy.
 */
export function validateLimits(limits: InputLimits): void {
  for (const value of Object.values(limits)) {
    if (!Number.isSafeInteger(value) || value < 0) throw new RangeError("Invalid input budget");
  }
  if (limits.maxDepth > 128 || limits.maxNodes < 1 || limits.maxBytes < 1) {
    throw new RangeError("Unsafe input budget");
  }
}

/** Internal canonical writer with explicit resource accounting and cycle detection. */
class CanonicalWriter {
  private readonly fragments: string[] = [];
  private readonly ancestors = new WeakSet();
  private bytes = 0;
  private nodes = 0;

  /** @param limits - Validated admission policy. */
  public constructor(private readonly limits: InputLimits) {}

  /**
   * Append one UTF-8 fragment only if it fits. Check UTF-16 length first to avoid
   * allocating an encoded copy of a string already larger than the entire budget.
   * @param text - Serialized fragment.
   * @param path - Input path responsible for this fragment.
   */
  private append(text: string, path: string): void {
    const remaining = this.limits.maxBytes - this.bytes;
    if (text.length > remaining) throw new ContractFault("BudgetExceeded", path, "Canonical byte budget exceeded");
    // Constructor tables emit many tiny numeric, identifier and punctuation
    // fragments. ASCII bytes and code units are identical; avoid allocating
    // one Uint8Array per token. A non-ASCII code unit delegates the *whole*
    // fragment to UTF-8, preserving surrogate pairs and replacement handling.
    let length = text.length;
    for (let i = 0; i < text.length; i++) {
      if (text.charCodeAt(i) > 0x7f) {
        length = encoder.encode(text).byteLength;
        break;
      }
    }
    if (length > remaining) throw new ContractFault("BudgetExceeded", path, "Canonical byte budget exceeded");
    this.bytes += length;
    this.fragments.push(text);
  }

  /**
   * Encode a scalar or container using one common JSON representation.
   * @param input - Untrusted value; never invokes custom toJSON or getters.
   * @param path - JSON Pointer for diagnostics.
   * @param depth - Current nesting depth.
   */
  public visit(input: unknown, path: string, depth: number): void {
    if (depth > this.limits.maxDepth || ++this.nodes > this.limits.maxNodes) {
      throw new ContractFault("BudgetExceeded", path, "Input depth or node budget exceeded");
    }
    if (input === null || typeof input === "boolean" || typeof input === "string" || typeof input === "number") {
      if (typeof input === "number" && !Number.isFinite(input)) {
        throw new ContractFault("InvalidRequirement", path, "Number must be finite");
      }
      if (typeof input === "string" && input.length > this.limits.maxBytes - this.bytes) {
        throw new ContractFault("BudgetExceeded", path, "Canonical byte budget exceeded");
      }
      // ECMAScript JSON number encoding normalizes negative zero to zero.
      this.append(JSON.stringify(input), path);
      return;
    }
    if (typeof input !== "object") {
      throw new ContractFault("InvalidRequirement", path, "Expected a JSON-compatible value");
    }
    if (this.ancestors.has(input)) {
      throw new ContractFault("InvalidRequirement", path, "Cyclic input is not JSON");
    }
    if (Object.getOwnPropertySymbols(input).length !== 0) {
      throw new ContractFault("InvalidRequirement", path, "Symbol properties are not JSON");
    }

    // Only the active ancestry is tracked. Reusing an immutable child twice is
    // valid and produces the same representation as two independent copies.
    this.ancestors.add(input);
    try {
      if (Array.isArray(input)) this.array(input, path, depth);
      else this.object(input, path, depth);
    } finally {
      this.ancestors.delete(input);
    }
  }

  /**
   * Read a data property without invoking an accessor. Missing/sparse array
   * elements and hidden properties must not silently become null or disappear.
   * @param owner - Input object or array.
   * @param key - Own property key.
   * @param path - Property JSON Pointer.
   * @returns Raw data value, still untrusted.
   */
  private data(owner: object, key: string, path: string): unknown {
    const descriptor = Object.getOwnPropertyDescriptor(owner, key);
    if (descriptor === undefined || !descriptor.enumerable || !("value" in descriptor)) {
      throw new ContractFault("InvalidRequirement", path, "Expected an own enumerable data property");
    }
    return descriptor.value as unknown;
  }

  /**
   * Preserve array order. Set-valued semantic operands are normalized later by
   * their registered schema, never by sorting arbitrary JSON arrays.
   * @param input - JSON array.
   * @param path - Current JSON Pointer.
   * @param depth - Current nesting depth.
   */
  private array(input: readonly unknown[], path: string, depth: number): void {
    if (input.length > this.limits.maxArrayItems) {
      throw new ContractFault("BudgetExceeded", path, "Array item budget exceeded");
    }
    if (Object.getOwnPropertyNames(input).length !== input.length + 1) {
      throw new ContractFault("InvalidRequirement", path, "Sparse or extended arrays are not JSON");
    }
    this.append("[", path);
    for (let index = 0; index < input.length; index += 1) {
      if (index !== 0) this.append(",", path);
      const key = String(index);
      const next = childPath(path, key);
      this.visit(this.data(input, key, next), next, depth + 1);
    }
    this.append("]", path);
  }

  /**
   * Sort object keys by UTF-16 code unit, independent of locale and insertion
   * order. Serialize directly because JSON.stringify would reorder integer keys.
   * @param input - Plain JSON object (ordinary or null prototype).
   * @param path - Current JSON Pointer.
   * @param depth - Current nesting depth.
   */
  private object(input: object, path: string, depth: number): void {
    const prototype: unknown = Object.getPrototypeOf(input);
    if (prototype !== Object.prototype && prototype !== null) {
      throw new ContractFault("InvalidRequirement", path, "Expected a plain JSON object");
    }
    const keys = Object.getOwnPropertyNames(input);
    if (keys.length > this.limits.maxObjectFields) {
      throw new ContractFault("BudgetExceeded", path, "Object field budget exceeded");
    }
    keys.sort();
    this.append("{", path);
    for (const [index, key] of keys.entries()) {
      if (index !== 0) this.append(",", path);
      const next = childPath(path, key);
      if (key.length > this.limits.maxBytes - this.bytes) {
        throw new ContractFault("BudgetExceeded", next, "Canonical byte budget exceeded");
      }
      this.append(JSON.stringify(key) + ":", next);
      this.visit(this.data(input, key, next), next, depth + 1);
    }
    this.append("}", path);
  }

  /** @returns Canonical UTF-16 string representing bounded UTF-8 JSON bytes. */
  public result(): string { return this.fragments.join(""); }
}

/**
 * Encode valid JSON values deterministically, without semantic assumptions.
 * @param input - Unknown raw value from JSON or a trusted authoring combinator.
 * @param limits - Trusted finite input policy.
 * @returns Canonical JSON, or throws a classified ContractFault.
 */
export function canonicalJson(input: unknown, limits: InputLimits = defaultInputLimits): string {
  validateLimits(limits);
  const writer = new CanonicalWriter(limits);
  writer.visit(input, "", 0);
  return writer.result();
}

/**
 * Admit external JSON text before parsing, then validate the resulting value.
 * JSON member-name duplicates are not detected by native JSON.parse; the
 * public gateway must use its stricter wire decoder before schema acceptance.
 * @param text - Raw JSON request text.
 * @param limits - Trusted finite admission policy.
 * @returns Validated but still schema-agnostic data.
 */
export function decodeBoundedJson(text: string, limits: InputLimits = defaultInputLimits): unknown {
  validateLimits(limits);
  if (text.length > limits.maxBytes || encoder.encode(text).byteLength > limits.maxBytes) {
    throw new ContractFault("BudgetExceeded", "", "Raw input byte budget exceeded");
  }
  let value: unknown;
  try { value = JSON.parse(text); }
  catch { throw new ContractFault("InvalidRequirement", "", "Malformed JSON"); }
  canonicalJson(value, limits);
  return value;
}

/**
 * Hash canonical UTF-8 bytes using Web Crypto, available in browser workers and
 * the pinned Node runtime. Never use a short random draw as an entity identity.
 * @param input - JSON-compatible value.
 * @param limits - Trusted finite input policy.
 * @returns Lowercase 64-character SHA-256 digest.
 */
export async function canonicalHash(input: unknown, limits: InputLimits = defaultInputLimits): Promise<string> {
  const bytes = encoder.encode(canonicalJson(input, limits));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
