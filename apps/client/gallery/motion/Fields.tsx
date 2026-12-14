import { useState } from "react";

/** @param key - Provider wire key. @returns A readable label, preserving case within IDs. */
function title(key: string) {
  return key.replace(/([a-z])([A-Z])/gu, "$1 $2").replace(/^./u, (c) => c.toUpperCase());
}

/** @param props - A decoded node and immutable replacement. Arrays, channel maps and
 * curve knots use the same tree. Page large sequences such as speech cues to keep
 * the live DOM proportional to the visible portion of the score.
 * @returns One input per scalar or a bounded set of nested editors. */
export function Fields({
  value,
  update,
  name = "",
}: {
  readonly value: unknown;
  readonly update: (next: unknown) => void;
  readonly name?: string;
}) {
  const [offset, page] = useState(0);
  const [open, expand] = useState(!name);
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    const values = Array.isArray(value) ? (value as readonly unknown[]) : null;
    const start = Math.min(offset, Math.max(0, Math.floor((entries.length - 1) / 16) * 16));
    const children = (
      <div className="motion-fields">
        {entries.slice(start, start + 16).map(([key, child]) => {
          const label = values ? String(Number(key) + 1) : title(key);
          return (
            <Fields
              key={key}
              name={label}
              value={child}
              update={(v) => {
                update(
                  values
                    ? values.map((old, i) => (i === Number(key) ? v : old))
                    : { ...value, [key]: v },
                );
              }}
            />
          );
        })}
        {entries.length > 16 && (
          <div className="pose-actions">
            <button
              disabled={!start}
              onClick={() => {
                page(start - 16);
              }}
            >
              ‹ Previous
            </button>
            <button
              disabled={start + 16 >= entries.length}
              onClick={() => {
                page(start + 16);
              }}
            >
              Next ›
            </button>
          </div>
        )}
      </div>
    );
    if (!name) return children;
    return (
      <details
        className="motion-group"
        onToggle={(e) => {
          expand(e.currentTarget.open);
        }}
      >
        <summary>
          {name} <small>{entries.length}</small>
        </summary>
        {open && children}
      </details>
    );
  }
  if (typeof value === "boolean")
    return (
      <label className="motion-value">
        {name}
        <input
          type="checkbox"
          checked={value}
          onChange={(e) => {
            update(e.target.checked);
          }}
        />
      </label>
    );
  const numeric = typeof value === "number";
  const initial = String(value);
  return (
    <label className="motion-value">
      {name}
      <input
        type={numeric ? "number" : "text"}
        step={numeric ? "any" : undefined}
        key={initial}
        defaultValue={initial}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.value = initial;
          if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
        }}
        onBlur={(e) => {
          const raw = e.currentTarget.value;
          if (initial === raw) return;
          const next = numeric ? e.currentTarget.valueAsNumber : raw;
          // Rejects are surfaced by the editor. Retain the previously admitted value.
          e.currentTarget.value = initial;
          update(next);
        }}
      />
    </label>
  );
}
