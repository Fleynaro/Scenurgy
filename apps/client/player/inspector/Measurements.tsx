import { useState } from "react";
import { human } from "./trace";

/** @param value - A detached host value. @returns An exact, readable scalar or
 * short vector. Large tables and machine identifiers stay in the raw disclosure. */
function scalar(value: unknown): string | undefined {
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (typeof value === "string" && value.length <= 80) return value;
  if (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= 6 &&
    value.every((v: unknown) => typeof v === "number" || typeof v === "string")
  )
    return value.join(", ");
  return undefined;
}

/** @param data - Diagnostics generated from the confirmed readback, never arbitrary
 * worker payloads. @param label - A nested record heading. @param depth - Remaining
 * levels. @returns Bounded readable measurements for hosts with different units. */
function fields(data: unknown, label: string, depth: number): [string, string][] {
  if (!depth || typeof data !== "object" || data === null) return [];
  const rows: [string, string][] = [];
  for (const [key, value] of Object.entries(data)) {
    if (/digest|hash|catalog|witness|provenance/iu.test(key)) continue;
    const name = label + human(key);
    const text = scalar(value);
    if (text !== undefined) rows.push([name, text]);
    else if (!Array.isArray(value)) rows.push(...fields(value, name + " · ", depth - 1));
  }
  return rows;
}

/** @param props - Optional data-only host record. @returns A compact account of
 * measured values, parameters, group members and named features. A nested list
 * is summarized one record per line, without assuming an asset-specific shape. */
export function Measurements({
  data,
  title = "Placement & properties",
}: {
  readonly data: unknown;
  readonly title?: string;
}) {
  const [expanded, toggle] = useState(false);
  if (!data || typeof data !== "object") return null;
  const rows = fields(data, "", 3);
  for (const [key, values] of Object.entries(data)) {
    if (!Array.isArray(values) || !values.length || scalar(values) !== undefined) continue;
    for (const entry of values.slice(0, 128)) {
      const parts = fields(entry, "", 1);
      if (parts.length)
        rows.push([human(key), parts.map(([name, text]) => name + " " + text).join(" · ")]);
    }
  }
  if (!rows.length) return null;
  return (
    <>
      <h4>{title}</h4>
      <dl className="gx-fields">
        {rows.slice(0, expanded ? rows.length : 8).map(([name, value], i) => (
          <div key={i}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {rows.length > 8 && (
        <button
          type="button"
          className="gx-more"
          aria-expanded={expanded}
          onClick={() => {
            toggle(!expanded);
          }}
        >
          {expanded ? "Show less" : "Show all properties"}
        </button>
      )}
    </>
  );
}
