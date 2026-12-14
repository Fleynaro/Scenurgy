import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { MechanismControl } from "@scenurgy/asset-sdk/mechanisms";

export const interactionPageSize = 8;
export const interactionInlineStops = 6;

/** A search result retains the original declaration, never a display-name address.
 * Distinguish sibling controls within the same occurrence without renaming existing
 * single-control labels. Index once; no matching or sorting on animation ticks. */
export function indexInteractionList(controls: readonly MechanismControl[]) {
  const counts = new Map<string, number>();
  const paths = controls.map((control) => {
    const path = (control.path ?? []).join(" / ") || control.id;
    counts.set(path, (counts.get(path) ?? 0) + 1);
    return path;
  });
  const rows = controls.map((control, index) => {
    const path = paths[index] ?? control.id;
    const label = counts.get(path) === 1 ? path : `${path} · ${control.id}`;
    return {
      control,
      key: mechanismAddressKey(control),
      label,
      terms: `${path} ${control.id} ${control.label}`.toLowerCase(),
    };
  });
  return (query: string) => {
    const tokens = query.trim().toLowerCase().split(/\s+/u).filter(Boolean);
    return tokens.length
      ? rows.filter(({ terms }) => tokens.every((token) => terms.includes(token)))
      : rows;
  };
}

/** The cap applies to the mounted rows, independent of manifest size. */
export function interactionPage<Row>(matching: readonly Row[], page: number) {
  const start = page * interactionPageSize;
  return { start, rows: matching.slice(start, start + interactionPageSize) };
}

/** Refresh the mounted page once at a journal/permission change. In between,
 * only visit visible moving controls, including the last settled sample. */
export function visibleInteractionUpdates<Row extends object>(sample: (row: Row) => boolean) {
  let visible: readonly Row[] = [];
  const moving = new Set<Row>();
  function update(row: Row) {
    if (sample(row)) moving.add(row);
    else moving.delete(row);
  }
  return {
    replace(rows: readonly Row[]) {
      visible = rows;
      moving.clear();
      for (const row of visible) update(row);
    },
    refreshAll() {
      for (const row of visible) update(row);
    },
    animate() {
      for (const row of moving) update(row);
    },
  };
}
