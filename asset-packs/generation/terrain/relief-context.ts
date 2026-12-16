import type { Area, Bounds, VectorMap } from "../contracts";
import { boundsOf } from "../core/geometry";
import { areaSize, encloses, polygonsOverlap } from "../core/prepare";
import { compareId, spatialIndex } from "../core/spatial";

/** Inward blend in absolute metres. A mask never spills outside its source;
 * a narrow site deliberately cannot reach full strength. */
export const reliefBorder = 88;

interface Scope {
  readonly area: Area;
  readonly bounds: Bounds;
  readonly size: number;
  readonly priority: number;
}

interface Draft extends Scope {
  readonly amount: number;
  readonly density: number | undefined;
  readonly host: Scope;
}

/** A prepared, mechanically admissible context value. Bounds let a sample
 * miss most zones without walking their polygon or allocating a context. */
export interface ReliefPatch extends Scope {
  readonly strength: number;
}

const scope = (area: Area): Scope => ({
  area,
  bounds: boundsOf(area.points),
  size: areaSize(area),
  priority: area.priority ?? 0,
});

/** @param inner - Candidate contained scope. @param outer - Proposed enclosing scope.
 * @returns Full containment, with box rejection before inspecting polygon edges. */
function inside(inner: Scope, outer: Scope) {
  const a = inner.bounds, b = outer.bounds;
  return a.min.x >= b.min.x && a.max.x <= b.max.x &&
    a.min.z >= b.min.z && a.max.z <= b.max.z && encloses(inner.area, outer.area);
}

/** @param map - Signed feature window. Inferred towns cannot grant elevation.
 * @param admitted - The same low-density multiplier used for city relief.
 * @returns Optional sorted physical masks. No opted-in context, no host query
 * or per-sample allocations on a legacy plan. All masks must fit a complete
 * authored modern city/settlement, not just touch its edge.
 *
 * Priority applies after geometry; a narrower nested equal-priority mask
 * comes last and can explicitly replace its parent's density or lift with 0.
 * Unrelated equal-rank overlaps with different requests are withheld rather
 * than choosing a terrain winner for conflicting source authoring. */
export function reliefPatches(
  map: VectorMap,
  admitted: (density: number) => number,
): readonly ReliefPatch[] | undefined {
  const pending = map.features.flatMap((area) =>
    area.kind === "area" && area.role === "context" &&
    area.context?.urbanRelief !== undefined ? [scope(area)] : [],
  );
  if (!pending.length) return;
  const hosts = map.features.flatMap((area) => {
    const era = area.context?.era ?? map.context?.era ?? "modern";
    return area.kind === "area" && (area.role === "city" || area.role === "settlement") &&
      era === "modern" && !area.id.startsWith("~auto:") ? [scope(area)] : [];
  });
  const nearestHosts = spatialIndex(hosts.map((value) => ({ bounds: value.bounds, value })));
  const hostOrder = (a: Scope, b: Scope) =>
    b.priority - a.priority || a.size - b.size || compareId(a.area, b.area);
  const drafts = pending.flatMap<Draft>((mask) => {
    const request = mask.area.context;
    if (request?.urbanRelief === undefined || (request.era && request.era !== "modern")) return [];
    const host = nearestHosts(mask.bounds).sort(hostOrder).find((candidate) => inside(mask, candidate));
    return host ? [{ ...mask, amount: request.urbanRelief, density: request.density, host }] : [];
  }).sort((a, b) => a.priority - b.priority || b.size - a.size || compareId(a.area, b.area));

  const probe = spatialIndex(drafts.map((value, order) => ({ bounds: value.bounds, value: { value, order } })));
  const withheld = new Set<string>();
  for (const [i, a] of drafts.entries()) {
    for (const { value: b, order } of probe(a.bounds)) {
      if (order <= i || a.priority !== b.priority ||
          (a.amount === b.amount && a.density === b.density) ||
          (b.size < a.size && inside(b, a)) || !polygonsOverlap(a.area, b.area)) continue;
      withheld.add(a.area.id);
      withheld.add(b.area.id);
    }
  }
  const built = new Map<string, ReliefPatch & { density: number }>();
  for (const a of drafts) {
    if (withheld.has(a.area.id)) continue;
    let density = a.density;
    if (density === undefined) {
      const parents = probe(a.bounds).sort((a, b) => b.order - a.order);
      for (const { value } of parents) {
        const outer = built.get(value.area.id);
        if (outer && outer.size > a.size && inside(a, outer)) {
          density = outer.density;
          break;
        }
      }
    }
    density ??= a.host.area.context?.density ?? map.context?.density ?? 0.5;
    built.set(a.area.id, { ...a, density, strength: a.amount * admitted(density) });
  }
  return built.size ? [...built.values()] : undefined;
}
