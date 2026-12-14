import { canonicalJson, ContractFault, parseLocalId } from "@scenurgy/contracts";
import {
  editableMembers,
  fields,
  readWire,
  reject,
  wireLimits,
  writeMembers,
} from "../request-editor/wire";
export { fields, readWire, wireLimits } from "../request-editor/wire";

/** Half-open UTF-16 offsets into the exact input string, as used by a DOM text editor. */
export interface PromptSpan {
  readonly start: number;
  readonly end: number;
}
/** Each addition names the actual RFC 6901 path in the materialized World.Generate wire data. */
export interface SourceBinding extends PromptSpan {
  readonly path: string;
}
export interface ProposedDraft {
  readonly kind: "proposal";
  readonly command: string;
  readonly sources: readonly SourceBinding[];
  readonly assumptions: readonly string[];
}
/** A provider diagnosis for human review, not a proof that no feasible World exists. */
export interface Explanation {
  readonly kind: "clarification" | "unsupported" | "contradiction";
  readonly message: string;
  readonly source: PromptSpan;
}

/** @param value - Model-supplied offsets. @param prompt - Original unnormalized editor string.
 * @param path - Location of the provenance. @param raw - Lossless incoming numeric serializer.
 * @returns A nonempty, code-point-aligned source span. */
function span(
  value: unknown,
  prompt: string,
  path: string,
  raw: ReturnType<typeof readWire>["encode"],
): PromptSpan {
  const { start, end } = fields(value, path, ["start", "end"]);
  const split = (i: number): boolean =>
    i > 0 &&
    /[\uD800-\uDBFF]/u.test(prompt.charAt(i - 1)) &&
    /[\uDC00-\uDFFF]/u.test(prompt.charAt(i));
  if (
    typeof start !== "number" ||
    typeof end !== "number" ||
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    !/^(?:0|[1-9][0-9]*)$/u.test(raw(start, path + "/start")) ||
    !/^[1-9][0-9]*$/u.test(raw(end, path + "/end")) ||
    start < 0 ||
    end <= start ||
    end > prompt.length ||
    split(start) ||
    split(end) ||
    !prompt.slice(start, end).trim()
  )
    return reject("Invalid source span", path);
  return { start, end };
}

/** @param value - Proposed plain text never interpreted as markup. @param path - Source pointer. */
function note(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim() || value.length > 512)
    return reject("Invalid review text", path);
  return value;
}

/** @param draft - Strictly decoded host draft. @returns Only editable intent, without the
 * World, timeline, command identity, revision or seed. */
export function editableIntent(draft: ReturnType<typeof readWire>): string {
  return writeMembers(editableMembers(draft));
}

/** @param wire - Exact original draft owned by the caller. @param reply - Untrusted model JSON text.
 * @param prompt - Unchanged source for provenance. @returns An additive draft or an explicit explanation.
 * The gateway, not this patch grammar, remains the sole semantic validator. */
export function readProposal(
  wire: ReturnType<typeof readWire>,
  reply: string,
  prompt: string,
): ProposedDraft | Explanation {
  const model = readWire(reply),
    root = model.value,
    kind = root.kind;
  if (kind === "clarification" || kind === "unsupported" || kind === "contradiction") {
    fields(root, "", ["kind", "message", "source"]);
    return {
      kind,
      message: note(root.message, "/message"),
      source: span(root.source, prompt, "/source", model.encode),
    };
  }
  fields(root, "", ["kind", "edits", "assumptions"]);
  if (
    kind !== "proposal" ||
    !Array.isArray(root.edits) ||
    !root.edits.length ||
    root.edits.length > 32 ||
    !Array.isArray(root.assumptions) ||
    root.assumptions.length > 8
  )
    return reject("Invalid proposal envelope");
  const assumptions = root.assumptions.map((entry: unknown, i) =>
    note(entry, "/assumptions/" + String(i)),
  );
  // Keep existing wire terms verbatim with respect to decimal precision, ordering and presence.
  // There is no patch operation to delete or overwrite a hard rule, a seed or commitment group.
  const elements = (key: string): string[] => {
    const list = wire.value[key];
    if (!Array.isArray(list)) return reject("Expected draft array", "/" + key);
    return list.map((item: unknown, i) => wire.encode(item, "/" + key + "/" + String(i)));
  };
  const entities = elements("entities"),
    constraints = elements("constraints"),
    shapes = new Map<string, string>();
  for (const [key, value] of Object.entries(fields(wire.value.shapes ?? {}, "/shapes")))
    shapes.set(key, wire.encode(value, "/shapes/" + key));
  // Leave an omitted rules section omitted unless a fresh rule is added.
  // Existing rules remain ordered wire terms; only the gateway can admit the
  // merged IDs, local namespace, typed effects and current writer authority.
  let rules: string[] | undefined;
  // Scope records use the same append discipline. Only admission can resolve
  // the parent forest, exclusive role membership and exact scalar domains.
  let contexts: string[] | undefined;
  const sources: SourceBinding[] = [],
    covered = new Uint8Array(prompt.length);
  for (const [i, edit] of root.edits.entries()) {
    const path = "/edits/" + String(i),
      op = fields(edit, path),
      target = op.target;
    fields(
      op,
      path,
      target === "shapes" ? ["target", "name", "value", "source"] : ["target", "value", "source"],
    );
    const witness = span(op.source, prompt, path + "/source", model.encode),
      value = model.encode(op.value, path + "/value");
    let destination: string;
    if (target === "entities" || target === "constraints") {
      const list = target === "entities" ? entities : constraints;
      destination = "/" + target + "/" + String(list.length);
      list.push(value);
    } else if (target === "rules") {
      rules ??= Object.hasOwn(wire.value, "rules") ? elements("rules") : [];
      destination = "/rules/" + String(rules.length);
      rules.push(value);
    } else if (target === "contexts") {
      contexts ??= Object.hasOwn(wire.value, "contexts") ? elements("contexts") : [];
      destination = "/contexts/" + String(contexts.length);
      contexts.push(value);
    } else if (target === "shapes") {
      const name = parseLocalId(op.name, path + "/name");
      if (shapes.has(name)) return reject("Cannot replace a draft shape", path + "/name");
      destination = "/shapes/" + name;
      shapes.set(name, value);
    } else return reject("Remote edits cannot change this field", path + "/target");
    covered.fill(1, witness.start, witness.end);
    sources.push({ path: destination, ...witness });
  }
  // Reject obviously dropped clauses. Coverage is bookkeeping, not a claim that a model
  // interpreted language correctly: all resulting constraints still need a human review.
  for (let i = 0; i < prompt.length; i++)
    if (covered[i] === 0 && /\S/u.test(prompt.charAt(i)))
      return reject("Unaccounted prompt text", "/edits");
  const output = new Map(
    Object.entries(wire.value).map(([key, x]) => [key, wire.encode(x, "/" + key)]),
  );
  output.set("entities", "[" + entities.join(",") + "]");
  output.set("constraints", "[" + constraints.join(",") + "]");
  if (rules) output.set("rules", "[" + rules.join(",") + "]");
  if (contexts) output.set("contexts", "[" + contexts.join(",") + "]");
  if (shapes.size > 0 || Object.hasOwn(wire.value, "shapes"))
    output.set(
      "shapes",
      "{" + [...shapes].map(([key, json]) => JSON.stringify(key) + ":" + json).join(",") + "}",
    );
  const command =
    "{" + [...output].map(([key, json]) => JSON.stringify(key) + ":" + json).join(",") + "}";
  // The merge may exceed the single-draft cap even though the two inputs individually fit.
  if (
    command.length > wireLimits.maxBytes ||
    new TextEncoder().encode(command).length > wireLimits.maxBytes
  )
    throw new ContractFault("BudgetExceeded", "", "Merged draft exceeds the review limit");
  return { kind: "proposal", command, sources, assumptions };
}

/** @param value - Host-supplied serializable metadata. @returns Bounded JSON or a classified failure. */
export const boundedPayload = (value: unknown): string => canonicalJson(value, wireLimits);
