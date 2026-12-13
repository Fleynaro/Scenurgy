import { SpatialBudget } from "@scenurgy/spatial-solver";
import { canonicalJson } from "@scenurgy/contracts";
import { stockExtents, type SiteStockRegistry } from "../builders/site/stock";
import { stockSpill } from "./footprint";
import { address, cell, directions } from "./lattice";
import type { SitePlan, SitePlacement, SiteRequest } from "./model";
import { readPaint, type Paint, type Terrain } from "./terrain";
import { routeSite } from "./roads";

/** Revision-local observation supplied by the host. A worker never supplies these locks.
 * Foreign obstructions are whole survey cells touched by another live asset or reservation. */
export interface SiteObservation {
  readonly plan: SitePlan;
  readonly blocked: readonly number[];
}

/** @param plan - Verified previous publication in this frame.
 * @returns A detached field candidate. Neither grading nor search mutates the previous witness. */
export function observedTerrain(plan: SitePlan): Terrain {
  return {
    tiles: plan.tiles.map((t) => ({ ...t })),
    rivers: plan.rivers.map((r) => [...r]),
    lakes: plan.lakes.map((l) => [...l]),
  };
}

/** @param plan - Published station heights. @param i - Possible road centre.
 * @returns Whether every ground triangle incident on this station is level.
 * Exact centres alone do not protect terrain. On a slope the road-bed builder
 * may cut a shoulder between them. A flat apron also permits a straight deck
 * above existing water without raising a bank or changing the watercourse. */
function levelApron(plan: SitePlan, i: number): boolean {
  const [x, z] = cell(i, plan.size);
  for (let v = z - 1; v <= z + 1; v++)
    for (let u = x - 1; u <= x + 1; u++) {
      const neighbour = plan.tiles[address(u, v, plan.size)];
      if (neighbour && neighbour.y !== plan.tiles[i]?.y) return false;
    }
  return true;
}

/** @param paint - Already intersected hard field paint for this command.
 * @param observed - Exact terrain and the host's current obstruction mask.
 * @param request - Joint obligations after resolving reuse and role aliases.
 * @returns Whether the survey can accommodate the requested additions. Retain
 * every previous road and explicit negative. Only fresh records can carry an
 * extended route witness. Empty space alone never authorizes construction. */
export function lockObservedPaint(
  paint: Paint[],
  observed: SiteObservation,
  request: SiteRequest,
): boolean {
  const { plan } = observed;
  if (paint.length !== plan.tiles.length) return false;
  const blocked = new Set(observed.blocked);
  const previous = new Set(plan.placed.map((p) => p.id));
  const fresh = request.items.some((i) => !previous.has(i.id));
  const joining =
    fresh &&
    request.links.some(
      (l) => l.kind === "connect" && (!previous.has(l.from) || !previous.has(l.to)),
    );
  for (const [i, t] of plan.tiles.entries()) {
    const p = paint[i];
    if (!p || (p.water !== undefined && p.water > 0 !== t.water)) return false;
    p.water = Number(t.water);
    if (t.road) {
      if (blocked.has(i) || p.road === 0) return false;
      p.road = 1;
      continue;
    }
    const painted = (p.road ?? 0) > 0;
    if (
      (!joining && !(fresh && painted)) ||
      blocked.has(i) ||
      t.excluded ||
      t.rock > 0 ||
      t.vegetation > 0 ||
      !levelApron(plan, i)
    ) {
      if (painted) return false;
      p.road = 0;
    }
  }
  return true;
}

/** @param piece - Checked stock orientation. @param request - Stable metric survey.
 * @param blocked - Foreign World occupancy projected into this specific grid.
 * @param stock - Exact geometric implementations.
 * @param body - Independently reconstructed foundations and measured overhangs.
 * @param ports - Recovered approaches for canonical extension replay.
 * @returns Whether the actual foundation,
 * overhangs and required front station avoid every independently reserved cell. */
export function unobstructed(
  piece: SitePlacement,
  request: SiteRequest,
  blocked: ReadonlySet<number>,
  stock: SiteStockRegistry,
  body: Int16Array,
  ports: Map<string, number>,
): boolean {
  // An indoor object shares its already checked support. It cannot take
  // exterior access or have an independent foundation in the road graph.
  if (piece.bay) return true;
  const [x, z] = piece.at;
  const hx = ((piece.turn % 2 ? piece.depth : piece.width) - 1) / 2;
  const hz = ((piece.turn % 2 ? piece.width : piece.depth) - 1) / 2;
  for (let v = z - hz; v <= z + hz; v++)
    for (let u = x - hx; u <= x + hx; u++) {
      const i = v * request.size + u;
      if (blocked.has(i)) return false;
      body[i] = 1;
    }
  const [dx, dz] = directions[piece.turn];
  const needs =
    piece.entrance ||
    piece.joint ||
    request.links.some((l) => l.kind === "connect" && (l.from === piece.id || l.to === piece.id));
  const port = needs ? (z + dz * (hz + 1)) * request.size + x + dx * (hx + 1) : -1;
  if (blocked.has(port)) return false;
  if (stock.form(piece.form)?.approaches === "opposed/v1") {
    const rear = address(x - dx * (hx + 1), z - dz * (hz + 1), request.size);
    if (rear < 0 || blocked.has(rear)) return false;
  }
  const bounds = stockExtents(piece, request.cellSize, request.seed, undefined, stock);
  const shared: number[] = [];
  const spill =
    bounds && stockSpill(piece, bounds, request.cellSize, request.size, undefined, port, shared);
  if (!spill || [...spill, ...shared].some((i) => blocked.has(i))) return false;
  for (const i of spill) body[i] = 1;
  if (needs) ports.set(piece.id, port);
  return true;
}

/** @param request - Complete joined obligations. @param result - Returned worker witness.
 * @param observed - Independently restored immutable cells and stock recipes.
 * @param stock - Trusted registry for independently measuring spill cells.
 * @param work - Cumulative worker allowance, or a separate bounded verifier account at F11.
 * @returns True only when retained owners and the prior terrain remain reproducible and the additions
 * do not violate a foreign reservation. Hashes/poses alone would miss a changed surface. */
export function preservesSite(
  request: SiteRequest,
  result: SitePlan,
  observed: SiteObservation,
  stock: SiteStockRegistry,
  work?: SpatialBudget,
): boolean {
  const old = observed.plan;
  if (
    request.size !== old.size ||
    request.seed !== old.seed ||
    request.cellSize !== old.cellSize ||
    canonicalJson(result.style) !== canonicalJson(old.style) ||
    result.tiles.length !== old.tiles.length ||
    canonicalJson(result.rivers) !== canonicalJson(old.rivers) ||
    canonicalJson(result.lakes) !== canonicalJson(old.lakes) ||
    canonicalJson(result.crossings ?? []) !== canonicalJson(old.crossings ?? []) ||
    canonicalJson(result.patches ?? []) !== canonicalJson(old.patches ?? []) ||
    canonicalJson(result.preparedWater ?? []) !== canonicalJson(old.preparedWater ?? [])
  )
    return false;
  const found = new Map(result.placed.map((p) => [p.id, p]));
  if (
    old.placed.some((p) => !found.has(p.id) || canonicalJson(found.get(p.id)) !== canonicalJson(p))
  )
    return false;
  const blocked = new Set(observed.blocked);
  const paint = readPaint(request);
  if (typeof paint === "string" || !lockObservedPaint(paint, observed, request)) return false;
  const changed = canonicalJson(result.tiles) !== canonicalJson(old.tiles);
  if (!changed && !blocked.size) return true;
  const ports = new Map<string, number>();
  const body = new Int16Array(old.tiles.length);
  const rears = new Map<string, number>();
  for (const p of result.placed) {
    if (stock.form(p.form)?.approaches !== "opposed/v1") continue;
    const [dx, dz] = directions[p.turn],
      offset = (p.depth + 1) / 2;
    rears.set(p.id, address(p.at[0] - dx * offset, p.at[1] - dz * offset, request.size));
  }
  if (!result.placed.every((p) => unobstructed(p, request, blocked, stock, body, ports)))
    return false;
  if (!changed) return true;

  // Independent connectivity alone accepts an arbitrary spur attached to a valid
  // route. Re-run only the bounded transport operation on the OLD survey, with
  // measured poses and hard samples, then compare every field of every tile.
  // No worker-supplied path, cost, reservation mask or terrain is reused here.
  const budget = work ?? new SpatialBudget(20_000_000);
  try {
    budget.spend(old.tiles.length);
    const { tiles } = observedTerrain(old);
    const fixed = Float64Array.from(old.tiles, (t) => t.y);
    return (
      routeSite(request, tiles, paint, body, fixed, ports, budget, old, old.rivers, rears) &&
      canonicalJson(tiles) === canonicalJson(result.tiles)
    );
  } catch (error) {
    if (!work && error === budget.exhausted) return false;
    throw error;
  }
}
