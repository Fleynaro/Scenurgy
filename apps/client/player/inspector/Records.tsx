import { useState } from "react";
import { Icon } from "../../ui/Icon";
import type { Item, InspectionIndex } from "./indexes";
export interface Navigation {
  readonly model: InspectionIndex;
  readonly visit: (item: Item) => void;
}

/** @param props - A possibly large record. @returns Raw data only while the
 * disclosure is open. The original Director string is preserved byte for byte. */
export function Raw({ label, data }: { readonly label: string; readonly data: unknown }) {
  const [shown, set] = useState(false);
  return (
    <details
      className="gx-raw"
      onToggle={(event) => {
        set(event.currentTarget.open);
      }}
    >
      <summary>{label}</summary>
      {shown && (
        <pre tabIndex={0}>{typeof data === "string" ? data : JSON.stringify(data, null, 2)}</pre>
      )}
    </details>
  );
}

/** @param props - Human labels and optional values from installed or verified data. */
export function Fields({
  values,
}: {
  readonly values: Readonly<Record<string, string | undefined>>;
}) {
  return (
    <dl className="gx-fields">
      {Object.entries(values).map(
        ([key, value]) =>
          value && (
            <div key={key}>
              <dt>{key}</dt>
              <dd>{value}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

/** @param props - Exact, namespaced references. @returns Linked records in this
 * snapshot, omitting missing targets instead of guessing another installation. */
export function Links({
  nav,
  title,
  keys,
}: {
  readonly nav: Navigation;
  readonly title: string;
  readonly keys: readonly string[];
}) {
  const rows = [...new Set(keys)].flatMap((k) => nav.model.index.get(k) ?? []);
  if (!rows.length) return null;
  return (
    <div className="gx-links">
      <h4>{title}</h4>
      {rows.map((row) => (
        <button
          key={row.key}
          type="button"
          onClick={() => {
            nav.visit(row);
          }}
          title={row.subtitle}
        >
          {row.kind === "symbol" ? row.symbol.id : row.title}
          <Icon name="diagonal" size={13} />
        </button>
      ))}
    </div>
  );
}
