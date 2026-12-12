import {
  type SpatialBudget,
  cellCoverage,
  cellDistances,
  clearance,
  near,
} from "@scenurgy/spatial-solver";
import { protectContacts, contactAnchors, type PreparedExtents } from "./anchors";
import type {
  Cell,
  FeatureConstraint,
  SiteFeature,
  SitePlan,
  SiteRequest,
  SurveyFeature,
} from "./model";
import type { Paint, Terrain } from "./terrain";
import { requiresCover } from "./terrain";
import { address, cell, directions, itemKey, noise } from "./lattice";

type Link = FeatureConstraint & { readonly role: string };
type Coverage = ReadonlyMap<string, readonly number[]>;
const water = (f: SiteFeature) => f.kind === "river" || f.kind === "lake";

/** @param r - Stable feature order. @param land - Candidate or verified hydrography.
 * @returns Named channels and basins, without anonymous water, paint or local berths. */
function waterways(r: SiteRequest, land: Pick<SitePlan, "rivers" | "lakes">) {
  const result = new Map<string, readonly number[]>();
  let stream = 0,
    basin = 0;
  for (const f of r.features ?? []) {
    const cells =
      f.kind === "river"
        ? land.rivers[stream++]
        : f.kind === "lake"
          ? land.lakes[basin++]
          : undefined;
    if (cells)
      result.set(
        f.id,
        cells.map(([x, z]) => z * r.size + x),
      );
  }
  return result;
}

/** Bound one compact connected patch by hard paint and previously committed
 * provisional features. A sampled centre never supplies membership evidence.
 * @param r - Survey. @param f - Requested dry patch. @param paint - Trial-local hard fields.
 * @param land - Trial-local landscape. @param taken - Other named patches.
 * @param trial - Terrain trial index. @param seed - Independent trial. @param neighbours - Nearby prior features.
 * @param budget - Shared probes. @param extents - Prepared metric projections for pinned roles.
 * @returns Connected cells, or no sampled witness. */
function patch(
  r: SiteRequest,
  f: SurveyFeature,
  paint: Paint[],
  land: Terrain,
  taken: Uint8Array,
  seed: number,
  trial: number,
  neighbours: readonly { map: Uint16Array; distance: number }[],
  budget: SpatialBudget,
  extents?: PreparedExtents,
) {
  const n = r.size,
    count = n * n,
    open = f.kind === "clearing";
  const wanted = f.area ?? Math.max(4, Math.round(count * (open ? 0.075 : 0.115)));
  const valid = new Uint8Array(count);

  const pinned = new Set<number>();

  for (const item of r.items) {
    if (!item.pin) continue;
    const radius = (Math.min(item.width, item.depth) - 1) / 2;
    for (let z = -radius; z <= radius; z++)
      for (let x = -radius; x <= radius; x++)
        pinned.add(address(item.pin[0] + x, item.pin[1] + z, n));
  }
  protectContacts(r, trial, (i) => pinned.add(i), extents);
  const required = new Set<number>();
  if (open) protectContacts(r, trial, (i) => required.add(i), extents, f.id);
  const starts: number[] = [];
  const scope = f.allowedCells && new Set(f.allowedCells);
  budget.spend(count * (1 + neighbours.length));
  for (let i = 0; i < count; i++) {
    const p = paint[i],
      tile = land.tiles[i];
    if (!p || !tile || tile.water || taken[i] || (scope && !scope.has(i))) continue;
    if (
      open
        ? requiresCover(p)
        : pinned.has(i) ||
          p.clear === 1 ||
          p.road === 1 ||
          (f.kind === "forest" ? (p.forest ?? 1) : (p.rock ?? 1)) < 0.6
    )
      continue;
    valid[i] = 1;
    starts.push(i);
  }
  if (starts.length < wanted) return;
  // When a neighbour is requested, grow from a legal contact. Remaining cells
  // need not stay close. Final validation measures the two complete footprints.
  const rank = (i: number) =>
    noise(seed ^ i) +
    neighbours.reduce((sum, g) => sum + Math.max(0, (g.map[i] ?? n * 2) - g.distance), 0);
  const anchors = contactAnchors(r, f.id, trial, (i) => !!valid[i], budget);
  const candidates = anchors.length ? anchors : starts;
  candidates.sort((a, b) => rank(a) - rank(b));
  const explored = new Uint8Array(count);
  for (const start of candidates) {
    if (!valid[start] || explored[start]) continue;
    const [cx, cz] = cell(start, n);
    const queue = [start],
      cells: number[] = [];
    explored[start] = 1;
    const score = (i: number) =>
      ((i % n) - cx) ** 2 +
      (Math.floor(i / n) - cz) ** 2 +
      noise(seed ^ i) * wanted * 0.13 -
      (required.has(i) ? n * n * 2 : 0);
    while (queue.length && cells.length < wanted) {
      budget.spend(queue.length + 4);
      let best = 0;
      for (let j = 1; j < queue.length; j++)
        if (score(queue[j] ?? 0) < score(queue[best] ?? 0)) best = j;
      const i = queue.splice(best, 1)[0];
      if (i === undefined) break;
      cells.push(i);
      const [x, z] = cell(i, n);
      for (const [dx, dz] of directions) {
        const next = address(x + dx, z + dz, n);
        if (valid[next] && !explored[next]) {
          explored[next] = 1;
          queue.push(next);
        }
      }
    }
    if (cells.length < wanted) continue;
    for (const i of cells) {
      taken[i] = 1;
      const t = land.tiles[i],
        p = paint[i];
      if (!t || !p) return;
      p.water = 0;
      if (open) {
        p.clear = 1;
        t.vegetation = 0;
        t.rock = 0;
      } else if (f.kind === "forest") t.vegetation = p.forest ??= Math.max(0.8, t.vegetation);
      else t.rock = p.rock ??= Math.max(0.8, t.rock);
    }
    return cells;
  }
  return;
}

/** @param r - Authored features over natural hydrography and dry fields.
 * @param land - Mutable terrain for this attempt alone. @param input - Original hard paint.
 * @param trial - Variant ordinal. @param budget - Same quota as placement and roads.
 * @param extents - Prepared provider bounds shared with terrain generation.
 * @returns Trial-local reservations and a reusable predicate for oriented body cells. */
export function prepareFeatures(
  r: SiteRequest,
  land: Terrain,
  input: readonly Paint[],
  trial: number,
  budget: SpatialBudget,
  extents?: PreparedExtents,
  retained?: SitePlan["patches"],
) {
  const names = waterways(r, land),
    maps = new Map<string, Uint16Array>();
  const data = (name: string) => {
    const previous = maps.get(name);
    if (previous) return previous;
    const d = cellDistances({ width: r.size, height: r.size }, names.get(name) ?? [], budget);
    maps.set(name, d);
    return d;
  };
  const paint = input.map((p) => ({ ...p })),
    taken = new Uint8Array(paint.length);
  const patches: { id: string; cells: number[] }[] = [];
  const remaining = (r.features ?? []).filter((f) => !water(f));
  // A named patch in an occupied World is an observed connected coverage. Growing
  // it again could silently erase yesterday's forest when placing today's house.
  if (retained) {
    for (const f of remaining) {
      const prior = retained.find((p) => p.id === f.id);
      if (!prior) return;
      names.set(prior.id, prior.cells);
      patches.push({ id: prior.id, cells: [...prior.cells] });
    }
    remaining.length = 0;
  }
  while (remaining.length) {
    const index = remaining.findIndex((f) => !f.near || names.has(f.near.feature));
    const f = remaining.splice(Math.max(0, index), 1)[0];
    if (!f) return;
    const neighbours: { map: Uint16Array; distance: number }[] = [];
    for (const other of r.features ?? []) {
      if (other.near?.feature === f.id && names.has(other.id))
        neighbours.push({ map: data(other.id), distance: other.near.distance });
    }
    if (f.near && names.has(f.near.feature))
      neighbours.push({ map: data(f.near.feature), distance: f.near.distance });
    // A role contained in this patch and near a different feature implies
    // proximity between the two coverages, even when neither has a known centre.
    const contained = new Set(
      r.featureLinks?.filter((l) => l.feature === f.id && l.kind === "inside").map((l) => l.role),
    );
    for (const l of r.featureLinks ?? [])
      if (l.kind === "near" && contained.has(l.role) && names.has(l.feature))
        neighbours.push({ map: data(l.feature), distance: l.distance });
    const cells = patch(
      r,
      f,
      paint,
      land,
      taken,
      itemKey(f.id, r.seed ^ Math.imul(trial, 731)),
      trial,
      neighbours,
      budget,
      extents,
    );
    if (!cells) return;
    names.set(f.id, cells);
    patches.push({ id: f.id, cells });
  }
  for (const f of r.features ?? []) {
    if (!f.near) continue;
    const cells = names.get(f.id);
    if (!cells || !near(cellCoverage(data(f.near.feature), cells, budget), f.near.distance)) return;
  }
  const byRole = new Map<string, Link[]>();
  for (const link of r.featureLinks ?? []) {
    const row = byRole.get(link.role) ?? [];
    row.push(link);
    byRole.set(link.role, row);
  }
  return {
    paint,
    patches,
    byRole,
    fits: (id: string, body: readonly number[]) => {
      for (const l of byRole.get(id) ?? []) {
        const d = cellCoverage(data(l.feature), body, budget);
        // Near/apart compare the closest pair. Inclusion binds every reserved cell.
        if (
          l.kind === "inside"
            ? d.max !== 0
            : l.kind === "near"
              ? !near(d, l.distance)
              : !clearance(d, l.distance)
        )
          return false;
      }
      return true;
    },
  };
}

/** @param a - One occupied set. @param b - Second set. @param n - Survey width.
 * @returns Exact minimum L1 cell distance computed without the solver's transform. */
function separation(a: readonly number[], b: readonly number[], n: number) {
  let best = Infinity;
  for (const i of a)
    for (const j of b) {
      best = Math.min(
        best,
        Math.abs((i % n) - (j % n)) + Math.abs(Math.floor(i / n) - Math.floor(j / n)),
      );
      if (best === 0) return 0;
    }
  return best;
}

/** @param r - Host-owned demands. @param plan - Untrusted plan with already measured
 * streams, basins and stock. @param overhangs - Independently remeasured spill cells. @returns Whether actual connected patch coverage and every
 * oriented footprint satisfy all named predicates, including after transport grading. */
export function verifyFeatures(r: SiteRequest, plan: SitePlan, overhangs: Coverage) {
  const names = waterways(r, plan),
    n = r.size,
    used = new Set<number>();
  if ((plan.patches?.length ?? 0) !== (r.features?.length ?? 0) - names.size) return false;
  for (const { id, cells } of plan.patches ?? []) {
    const f = r.features?.find((v) => v.id === id);
    if (
      !f ||
      names.has(id) ||
      water(f) ||
      !cells.length ||
      cells.length > n * n ||
      (f.area !== undefined && cells.length !== f.area)
    )
      return false;
    for (const i of cells) {
      const tile = plan.tiles[i];
      if (!Number.isInteger(i) || used.has(i) || !tile || tile.water) return false;
      if (
        f.kind === "clearing"
          ? tile.vegetation !== 0 || tile.rock !== 0
          : f.kind === "forest"
            ? tile.vegetation < 0.6
            : tile.rock < 0.6
      )
        return false;
      used.add(i);
    }
    const queue = [cells[0] ?? 0],
      pending = new Set(cells);
    pending.delete(queue[0] ?? 0);
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k] ?? 0;
      for (const j of [
        i - n,
        i + n,
        ...(i % n ? [i - 1] : []),
        ...(i % n === n - 1 ? [] : [i + 1]),
      ])
        if (pending.delete(j)) queue.push(j);
    }
    if (pending.size) return false;
    names.set(id, cells);
  }
  return verifyDistances(r, plan, names, overhangs);
}

/** @param r - Host constraints. @param plan - Final placements. @param names - Certified
 * feature membership. @param overhangs - Additional reserved cells outside the base. @returns Whether the director's cross-scale distances hold. */
function verifyDistances(r: SiteRequest, plan: SitePlan, names: Coverage, overhangs: Coverage) {
  const n = r.size;
  for (const f of r.features ?? []) {
    if (f.allowedCells) {
      // Hydrographic identity is measured above. An anonymous adjacent water sample
      // cannot certify a named channel, and a patch centroid is not its full extent.
      const scope = new Set(f.allowedCells),
        observed = names.get(f.id);
      if (
        !observed ||
        (f.kind === "river"
          ? !observed.some((i) => scope.has(i))
          : !observed.every((i) => scope.has(i)))
      )
        return false;
    }
    if (
      f.near &&
      separation(names.get(f.id) ?? [], names.get(f.near.feature) ?? [], n) > f.near.distance
    )
      return false;
  }
  for (const l of r.featureLinks ?? []) {
    const p = plan.placed.find((p) => p.id === l.role),
      cells = names.get(l.feature);
    if (!p || !cells) return false;
    const [x, z]: Cell = p.at,
      halfX = ((p.turn % 2 ? p.depth : p.width) - 1) / 2,
      halfZ = ((p.turn % 2 ? p.width : p.depth) - 1) / 2;
    const body: number[] = [...(overhangs.get(l.role) ?? [])];
    for (let u = x - halfX; u <= x + halfX; u++)
      for (let v = z - halfZ; v <= z + halfZ; v++) body.push(v * n + u);
    if (l.kind === "inside") {
      if (!body.every((i) => cells.includes(i))) return false;
    } else {
      const d = separation(body, cells, n);
      if (l.kind === "near" ? d > l.distance : d < l.distance) return false;
    }
  }
  return true;
}
