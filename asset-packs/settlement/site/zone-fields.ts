import { siteLayers } from "../semantics/site-stock";
import type { Cell, SiteLayer, SiteSample } from "./model";

/** Exact value where no finer requirement applies. A zone is the identity
 * of an existing mask, not a second independently rasterized geometry. */
export interface ZoneField {
  readonly zone: string;
  readonly layer: SiteLayer;
  readonly value: number;
}

interface Origin {
  readonly at: Cell;
  readonly layer: SiteLayer;
  /** All equally specific contributors, including incomparable scopes. */
  readonly zones: readonly string[];
}

/** No caller may commit a projection with missing or ambiguous coverage.
 * Direct samples remain separate: their authored source must survive edits. */
export type ZoneProjection =
  | { readonly kind: "Unsupported" }
  | { readonly kind: "BudgetExceeded" }
  | {
      readonly kind: "Resolved" | "Conflict";
      readonly inherited: readonly (Origin & SiteSample)[];
      readonly conflicts: readonly Origin[];
      readonly empty: readonly string[];
    };

// One unsigned word per station covers the complete manual region budget.
// Bound this before allocating from externally supplied counts. The bitset
// also avoids rebuilding candidate lists for every layer on a narrow client.
const masksPerField = 16;
const sampleBudget = 4096;
const inRange = (n: number, size: number) => Number.isInteger(n) && n >= 0 && n < size;

/** @param size - The admitted local survey width in cells.
 * @param fields - At most one declaration per zone and channel.
 * @param masks - Already projected, row-major centre membership. Continuous
 * area, polygon winding, bounding box and draw order are not precedence.
 * @param direct - Explicit field samples. A point wins only its own channel,
 * including explicit zero. Do NOT pass hard course coverage as point paint.
 * @returns Unshadowed inherited requirements, or separate conflict evidence.
 * This is a pure preview/projection step; no terrain feasibility is inferred. */
export function resolveZoneFields(
  size: number,
  fields: readonly ZoneField[],
  masks: ReadonlyMap<string, ReadonlySet<number>>,
  direct: readonly SiteSample[],
): ZoneProjection {
  const unsupported = { kind: "Unsupported" } as const;
  const exhausted = { kind: "BudgetExceeded" } as const;
  if (!Number.isInteger(size) || size < 5 || size > 48) return unsupported;
  if (fields.length > masksPerField * siteLayers.length || direct.length > sampleBudget)
    return exhausted;
  const names = [...new Set(fields.map((rule) => rule.zone))].sort();
  if (names.length > masksPerField) return exhausted;
  const total = size * size;
  const present = new Uint16Array(total);
  const zones: ReadonlySet<number>[] = [];
  const empty: string[] = [];
  for (const [i, name] of names.entries()) {
    const cells = masks.get(name);
    if (!name || name.length > 128 || !cells || cells.size > total) return unsupported;
    if (!cells.size) empty.push(name);
    zones.push(cells);
    for (const at of cells) {
      if (!inRange(at, total)) return unsupported;
      present[at] = (present[at] ?? 0) | (1 << i);
    }
  }
  const perLayer = new Map<SiteLayer, Map<number, number>>();
  for (const { zone, layer, value } of fields) {
    if (
      !siteLayers.includes(layer) ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1 ||
      (["water", "road", "exclude", "clear"].includes(layer) && !Number.isInteger(value))
    )
      return unsupported;
    const declarations = perLayer.get(layer) ?? new Map<number, number>();
    const i = names.indexOf(zone);
    if (declarations.has(i)) return unsupported;
    declarations.set(i, value);
    perLayer.set(layer, declarations);
  }
  const points = new Map<number, number>();
  // Multiple independently authored fields can map onto the same station.
  // Preserve equal evidence; reject contradictions instead of last-write wins.
  const disputed = new Set<number>();
  for (const {
    at: [x, z],
    layer,
    value,
  } of direct) {
    const channel = siteLayers.indexOf(layer);
    if (
      !inRange(x, size) ||
      !inRange(z, size) ||
      channel < 0 ||
      !Number.isFinite(value) ||
      value < 0 ||
      value > 1
    )
      return unsupported;
    const key = channel * total + z * size + x;
    if (points.has(key) && points.get(key) !== value) disputed.add(key);
    points.set(key, value);
  }
  // Intersect all memberships of the candidate. Each remaining *larger*
  // mask is its strict sampled superset. Equal sets never break ties.
  const parents = zones.map((cells) => {
    let bits = 0xffff;
    for (const at of cells) bits &= present[at] ?? 0;
    for (const [i, other] of zones.entries())
      if (!cells.size || cells.size >= other.size) bits &= ~(1 << i);
    return bits;
  });
  const inherited: (Origin & SiteSample)[] = [];
  const conflicts: Origin[] = [];
  let touched = points.size;
  for (const [channel, layer] of siteLayers.entries()) {
    const rules = perLayer.get(layer);
    if (!rules && !disputed.size) continue;
    let enabled = 0;
    for (const index of rules?.keys() ?? []) enabled |= 1 << index;
    // All stations with the same undominated set carry the same explanation.
    // Only distinct combinations allocate a stable sorted name list.
    const decisions = new Map<number, { zones: readonly string[]; value: number | undefined }>();
    for (const [i, mask] of present.entries()) {
      const key = channel * total + i;
      if (points.has(key)) {
        if (disputed.has(key))
          conflicts.push({ at: [i % size, Math.floor(i / size)], layer, zones: [] });
        continue;
      }
      const active = enabled & mask;
      if (!active || !rules) continue;
      if (++touched > sampleBudget) return exhausted;
      let visible = active;
      // Remove a parent only where a strict child declares THIS channel.
      // A third scope can resolve the whole overlap of two incomparable
      // shoulders. Never reject a pair before comparing that third scope.
      for (let bits = active; bits; bits &= bits - 1)
        visible &= ~(parents[31 - Math.clz32(bits & -bits)] ?? 0);
      let decision = decisions.get(visible);
      if (!decision) {
        const sources: string[] = [];
        let value: number | undefined,
          clash = false;
        for (const [index, name] of names.entries())
          if (visible & (1 << index)) {
            const sample = rules.get(index);
            if (sample === undefined) return unsupported;
            if (value !== undefined && sample !== value) clash = true;
            value = sample;
            sources.push(name);
          }
        decision = { zones: Object.freeze(sources), value: clash ? undefined : value };
        decisions.set(visible, decision);
      }
      const origin: Origin = { at: [i % size, Math.floor(i / size)], layer, zones: decision.zones };
      if (decision.value === undefined) conflicts.push(origin);
      else inherited.push({ ...origin, value: decision.value });
    }
  }
  return {
    kind: empty.length || conflicts.length ? "Conflict" : "Resolved",
    inherited,
    conflicts,
    empty,
  };
}
