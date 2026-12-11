import type { RuleGuide } from "@scenurgy/generation/planning";
import {
  ContractFault,
  GenerationGateway,
  canonicalJson,
  decodeStrictJson,
} from "@scenurgy/contracts";
import type { Catalog, GenerationAuthority } from "@scenurgy/contracts";
import { fields, readWire, reject, writeMembers } from "../request-editor/wire";
import { boundedPayload, editableIntent } from "./proposal";
import { discoverTerms } from "./discovery";

function checkText(prompt: string) {
  if (new TextEncoder().encode(prompt).length > 4096)
    throw new ContractFault("BudgetExceeded", "/prompt", "Prompt exceeds UTF-8 budget");
  if (!prompt.trim()) reject("Empty prompt", "/prompt");
}

/** @param command - Host-created request. @param expandedForm - Only for an admitted
 * canonical form. A compact local paint stroke may expand beyond the model wire budget.
 * @returns Editable display data without identity or seed. Advanced input retains exact tokens. */
export function readableIntent(command: string, expandedForm = false) {
  return editableIntent(
    expandedForm
      ? { value: fields(decodeStrictJson(command), ""), encode: (value) => canonicalJson(value) }
      : readWire(command),
  );
}

/** @param prompt - User text. @param forms - Installed public form descriptions only.
 * @returns Compact first request. A simple prompt needs no raw catalog or example scenario. */
export function formRequest(prompt: string, forms: Readonly<Record<string, unknown>>) {
  checkText(prompt);
  return boundedPayload({ kind: "world", prompt, forms });
}

/** @param prompt - User text. @param command - Locally authored example on a fresh grant.
 * @param grant - Independent installation. @param signal - Same lifetime as the form request.
 * @returns A read-only view of one catalog and its example. */
export async function directorRequest(
  prompt: string,
  command: string,
  grant: {
    metadata: Catalog;
    authority: GenerationAuthority;
    usage?: Readonly<Record<string, string>>;
    ruleGuide?: RuleGuide;
    selection?: { stock: Catalog; packs: readonly string[] };
  },
  signal: AbortSignal,
) {
  checkText(prompt);
  const { metadata, authority, usage } = grant;
  const gateway = new GenerationGateway(metadata, authority);
  if ((await gateway.admit(command)).kind !== "Admitted") reject("Invalid example");
  const setting = authority.context.setting;
  const symbols = await discoverTerms(
    gateway,
    metadata,
    { catalog: authority.catalogId, setting },
    signal,
    usage,
    grant.ruleGuide,
    grant.selection,
  );
  return boundedPayload({
    kind: "director",
    prompt,
    setting,
    lock: metadata.lock,
    symbols,
    draft: readableIntent(command),
  });
}

/** @param wire - Strictly parsed model text.
 * @param example - Fresh, locally issued sample. No active user draft can be supplied here.
 * @returns A new candidate to be admitted by the selected capability before any use.
 * The only new members come from the editable grammar. No remote address, grant or partial flag. */
function compose(wire: ReturnType<typeof readWire>, example: string) {
  const intent = fields(wire.value.intent, "/intent");
  const members = ["entities", "constraints", "rules", "contexts", "overrides", "shapes"];
  if (
    Object.keys(intent).some((key) => ![...members, "extent", "groups"].includes(key)) ||
    !Array.isArray(intent.entities) ||
    !Array.isArray(intent.constraints)
  )
    return reject("Expected complete editable requirements", "/intent");
  for (const role of intent.entities)
    if (Object.hasOwn(fields(role, "/intent/entities"), "worldRef"))
      reject("Cannot name a live role", "/intent/entities");
  const base = readWire(example);
  const output = new Map(
    Object.entries(base.value)
      .filter(([key]) => !members.includes(key))
      .map(([key, value]) => [key, base.encode(value, "/" + key)]),
  );
  for (const key of members)
    if (Object.hasOwn(intent, key)) output.set(key, wire.encode(intent[key], "/intent/" + key));
  if (Object.hasOwn(intent, "extent")) {
    const extent = fields(intent.extent, "/intent/extent", ["min", "max", "unit"]);
    output.set(
      "scope",
      writeMembers([
        ["frame", JSON.stringify(fields(base.value.scope, "/scope").frame)],
        ...Object.entries(extent).map(([key, value]): [string, string] => [
          key,
          wire.encode(value, "/intent/extent/" + key),
        ]),
      ]),
    );
  }
  if (Object.hasOwn(intent, "groups")) {
    const commit = fields(base.value.commit, "/commit");
    output.set(
      "commit",
      writeMembers([
        ...Object.entries(commit)
          .filter(([key]) => key !== "groups")
          .map(([key, v]): [string, string] => [key, base.encode(v, "/commit/" + key)]),
        ["groups", wire.encode(intent.groups, "/intent/groups")],
      ]),
    );
  }
  const command = writeMembers([...output]);
  readWire(command);
  return command;
}

/** @param text - Untrusted assistant JSON. @param example - Present only for an explicitly
 * selected full Director request. @returns One detached result. A follow-up cannot ask for another
 * discovery round or switch to another installation. */
export function parseWorldAnswer(text: string, example?: string) {
  const wire = readWire(text),
    root = wire.value;
  const kind = root.kind;
  if (kind === "clarification" || kind === "unsupported" || kind === "contradiction") {
    fields(root, "", ["kind", "message"]);
    if (typeof root.message !== "string" || !root.message.trim() || root.message.length > 512)
      return reject("Missing diagnosis", "/message");
    return { kind: "diagnosis", reason: kind, message: root.message } as const;
  }
  if (example === undefined && kind === "catalog" && typeof root.type === "string") {
    fields(root, "", ["kind", "type", ...(Object.hasOwn(root, "packs") ? ["packs"] : [])]);
    const requested = root.packs;
    if (requested === undefined) return { kind, type: root.type, packs: undefined } as const;
    if (
      !Array.isArray(requested) ||
      !requested.length ||
      !requested.every((id: unknown): id is string => typeof id === "string" && !!id) ||
      new Set(requested).size !== requested.length
    )
      return reject("Invalid extension selection", "/packs");
    return { kind, type: root.type, packs: requested } as const;
  }
  if (!Array.isArray(root.assumptions) || root.assumptions.length > 8)
    return reject("Invalid assumptions", "/assumptions");
  const assumptions = root.assumptions.map((a: unknown) => {
    if (typeof a !== "string" || !a.trim() || a.length > 512)
      return reject("Invalid assumption", "/assumptions");
    return a;
  });
  if (example !== undefined && kind === "intent") {
    fields(root, "", ["kind", "intent", "assumptions"]);
    return { kind, command: compose(wire, example), assumptions } as const;
  }
  if (example === undefined && kind === "form" && typeof root.type === "string") {
    fields(root, "", ["kind", "type", "values", "assumptions"]);
    const values = fields(root.values, "/values");
    if (!Object.keys(values).length) return reject("No values", "/values");
    return { kind, type: root.type, values, assumptions } as const;
  }
  return reject("Invalid response kind", "/kind");
}
