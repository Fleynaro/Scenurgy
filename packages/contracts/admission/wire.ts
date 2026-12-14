import { canonicalJson, defaultInputLimits, validateLimits } from "../values/canonical";
import type { InputLimits } from "../values/canonical";
import { childPath, ContractFault } from "../values/fault";

/**
 * A bounded JSON grammar pass preserves source paths before JSON.parse loses
 * duplicate member names. It does not construct an additional object graph.
 * String tokens are decoded by the platform JSON parser, including escapes.
 */
class WireScanner {
  private cursor = 0;
  private nodes = 0;
  private readonly token = /"(?:[^"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?|true|false|null/y;

  /**
   * @param text - Byte-admitted JSON text.
   * @param limits - Validated input limits.
   * @param onNumber - Optional host capture of numeric tokens before native parsing.
   */
  public constructor(
    private readonly text: string,
    private readonly limits: InputLimits,
    private readonly onNumber?: (path: string, token: string) => void,
  ) {}

  /** Skip only the four JSON whitespace code points. */
  private space(): void {
    while (this.cursor < this.text.length && /[ \t\r\n]/.test(this.text.charAt(this.cursor))) this.cursor++;
  }

  /** @param path - Current input location. @returns Never; raises a classified syntax error. */
  private invalid(path: string): never {
    throw new ContractFault("InvalidRequirement", path, "Malformed JSON");
  }

  /** @param path - Current input location. @returns One complete lexical value token. */
  private scalar(path: string): string {
    this.token.lastIndex = this.cursor;
    const match = this.token.exec(this.text);
    if (match === null) return this.invalid(path);
    // JSON forbids literal C0 controls even inside a quoted string. Check the
    // raw token before handing it to JSON.parse; escaped controls remain legal.
    const token = match[0];
    if (token.charAt(0) === '"') {
      for (let index = 1; index < token.length - 1; index++) {
        if (token.charCodeAt(index) < 32) this.invalid(path);
      }
    }
    this.cursor = this.token.lastIndex;
    return token;
  }

  /** @param path - Input location. @param depth - Current nesting depth. */
  private value(path: string, depth: number): void {
    if (depth > this.limits.maxDepth || ++this.nodes > this.limits.maxNodes) {
      throw new ContractFault("BudgetExceeded", path, "Wire depth or node budget exceeded");
    }
    this.space();
    const start = this.text.charAt(this.cursor);
    if (start === "{") this.object(path, depth);
    else if (start === "[") this.array(path, depth);
    else {
      const scalar = this.scalar(path);
      if (this.onNumber !== undefined && /^[-0-9]/u.test(scalar)) this.onNumber(path, scalar);
    }
  }

  /** @param path - Object pointer. @param depth - Current nesting depth. */
  private object(path: string, depth: number): void {
    this.cursor++;
    this.space();
    const keys = new Set<string>();
    if (this.text.charAt(this.cursor) === "}") { this.cursor++; return; }
    for (;;) {
      this.space();
      if (this.text.charAt(this.cursor) !== '"') this.invalid(path);
      const key: unknown = JSON.parse(this.scalar(path));
      // String token is guaranteed by the grammar; narrow the platform result.
      if (typeof key !== "string") this.invalid(path);
      const next = childPath(path, key);
      if (keys.has(key)) throw new ContractFault("InvalidRequirement", next, "Duplicate JSON member");
      keys.add(key);
      if (keys.size > this.limits.maxObjectFields) throw new ContractFault("BudgetExceeded", next, "Object field budget exceeded");
      this.space();
      if (this.text.charAt(this.cursor++) !== ":") this.invalid(next);
      this.value(next, depth + 1);
      this.space();
      const delimiter = this.text.charAt(this.cursor++);
      if (delimiter === "}") return;
      if (delimiter !== ",") this.invalid(path);
    }
  }

  /** @param path - Array pointer. @param depth - Current nesting depth. */
  private array(path: string, depth: number): void {
    this.cursor++;
    this.space();
    if (this.text.charAt(this.cursor) === "]") { this.cursor++; return; }
    for (let index = 0;; index++) {
      const next = childPath(path, String(index));
      if (index >= this.limits.maxArrayItems) throw new ContractFault("BudgetExceeded", next, "Array item budget exceeded");
      this.value(next, depth + 1);
      this.space();
      const delimiter = this.text.charAt(this.cursor++);
      if (delimiter === "]") return;
      if (delimiter !== ",") this.invalid(path);
    }
  }

  /** Validate one complete JSON document, rejecting trailing tokens. */
  public scan(): void {
    this.value("", 0);
    this.space();
    if (this.cursor !== this.text.length) this.invalid("");
  }
}

/**
 * Strict external decoder: duplicate names (including escaped equivalents)
 * fail at their JSON Pointer before native parsing. Canonical encoding then
 * rejects nonfinite numbers and enforces the normalized byte budget.
 * @param text - Raw external JSON.
 * @param limits - Trusted admission policy.
 * @param onNumber - Optional capture of exact numeric spelling at a JSON Pointer.
 * @returns JSON-compatible data, still requiring registered semantic validation.
 */
export function decodeStrictJson(
  text: string,
  limits: InputLimits = defaultInputLimits,
  onNumber?: (path: string, token: string) => void,
): unknown {
  // Reuse the canonical codec's policy validation, including its stack bound.
  validateLimits(limits);
  if (text.length > limits.maxBytes || new TextEncoder().encode(text).byteLength > limits.maxBytes) {
    throw new ContractFault("BudgetExceeded", "", "Raw input byte budget exceeded");
  }
  new WireScanner(text, limits, onNumber).scan();
  const result: unknown = JSON.parse(text);
  canonicalJson(result, limits);
  return result;
}

/**
 * @param path - JSON Pointer of a schema-selected physical scalar.
 * @returns Its original token when native parsing changed its spelling.
 */
export type WireNumberSource = (path: string) => string | undefined;

/**
 * Preserve lexical evidence only where the parsed number's shortest spelling
 * would differ. Bound the aggregate pointer and token index independently
 * from the admitted input bytes, including paths through large object keys.
 *
 * @param text - Raw director JSON.
 * @param limits - Trusted whole-input limits.
 * @returns Parsed data and a session-local number source.
 */
export function decodeWithNumberSource(text: string, limits: InputLimits = defaultInputLimits): {
  readonly data: unknown;
  readonly numberSource: WireNumberSource;
} {
  const tokens = new Map<string, string>();
  const maxUnits = Math.min(Number.MAX_SAFE_INTEGER, limits.maxBytes * 16);
  let capturedUnits = 0;
  const data = decodeStrictJson(text, limits, (path, token) => {
    if (token === String(Number(token))) return;
    capturedUnits += path.length + token.length;
    if (capturedUnits > maxUnits)
      throw new ContractFault("BudgetExceeded", path, "Wire number source budget exceeded");
    tokens.set(path, token);
  });
  return { data, numberSource: path => tokens.get(path) };
}
