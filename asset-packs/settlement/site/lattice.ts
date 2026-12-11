import { siteFeatureKinds } from "./model";
import type { Cell, SiteRequest, SiteStyle } from "./model";

/** A single quota covers terrain variants, placement branches and wavefronts. */
export class SiteBudget {
  public used = 0;
  /** Unique sentinel distinguishes exhaustion of this delivery from a programming error. */
  public readonly exhausted = new Error("Site work ceiling reached");
  public constructor(
    private readonly limit: number,
    private readonly signal?: AbortSignal,
  ) {}
  /** @param amount - Number of bounded primitive probes about to be performed. */
  public spend(amount = 1): void {
    if (this.signal?.aborted || amount > this.limit - this.used) throw this.exhausted;
    this.used += amount;
  }
}

export const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
] as const;

/** @param x - Column. @param z - Row. @param size - Square survey side.
 * @returns Row-major address or -1 outside the observed survey. */
export function address(x: number, z: number, size: number): number {
  return x >= 0 && z >= 0 && x < size && z < size ? z * size + x : -1;
}

/** @param index - Admitted row-major address. @param size - Width. @returns Local cell. */
export function cell(index: number, size: number): Cell {
  return [index % size, Math.floor(index / size)];
}

/** @param n - Integer key. @returns Bounded, stable 32-bit mixing result in [0,1). */
export function noise(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 0x100000000;
}

/** @param id - Semantic identity. @param seed - Branch seed. @returns Independent placement stream. */
export function itemKey(id: string, seed: number): number {
  let h = seed;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h;
}

/** @param s - Normalized architectural controls. @returns True if inside the public bounds. */
function styleOK(s: SiteStyle): boolean {
  return (
    [s.period, s.richness].every((n) => Number.isFinite(n) && n >= 0 && n <= 1) &&
    Number.isFinite(s.hue) &&
    s.hue >= 0 &&
    s.hue <= 360
  );
}

/** Check sizes before allocating dense arrays or iterating any caller-controlled coordinate range.
 * @param r - Typed specialist subproblem. @returns Domain error or undefined. */
export function siteIssue(r: SiteRequest): string | undefined {
  try {
    return validateInput(r);
  } catch {
    return "Malformed site input";
  }
}

/** @param r - An untrusted decoded request. @returns The first invalid domain, if present. */
function validateInput(r: SiteRequest): string | undefined {
  const int = (v: number, lo: number, hi: number) => Number.isInteger(v) && v >= lo && v <= hi;
  const point = (p: readonly number[]) =>
    p.length === 2 && int(p[0] ?? NaN, 0, r.size - 1) && int(p[1] ?? NaN, 0, r.size - 1);
  if (
    !int(r.size, 5, 48) ||
    !Number.isFinite(r.cellSize) ||
    r.cellSize < 1 ||
    r.cellSize > 10 ||
    !Number.isSafeInteger(r.seed) ||
    !styleOK(r.style) ||
    !Number.isFinite(r.relief) ||
    r.relief < 0 ||
    r.relief > 40 ||
    !Number.isFinite(r.vegetation) ||
    r.vegetation < 0 ||
    r.vegetation > 1 ||
    !int(r.rivers, 0, 3) ||
    !int(r.lakes, 0, 3) ||
    r.items.length > 80 ||
    r.samples.length > r.size * r.size * 7 ||
    r.links.length > 8192
  )
    return "Survey bounds or work domain exceeded";
  const ids = new Set<string>();
  for (const item of r.items) {
    if (
      ids.has(item.id) ||
      typeof item.id !== "string" ||
      !item.id ||
      item.id.length > 128 ||
      typeof item.form !== "string" ||
      (item.form as string).length === 0 ||
      typeof item.entrance !== "boolean" ||
      !styleOK(item.style) ||
      !int(item.width, 1, 9) ||
      !int(item.depth, 1, 9) ||
      item.width % 2 !== 1 ||
      item.depth % 2 !== 1 ||
      !Number.isSafeInteger(item.floors) ||
      item.floors < 1 ||
      item.floors > 12 ||
      !["land", "water"].includes(item.support)
    )
      return "Invalid or duplicate stock role";
    if (item.pin && !point(item.pin)) return "Anchor outside the survey";
    if (item.region) {
      const [x, z, xx, zz] = item.region;
      if (
        (item.region as readonly number[]).length !== 4 ||
        !point([x, z]) ||
        !point([xx, zz]) ||
        x > xx ||
        z > zz
      )
        return "Invalid inclusive stock region";
    }
    if (
      item.allowedCells &&
      (item.allowedCells.length > r.size * r.size ||
        item.allowedCells.some((i) => !int(i, 0, r.size * r.size - 1)))
    )
      return "Invalid surveyed footprint mask";
    ids.add(item.id);
  }
  if (!validSelections(r, ids)) return "Invalid terrain selection or population";
  for (const s of r.samples)
    if (
      !point(s.at) ||
      !["water", "forest", "rock", "road", "exclude", "height", "clear"].includes(s.layer) ||
      !Number.isFinite(s.value) ||
      s.value < 0 ||
      s.value > 1
    )
      return "Invalid survey sample";
  for (const l of r.links)
    if (
      !ids.has(l.from) ||
      !ids.has(l.to) ||
      !["near", "apart", "west", "north", "connect"].includes(l.kind) ||
      !Number.isFinite(l.distance) ||
      (l.kind === "connect" && l.distance !== 1) ||
      l.distance < 0
    )
      return "Invalid spatial relation";
  return undefined;
}

/** Small indexed heap. One slot per reached node, including after decrease-key; capacities
 * cannot grow with the number of competing edges. Long edges expand into all intervening cells.
 * @param size - Square side. @param starts - Admissible source addresses. @param target - Goal membership.
 * @param edges - Emit only legal cardinal edges with positive cost. @param budget - Shared CPU quota.
 * @returns Ordered simple cell route, or undefined if this finite graph has no connection. */
export function latticePath(
  size: number,
  starts: readonly number[],
  target: (i: number) => boolean,
  edges: (i: number, visit: (j: number, cost: number) => void) => void,
  budget: SiteBudget,
): number[] | undefined {
  const count = size * size,
    dist = new Float64Array(count).fill(Infinity),
    parent = new Int32Array(count).fill(-1),
    heap = new Int32Array(count),
    slots = new Int32Array(count).fill(-1);
  let length = 0;
  const before = (a: number, b: number) =>
    (dist[a] ?? Infinity) < (dist[b] ?? Infinity) ||
    ((dist[a] ?? Infinity) === (dist[b] ?? Infinity) && a < b);
  const put = (at: number, value: number) => {
    heap[at] = value;
    slots[value] = at;
  };
  const insert = (index: number) => {
    let pos = slots[index] ?? -1;
    if (pos < 0) pos = length++;
    while (pos > 0) {
      const above = (pos - 1) >> 1,
        other = heap[above] ?? 0;
      if (!before(index, other)) break;
      put(pos, other);
      pos = above;
    }
    put(pos, index);
  };
  for (const i of starts)
    if (parent[i] === -1) {
      dist[i] = 0;
      parent[i] = i;
      insert(i);
    }
  while (length > 0) {
    budget.spend();
    const current = heap[0] ?? 0,
      last = heap[--length] ?? 0;
    slots[current] = -1;
    if (length) {
      let pos = 0;
      while (pos * 2 + 1 < length) {
        let child = pos * 2 + 1;
        if (child + 1 < length && before(heap[child + 1] ?? 0, heap[child] ?? 0)) child++;
        const value = heap[child] ?? 0;
        if (!before(value, last)) break;
        put(pos, value);
        pos = child;
      }
      put(pos, last);
    }
    if (target(current)) {
      const reverse = [current];
      let p = current;
      while (parent[p] !== p) {
        const previous = parent[p] ?? -1;
        const step = (p % size === previous % size ? size : 1) * Math.sign(previous - p);
        while (p !== previous) {
          p += step;
          reverse.push(p);
        }
      }
      return reverse.reverse();
    }
    edges(current, (j, cost) => {
      const candidate = (dist[current] ?? Infinity) + cost;
      if (candidate >= (dist[j] ?? Infinity)) return;
      dist[j] = candidate;
      parent[j] = current;
      insert(j);
    });
  }
  return undefined;
}

/** @param r - Validated survey size and quantities.
 * @param ids - Unique stock owners. @returns Whether all references are local,
 * finite and bounded, including cold reads of retained construction data. */
function validSelections(r: SiteRequest, ids: ReadonlySet<string>) {
  const fs = r.features ?? [],
    ls = r.featureLinks ?? [],
    groups = r.populations ?? [];
  const list = (value: unknown): boolean => Array.isArray(value);
  if (
    !list(fs) ||
    fs.length > 16 ||
    !list(ls) ||
    ls.length > 512 ||
    !list(groups) ||
    groups.length > 80
  )
    return false;
  const names = new Set(fs.map((f) => f.id));
  const bound = (n: number) => Number.isInteger(n) && n >= 0 && n <= 96;
  if (
    names.size !== fs.length ||
    fs.filter((f) => f.kind === "river").length > r.rivers ||
    fs.filter((f) => f.kind === "lake").length > r.lakes
  )
    return false;
  for (const f of fs) {
    if (
      typeof f.id !== "string" ||
      !f.id ||
      f.id.length > 128 ||
      !siteFeatureKinds.includes(f.kind)
    )
      return false;
    if (
      f.area !== undefined &&
      (f.kind === "river" ||
        f.kind === "lake" ||
        !Number.isInteger(f.area) ||
        f.area < 1 ||
        f.area > r.size * r.size)
    )
      return false;
    if (
      f.near &&
      (f.near.feature === f.id || !names.has(f.near.feature) || !bound(f.near.distance))
    )
      return false;
  }
  const assigned = new Set<string>(),
    variables = new Set<string>();
  for (const g of groups) {
    if (
      !list(g.ids) ||
      !list(g.members) ||
      !g.role ||
      variables.has(g.role) ||
      !Number.isInteger(g.min) ||
      !Number.isInteger(g.max) ||
      g.min < 1 ||
      g.max > 80 ||
      g.ids.length < g.min ||
      g.ids.length > g.max ||
      g.members.length > g.ids.length ||
      new Set(g.members).size !== g.members.length ||
      !g.members.every((id) => g.ids.includes(id))
    )
      return false;
    if (g.occupied) {
      const [lower, upper] = g.occupied;
      if (
        !Number.isInteger(lower) ||
        !Number.isInteger(upper) ||
        lower < 0 ||
        upper > r.size * r.size
      )
        return false;
      const cells = r.items
        .filter((i) => g.ids.includes(i.id))
        .reduce((n, i) => n + i.width * i.depth, 0);
      if (cells < lower || cells > upper) return false;
    }
    variables.add(g.role);
    for (const id of g.ids) {
      if (!ids.has(id) || assigned.has(id)) return false;
      assigned.add(id);
    }
  }
  return ls.every(
    (l) =>
      ids.has(l.role) &&
      names.has(l.feature) &&
      bound(l.distance) &&
      (["near", "apart"].includes(l.kind) || (l.kind === "inside" && l.distance === 0)),
  );
}
