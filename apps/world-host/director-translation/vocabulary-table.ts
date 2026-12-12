import { fields } from "../request-editor/wire";

/** The first two columns (ID, optional label) are never abbreviated. */
type Row = readonly unknown[];
/** A detached projection of already-authorized terms. No mutation of discovery,
 * decoder metadata or the underlying catalog is allowed here. */
interface Table {
  /** Rows grouped by declaration kind, in discovery order. */
  readonly rows: Readonly<Record<string, readonly Row[]>>;
  /** The full usage strings. Ordinals in each row must remain stable. */
  readonly notes: readonly string[];
}

const bytes = (text: string) => new TextEncoder().encode(text).length;
// Never infer a code from an initial: graph and geometry both start with G.
// Rich or unfamiliar domains keep the whole array, including every bound.
const codes = new Map([
  ["entity", "E"],
  ["number", "N"],
  ["text", "T"],
  ["geometry", "G"],
  ["graph", "R"],
  ["field", "F"],
]);

/** @param row - Existing [id,label?,details?] tuple.
 * @returns Only the structured details. Omitted and empty arguments differ. */
function details(row: Row) {
  const last = row.at(-1);
  return last && typeof last === "object" && !Array.isArray(last)
    ? fields(last, "/details")
    : undefined;
}

/** @param source - Scoped terms, with repeated notes already interned.
 * @returns A self-describing presentation. Keep small catalogs unchanged:
 * beyond 17 KiB the grammar, draft and representative descriptions compete
 * with the vocabulary for the 21k joined-content regression budget. This
 * threshold selects notation only; it never authorizes clipping any input. */
export function presentTable(source: Table) {
  const original = { table: source, guide: "" };
  const before = bytes(JSON.stringify(source));
  if (before <= 17 * 1024) return original;
  const rows = { ...source.rows };
  const common: Record<string, Record<string, unknown>> = {};
  for (const [kind, key] of [
    ["rule", "e"],
    ["fieldChannel", "f"],
  ] as const) {
    const group = rows[kind];
    if (!group || group.length < 2) continue;
    const value = details(group[0] ?? [])?.[key];
    if (value === undefined) continue;
    const token = JSON.stringify(value);
    // No majority or default inference: even one absent or different effect
    // prevents factoring. Field dimensions and min/max follow the same rule.
    if (!group.every((row) => JSON.stringify(details(row)?.[key]) === token)) continue;
    common[kind] = { [key]: value };
    rows[kind] = group.map((row) => {
      const rest = Object.fromEntries(
        Object.entries(details(row) ?? {}).filter(([name]) => name !== key),
      );
      return [...row.slice(0, -1), ...(Object.keys(rest).length ? [rest] : [])];
    });
  }

  const domains = new Map<string, string>();
  if (rows.operation)
    rows.operation = rows.operation.map((row) => {
      const data = details(row);
      const args = data?.a;
      if (!Array.isArray(args) || !args.length) return row;
      const keys: string[] = [];
      for (const arg of args) {
        const key = typeof arg === "string" ? codes.get(arg) : undefined;
        if (!key) return row;
        keys.push(key);
      }
      for (const [type, key] of codes) if (keys.includes(key)) domains.set(key, type);
      return [...row.slice(0, -1), { ...data, a: keys.join("") }];
    });
  const shared = Object.keys(common).length > 0;
  const table = {
    rows,
    notes: source.notes,
    ...(shared && { common }),
    ...(domains.size && { domains: Object.fromEntries(domains) }),
  };
  const guide = [
    ...(shared ? ["common[kind] applies to EVERY row of that kind."] : []),
    ...(domains.size ? ["If a is a string, read its letters left to right using domains."] : []),
  ].join(" ");
  return bytes(JSON.stringify(table)) + bytes(guide) + 1 < before ? { table, guide } : original;
}
