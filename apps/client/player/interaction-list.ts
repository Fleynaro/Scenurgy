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

/** The owner may label landmarks on a continuous control in physical units.
 * These shortcuts do not add detents, grant actions or alter persisted poses. */
export interface InteractionScale {
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly unit: string;
  readonly targets: readonly { readonly target: number; readonly label: string }[];
}
export type InteractionPresentation = (control: MechanismControl) => InteractionScale | undefined;

/** @param control - Installed occurrence. Published detents are authoritative.
 * @param show - Optional trusted physical units for this family.
 * @returns A presentation-only conversion. Input remains a normalized target
 * on the wire, including when the closed position is in the middle. */
export function interactionDial(control: MechanismControl, show?: InteractionPresentation) {
  const scale = control.stops ? undefined : show?.(control);
  const { min = 0, max = 1, step = 0.01 } = scale ?? {};
  const width = max - min;
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isFinite(step) ||
    step <= 0 ||
    (scale &&
      (!scale.targets.length ||
        scale.targets.some(
          ({ target, label }) =>
            !Number.isFinite(target) || target < 0 || target > 1 || !label.trim(),
        )))
  )
    throw Error("Invalid display scale");
  const position = (fraction: number) =>
    scale
      ? String(Number((min + Math.round((width * fraction) / step) * step).toPrecision(12)))
      : String(fraction);
  return {
    min: String(min),
    max: String(max),
    step: String(step),
    shortcuts: control.stops ??
      scale?.targets.map(({ target, label }) => ({ value: target, label })) ?? [
        { label: "Open", value: 1 },
        { label: "Close", value: 0 },
      ],
    fraction: (value: number) => (value - min) / width,
    position,
    reading: (fraction: number) =>
      scale ? position(fraction) + scale.unit : String(Math.round(fraction * 100)) + "%",
  };
}
