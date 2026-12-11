import { ContractFault, decodeStrictJson } from "@scenurgy/contracts";
import type { InputLimits } from "@scenurgy/contracts";

/** Whole-document bounds apply before parsing, including to numeric sources and duplicate keys. */
export const wireLimits: InputLimits = Object.freeze({
  maxBytes: 65_536,
  maxDepth: 32,
  maxNodes: 6_144,
  maxArrayItems: 256,
  maxObjectFields: 256,
});

type Fields = Record<string, unknown>;
/** @param why - Fixed public diagnostic. @param path - Source JSON Pointer. */
export function reject(why: string, path = ""): never {
  throw new ContractFault("InvalidRequirement", path, why);
}
/** @param value - Already strictly decoded JSON. @param path - Source pointer.
 * @param keys - When specified, independent exact key set. @returns Checked data object. */
export function fields(value: unknown, path: string, keys?: readonly string[]): Fields {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return reject("Expected an object", path);
  const obj = value as Fields;
  if (
    keys &&
    (Object.keys(obj).length !== keys.length || keys.some((key) => !Object.hasOwn(obj, key)))
  )
    return reject("Unexpected or missing member", path);
  return obj;
}
/** @param text - Untrusted UTF-8 JSON. @returns Data plus a serializer of its original numeric tokens.
 * Never round a retained decimal or revision assertion through binary64 when appending edits. */
export function readWire(text: string) {
  const numbers = new Map<string, string>();
  let sourceUnits = 0;
  const value = fields(
    decodeStrictJson(text, wireLimits, (path, token) => {
      // One long object name can prefix many small samples. The wire budget counts the name
      // only once; the retained lexical index would count it once per numeric leaf.
      sourceUnits += path.length + token.length;
      if (sourceUnits > wireLimits.maxBytes * 2)
        throw new ContractFault("BudgetExceeded", "", "Numeric source index exceeds editor budget");
      numbers.set(path, token);
    }),
    "",
  );
  /** @param node - An unmodified subtree from the strictly decoded value. @param path -
   * Original JSON pointer, including all array indices. @returns A detached JSON fragment
   * whose numeric leaves have exactly the spelling seen by the semantic gateway. */
  function encode(node: unknown, path: string): string {
    if (typeof node === "number")
      return numbers.get(path) ?? reject("Missing numeric source", path);
    if (Array.isArray(node))
      return (
        "[" + node.map((entry: unknown, i) => encode(entry, path + "/" + String(i))).join(",") + "]"
      );
    if (node !== null && typeof node === "object")
      return (
        "{" +
        Object.entries(fields(node, path))
          .map(
            ([key, entry]) =>
              JSON.stringify(key) +
              ":" +
              encode(entry, path + "/" + key.replaceAll("~", "~0").replaceAll("/", "~1")),
          )
          .join(",") +
        "}"
      );
    return JSON.stringify(node);
  }
  return { value, encode };
}

/** @param draft - Original checked wire data. @returns Detached portable intent for review or file export.
 * World, timeline, command identity, seed, continuity, revision and writer grants never leave the host here. */
export function editableMembers(draft: ReturnType<typeof readWire>): (readonly [string, string])[] {
  const pick = ["entities", "constraints", "shapes", "rules", "contexts", "overrides", "commit"];
  const selected = Object.entries(draft.value).filter(([key]) => pick.includes(key));
  const bounds = fields(draft.value.scope, "/scope");
  const extent = ["min", "max", "unit"].map(
    (key) => JSON.stringify(key) + ":" + draft.encode(bounds[key], "/scope/" + key),
  );
  return [
    ...selected.map(([key, item]): [string, string] => [key, draft.encode(item, "/" + key)]),
    ["extent", "{" + extent.join(",") + "}"] as const,
  ];
}

/** @param members - Unique trusted keys and already-encoded JSON values, never unquoted
 * model text. @returns A lossless shallow envelope for a strictly read or freshly authored draft. */
export function writeMembers(members: readonly (readonly [string, string])[]): string {
  return "{" + members.map(([key, encoded]) => JSON.stringify(key) + ":" + encoded).join(",") + "}";
}
