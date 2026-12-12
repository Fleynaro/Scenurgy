import type { Catalog, CatalogScope } from "@scenurgy/contracts";
import { ContractFault } from "@scenurgy/contracts";
import { readTranslationBody } from "./body";
import { fields, readWire } from "./proposal";
import type { IntentReview, TranslationTransport } from "./session";

/** One same-origin path with no caller-selectable provider, model or bearer. */
export const translationPath = "/api/director/translate";
export const timeoutHeader = "x-scenurgy-translation-timeout-ms";

/** @param raw - Optional decimal deadline in milliseconds from the operator or
 * the explicitly enabled same-origin relay. Reject malformed or excessive limits
 * before sending prompt bytes. An older host keeps its 15 second budget. */
export function translationTimeout(raw?: string | null): number {
  if (raw == null) return 15_000;
  if (!/^[1-9][0-9]{0,4}$/u.test(raw) || Number(raw) > 60_000)
    throw RangeError("Translation deadline must be 1 to 60000 milliseconds");
  return Number(raw);
}

/** @param signal - Editor lifetime, including the capability probe.
 * @param send - Host HTTP client, injectable for bounded response fault tests.
 * @returns A data-only transport if the host explicitly advertised one. Static builds and
 * disabled hosts allow ordinary forms without exposing prompt bytes to an unconfigured URL. */
export async function browserTranslationTransport(
  signal: AbortSignal,
  send: typeof fetch = fetch,
): Promise<(TranslationTransport & { readonly timeoutMs: number }) | undefined> {
  const options = {
    credentials: "omit",
    redirect: "error",
    cache: "no-store",
    mode: "same-origin",
  } as const;
  const enabled = await send(translationPath, { ...options, method: "HEAD", signal });
  if (enabled.status !== 204 || enabled.headers.get("x-scenurgy-translation") !== "1")
    return undefined;
  return {
    timeoutMs: translationTimeout(enabled.headers.get(timeoutHeader)),
    async translate(input, requestSignal) {
      const response = await send(translationPath, {
        ...options,
        method: "POST",
        signal: requestSignal,
        headers: { "content-type": "application/json" },
        body: input,
      });
      const media = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
      if (!response.ok || media !== "application/json") {
        void response.body?.cancel().catch(() => undefined);
        if (response.status === 413)
          throw new ContractFault("BudgetExceeded", "", "Translation exceeds host budget");
        throw new Error("Translator unavailable");
      }
      return readTranslationBody(response);
    },
  };
}

/** @param value - Admitted operand at its original index. @param path - Numeric token pointer.
 * @param encode - Lossless serializer. @returns A concise role/quantity or the exact expression
 * for other operands, so a complex condition is never simplified into a stronger claim. */
function operandTitle(
  value: unknown,
  path: string,
  encode: ReturnType<typeof readWire>["encode"],
): string {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const obj = fields(value, path);
    if (typeof obj.value === "number" && typeof obj.unit === "string")
      return encode(obj.value, path + "/value") + " " + obj.unit;
    if (typeof obj.ref === "string" && !obj.path) return obj.ref;
  }
  return encode(value, path);
}

/** @param row - Admitted context from the reply. @param path - Exact appended pointer.
 * @param wire - Re-admitted command, including original hard settings and decimal tokens.
 * @param catalog - Independent active metadata. @param scope - Admitted setting visibility.
 * @returns The context and any direct scalar hard settings on its declared members. These
 * are wire facts, not a claim that unmeasured geometry is feasible or defaults all apply. */
function contextDetails(
  row: Record<string, unknown>,
  path: string,
  wire: ReturnType<typeof readWire>,
  catalog: Catalog,
  scope: CatalogScope,
) {
  const { id, parent, roles, defaults } = row;
  if (typeof id !== "string" || !Array.isArray(roles) || !Array.isArray(defaults))
    throw Error("Expected an admitted context");
  const members = new Set<unknown>(roles);
  const operation = (name: unknown, at: string) => {
    if (typeof name !== "string") throw Error("Expected an admitted parameter");
    return catalog.resolve(name, "operation", scope, at).label;
  };
  const settings = defaults.map((entry: unknown, index) => {
    const at = path + "/defaults/" + String(index),
      { op, value } = fields(entry, at);
    return operation(op, at + "/op") + " = " + operandTitle(value, at + "/value", wire.encode);
  });
  const explicit: string[] = [];
  if (Array.isArray(wire.value.constraints))
    for (const [i, entry] of wire.value.constraints.entries()) {
      const at = "/constraints/" + String(i),
        { op, args, strength } = fields(entry, at);
      if (
        (strength !== undefined && strength !== "hard") ||
        !Array.isArray(args) ||
        args.length !== 2
      )
        continue;
      const [role, value] = args as readonly unknown[];
      if (
        typeof role !== "object" ||
        role === null ||
        !("ref" in role) ||
        ("path" in role && (!Array.isArray(role.path) || role.path.length !== 0)) ||
        typeof role.ref !== "string" ||
        !members.has(role.ref)
      )
        continue;
      if (typeof value === "object" && (value === null || !("value" in value))) continue;
      explicit.push(
        role.ref +
          ": " +
          operation(op, at + "/op") +
          " = " +
          operandTitle(value, at + "/args/1", wire.encode),
      );
    }
  return {
    title: [
      id,
      ...(typeof parent === "string" ? ["inherits " + parent] : []),
      members.size ? "roles: " + roles.join(", ") : "shared parent",
      ...settings,
    ].join(" · "),
    note:
      "Direct hard settings override defaults." +
      (explicit.length ? " Explicit: " + explicit.join("; ") + "." : ""),
  };
}

/** @param candidate - Session-admitted review. @param catalog - Its independently installed metadata.
 * @param scope - Same eligible setting as admission. @returns Human-readable terms and exact wire
 * values at each source pointer, including decimals that cannot round-trip through binary64.
 * @param usage - Optional trusted authoring notes, keyed by the exact resolved identity. */
export function reviewItems(
  candidate: IntentReview,
  catalog: Catalog,
  scope: CatalogScope,
  usage?: Readonly<Record<string, string>>,
) {
  const wire = readWire(candidate.command);
  return candidate.sources.map((source) => {
    const [, collection, key] = source.path.split("/");
    if (key === undefined || collection === undefined) throw Error("Invalid review pointer");
    const container = wire.value[collection];
    const value: unknown = Array.isArray(container)
      ? container[Number(key)]
      : fields(container, source.path)[key.replaceAll("~1", "/").replaceAll("~0", "~")];
    const record = fields(value, source.path);
    let label: string, title: string, scopeNote: string | undefined;
    if (
      collection === "constraints" &&
      typeof record.op === "string" &&
      Array.isArray(record.args)
    ) {
      label =
        record.strength === "soft"
          ? "Preference"
          : record.strength === "default"
            ? "Default requirement"
            : "Hard requirement";
      const args = record.args.map((arg: unknown, i) =>
        operandTitle(arg, source.path + "/args/" + String(i), wire.encode),
      );
      title =
        catalog.resolve(record.op, "operation", scope, source.path).label +
        " (" +
        args.join(", ") +
        ")";
    } else if (
      collection === "entities" &&
      typeof record.type === "string" &&
      typeof record.id === "string"
    ) {
      label = "Entity";
      title =
        catalog.resolve(record.type, "type", scope, source.path).label + " (" + record.id + ")";
    } else if (collection === "shapes" && typeof record.kind === "string") {
      label = "Shape";
      title = key + " (" + record.kind + ")";
    } else if (collection === "rules" && typeof record.id === "string") {
      const match = fields(record.match, source.path + "/match");
      const within = fields(match.within, source.path + "/match/within");
      if (
        typeof match.type !== "string" ||
        typeof match.via !== "string" ||
        typeof within.ref !== "string"
      )
        throw Error("Review pointer does not identify an admitted rule");
      const type = catalog.resolve(match.type, "type", scope, source.path + "/match/type").label;
      const relation = catalog.resolve(
        match.via,
        "operation",
        scope,
        source.path + "/match/via",
      ).label;
      label = "Local rule";
      title = record.id + " (" + type + " via " + relation + " from " + within.ref + ")";
    } else if (collection === "contexts") {
      label = "Scoped defaults";
      ({ title, note: scopeNote } = contextDetails(record, source.path, wire, catalog, scope));
    } else throw Error("Review pointer does not identify an admitted addition");
    const id =
      collection === "entities" && typeof record.type === "string"
        ? catalog.resolve(record.type, "type", scope, source.path).id
        : collection === "constraints" && typeof record.op === "string"
          ? catalog.resolve(record.op, "operation", scope, source.path).id
          : undefined;
    const note = scopeNote ?? (id && usage && Object.hasOwn(usage, id) ? usage[id] : undefined);
    return {
      ...source,
      label,
      title,
      value: wire.encode(value, source.path),
      ...(note && { note }),
    };
  });
}
