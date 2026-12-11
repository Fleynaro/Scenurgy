import { address, directions, itemKey, noise, siteIssue, SiteBudget } from "./lattice";
import type {
  Cell,
  SiteItem,
  SiteLink,
  SitePlacement,
  SitePlan,
  SiteRequest,
  SiteResult,
} from "./model";
import { routeSite } from "./roads";
import { makeTerrain, readPaint, type Paint, type Terrain } from "./terrain";
import { verifySite } from "./verify";

type Turn = SitePlacement["turn"];
interface Choice {
  placed: SitePlacement;
  body: number[];
  port: number;
}

/** @param link - Directed semantic constraint. @param a - Source centre. @param b - Target centre.
 * @returns Exact predicate over the declared cell metric; connection has a separate route proof. */
function relation(link: SiteLink, a: Cell, b: Cell): boolean {
  const dx = b[0] - a[0],
    dz = b[1] - a[1],
    d = Math.abs(dx) + Math.abs(dz);
  switch (link.kind) {
    case "near":
      return d <= link.distance;
    case "apart":
      return d >= link.distance;
    case "west":
      return dx >= Math.max(1, link.distance);
    case "north":
      return dz >= Math.max(1, link.distance);
    case "connect":
      return true;
  }
}

/** Joint discrete search in one realized terrain variant. Each failed road set returns to the
 * same footprint/orientation choice. No tentative mutation crosses variant or publication.
 * @param r - Resolved roles and ordered hard constraints. @param terrain - Terrain alternative.
 * @param paint - Hard survey. @param trial - Reproducible trial. @param budget - Shared work.
 * @param until - Per-variant fair share of the overall quota, ensuring terrain can also backtrack.
 * @returns A checked geometric plan if one is found before the variant allowance. */
function assign(
  r: SiteRequest,
  terrain: Terrain,
  paint: readonly Paint[],
  trial: number,
  budget: SiteBudget,
  until: number,
): SitePlan | undefined {
  const { size } = r,
    count = size * size,
    occupied = new Int16Array(count),
    access = new Int16Array(count),
    choices = new Map<string, Choice>();
  const allowed = new Map(
    r.items.filter((i) => i.allowedCells).map((i) => [i.id, new Set(i.allowedCells)]),
  );
  const locks = new Float64Array(count).fill(NaN),
    byId = new Map(r.items.map((i) => [i.id, i])),
    connected = new Set<string>(),
    links = new Map<string, SiteLink[]>();
  const items = [...r.items].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  for (const link of r.links) {
    for (const id of new Set([link.from, link.to])) {
      const refs = links.get(id) ?? [];
      refs.push(link);
      links.set(id, refs);
      if (link.kind === "connect") connected.add(id);
    }
  }
  for (let i = 0; i < count; i++) {
    const h = paint[i]?.height;
    if (h !== undefined) locks[i] = h * r.relief;
  }
  const looksClear = (i: number) => {
    const p = paint[i],
      t = terrain.tiles[i];
    return p && t && !t.excluded && (p.forest ?? 0) === 0 && (p.rock ?? 0) === 0;
  };
  const options = (item: SiteItem, at: Cell, turn: Turn): Choice | undefined => {
    const [x, z] = at,
      hx = ((turn % 2 ? item.depth : item.width) - 1) / 2,
      hz = ((turn % 2 ? item.width : item.depth) - 1) / 2,
      [x0, z0, x1, z1] = item.region ?? [0, 0, size - 1, size - 1];
    if (x - hx < x0 || z - hz < z0 || x + hx > x1 || z + hz > z1) return;
    const [dx, dz] = directions[turn],
      port =
        item.entrance || connected.has(item.id)
          ? address(x + dx * (hx + 1), z + dz * (hz + 1), size)
          : -1;
    if (
      (item.entrance || connected.has(item.id)) &&
      (port < 0 ||
        !looksClear(port) ||
        occupied[port] ||
        terrain.tiles[port]?.water ||
        (connected.has(item.id) && paint[port]?.road === 0))
    )
      return;
    const body: number[] = [],
      mask = allowed.get(item.id);
    let fixed = port >= 0 ? (locks[port] ?? NaN) : NaN;
    budget.spend((2 * hx + 1) * (2 * hz + 1));
    for (let b = z - hz; b <= z + hz; b++)
      for (let a = x - hx; a <= x + hx; a++) {
        const i = b * size + a;
        if (
          (mask && !mask.has(i)) ||
          !looksClear(i) ||
          occupied[i] ||
          access[i] ||
          (paint[i]?.road ?? 0) > 0 ||
          terrain.tiles[i]?.water !== (item.support === "water")
        )
          return;
        const h = locks[i] ?? NaN;
        if (!Number.isNaN(h)) {
          if (!Number.isNaN(fixed) && Math.abs(h - fixed) > 1e-8) return;
          fixed = h;
        }
        body.push(i);
      }
    if (item.support === "water" && !Number.isNaN(fixed) && fixed !== 0) return;
    const y =
      item.support === "water"
        ? 0
        : Number.isNaN(fixed)
          ? (terrain.tiles[z * size + x]?.y ?? 0)
          : fixed;
    return { placed: { ...item, at, turn, y }, body, port };
  };
  const position = (id: string): Cell | undefined =>
    choices.get(id)?.placed.at ?? byId.get(id)?.pin;
  const anchors = (item: SiteItem) => {
    const seed = itemKey(item.id, r.seed ^ Math.imul(trial, 120139)),
      relative = links.get(item.id) ?? [];
    const candidates: { at: Cell; rank: number }[] = [];
    const [x0, z0, x1, z1] = item.region ?? [0, 0, size - 1, size - 1];
    const lo = item.pin ?? [x0, z0],
      hi = item.pin ?? [x1, z1];
    for (let z = lo[1]; z <= hi[1]; z++)
      for (let x = lo[0]; x <= hi[0]; x++) {
        budget.spend();
        const at: Cell = [x, z],
          idx = z * size + x;
        if (
          (allowed.has(item.id) && !allowed.get(item.id)?.has(idx)) ||
          !looksClear(idx) ||
          occupied[idx] ||
          access[idx] ||
          (paint[idx]?.road ?? 0) > 0 ||
          terrain.tiles[idx]?.water !== (item.support === "water")
        )
          continue;
        budget.spend(relative.length);
        let score = noise(seed ^ Math.imul(idx, 131071)),
          ok = true;
        for (const link of relative) {
          const from = link.from === item.id ? at : position(link.from),
            to = link.to === item.id ? at : position(link.to);
          if (!from || !to) continue;
          if (!relation(link, from, to)) {
            ok = false;
            break;
          }
          if (link.kind === "connect")
            score += (Math.abs(from[0] - to[0]) + Math.abs(from[1] - to[1])) / (size * 1.35);
        }
        if (ok) candidates.push({ at, rank: score });
      }
    return candidates.sort((a, b) => a.rank - b.rank);
  };
  const finish = () => {
    budget.spend(count);
    const tiles = terrain.tiles.map((t) => ({ ...t })),
      ports = new Map<string, number>(),
      placed: SitePlacement[] = [];
    for (const item of items) {
      const ch = choices.get(item.id);
      if (!ch) return;
      placed.push(ch.placed);
      if (ch.port >= 0) ports.set(item.id, ch.port);
      for (const i of ch.port < 0 ? ch.body : [...ch.body, ch.port]) {
        const t = tiles[i];
        if (t) {
          t.vegetation = 0;
          t.rock = 0;
          t.y = ch.placed.y;
        }
      }
    }
    if (!routeSite(r, tiles, paint, occupied, locks.slice(), ports, budget)) return;
    const plan = {
      size,
      cellSize: r.cellSize,
      seed: r.seed,
      style: r.style,
      tiles,
      placed,
      rivers: terrain.rivers,
      lakes: terrain.lakes,
    };
    return verifySite(r, plan) ? plan : undefined;
  };
  const visit = (): SitePlan | undefined => {
    if (budget.used >= until) return;
    if (choices.size === items.length) return finish();
    // Pins, small regions, scarce habitats and relatives already bound reduce the next domain.
    const weight = (item: SiteItem) => {
      const [x, z, xx, zz] = item.region ?? [0, 0, size - 1, size - 1];
      const bound = (links.get(item.id) ?? []).filter((l) =>
        position(l.from === item.id ? l.to : l.from),
      ).length;
      return (
        ((item.pin ? 0.00001 : (xx - x + 1) * (zz - z + 1)) *
          (item.support === "water" ? 0.1 : 1)) /
        (item.width * item.depth * (1 + bound * 4))
      );
    };
    let next: SiteItem | undefined,
      smallest = Infinity;
    for (const item of items)
      if (!choices.has(item.id)) {
        const w = weight(item);
        if (w < smallest) {
          next = item;
          smallest = w;
        }
      }
    if (!next) return;
    const key = itemKey(next.id, r.seed ^ trial),
      needsPort = next.entrance || connected.has(next.id);
    // Without a directional frontage the other sides of a square yield the same footprint.
    const turnCount = needsPort ? 4 : next.width === next.depth ? 1 : 2;
    for (const { at } of anchors(next)) {
      const phase = Math.floor(noise(key ^ (at[1] * size + at[0])) * 4);
      for (let ord = 0; ord < turnCount; ord++) {
        if (budget.used >= until) return;
        const ch = options(next, at, ((ord + phase) % 4) as Turn);
        if (!ch) continue;
        choices.set(next.id, ch);
        const footprint = ch.port >= 0 ? [...ch.body, ch.port] : ch.body;
        const prior = footprint.map((i) => locks[i] ?? NaN);
        for (const i of ch.body) occupied[i] = 1;
        if (ch.port >= 0) access[ch.port] = (access[ch.port] ?? 0) + 1;
        for (const i of footprint) locks[i] = ch.placed.y;
        const found = visit();
        if (found) return found;
        footprint.forEach((i, k) => {
          locks[i] = prior[k] ?? NaN;
        });
        if (ch.port >= 0) access[ch.port] = (access[ch.port] ?? 0) - 1;
        for (const i of ch.body) occupied[i] = 0;
        choices.delete(next.id);
      }
    }
    return undefined;
  };
  return visit();
}

/** Bounded CPU specialist. The caller owns semantic expansion, the survey frame and commit.
 * @param request - Fully resolved inputs. @param options - Cumulative probe allowance and optional cancellation.
 * @returns A detached independently checked plan or a classified unresolved result. Finite
 * sampling failure never proves a contradiction over all possible world layouts. */
export function solveSite(
  request: SiteRequest,
  options: { signal?: AbortSignal; maxWork?: number } = {},
): SiteResult {
  const issue = siteIssue(request);
  if (issue) return { kind: "Unresolved", reason: "Unsupported", detail: issue };
  const max = options.maxWork ?? 2_000_000;
  if (!Number.isSafeInteger(max) || max < 0 || max > 20_000_000)
    return { kind: "Unresolved", reason: "Unsupported", detail: "Invalid site work allowance" };
  const budget = new SiteBudget(max, options.signal);
  try {
    budget.spend();
    const paint = readPaint(request);
    if (typeof paint === "string")
      return { kind: "Unresolved", reason: "RejectedAssignment", detail: paint };
    const trials = 6;
    for (let trial = 0; trial < trials; trial++) {
      const terrain = makeTerrain(request, paint, trial, budget);
      if (!terrain) continue;
      const plan = assign(
        request,
        terrain,
        paint,
        trial,
        budget,
        Math.ceil((max * (trial + 1)) / trials),
      );
      if (plan) return { kind: "Witness", plan: structuredClone(plan), work: budget.used };
    }
    return {
      kind: "Unresolved",
      reason: budget.used >= max ? "BudgetExceeded" : "SearchExhausted",
      detail: "No jointly measured terrain, footprint and route in the searched alternatives",
    };
  } catch (error) {
    if (error !== budget.exhausted) throw error;
    return {
      kind: "Unresolved",
      reason: "BudgetExceeded",
      detail: options.signal?.aborted
        ? "Site search cancelled"
        : "Shared site probe allowance exhausted",
    };
  }
}
