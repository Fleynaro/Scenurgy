import { canonicalJson } from "@scenurgy/contracts";
import { stockExtents, type SiteStockRegistry } from "../builders/site/stock";
import { stockSpill } from "./footprint";
import { directions } from "./lattice";
import type { SitePlan, SitePlacement, SiteRequest } from "./model";
import type { Paint, Terrain } from "./terrain";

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

/** @param paint - Already intersected hard field paint for this command.
 * @param observed - Exact retained tiles. @returns False when the command requires a different
 * road/water topology. Lock both positive and negative observations before route search. */
export function lockObservedPaint(paint: Paint[], observed: SitePlan): boolean {
  if (paint.length !== observed.tiles.length) return false;
  for (const [i, t] of observed.tiles.entries()) {
    const p = paint[i];
    if (
      !p ||
      (p.water !== undefined && p.water > 0 !== t.water) ||
      (p.road !== undefined && p.road > 0 !== t.road)
    )
      return false;
    p.water = Number(t.water);
    p.road = Number(t.road);
  }
  return true;
}

/** @param piece - Checked stock orientation. @param request - Stable metric survey.
 * @param blocked - Foreign World occupancy projected into this specific grid.
 * @param stock - Exact geometric implementations. @returns Whether the actual foundation,
 * overhangs and required front station avoid every independently reserved cell. */
function unobstructed(
  piece: SitePlacement,
  request: SiteRequest,
  blocked: ReadonlySet<number>,
  stock: SiteStockRegistry,
): boolean {
  const [x, z] = piece.at;
  const hx = ((piece.turn % 2 ? piece.depth : piece.width) - 1) / 2;
  const hz = ((piece.turn % 2 ? piece.width : piece.depth) - 1) / 2;
  for (let v = z - hz; v <= z + hz; v++)
    for (let u = x - hx; u <= x + hx; u++) if (blocked.has(v * request.size + u)) return false;
  const [dx, dz] = directions[piece.turn];
  const needs =
    piece.entrance ||
    piece.joint ||
    request.links.some((l) => l.kind === "connect" && (l.from === piece.id || l.to === piece.id));
  const port = needs ? (z + dz * (hz + 1)) * request.size + x + dx * (hx + 1) : -1;
  if (blocked.has(port)) return false;
  const bounds = stockExtents(piece, request.cellSize, request.seed, undefined, stock);
  const shared: number[] = [];
  const spill =
    bounds && stockSpill(piece, bounds, request.cellSize, request.size, undefined, port, shared);
  return !!spill && ![...spill, ...shared].some((i) => blocked.has(i));
}

/** @param request - Complete joined obligations. @param result - Returned worker witness.
 * @param observed - Independently restored immutable cells and stock recipes.
 * @param stock - Trusted registry for independently measuring spill cells.
 * @returns True only when the old World is byte-for-byte reproducible and the additions
 * do not violate a foreign reservation. Hashes/poses alone would miss a changed surface. */
export function preservesSite(
  request: SiteRequest,
  result: SitePlan,
  observed: SiteObservation,
  stock: SiteStockRegistry,
): boolean {
  const old = observed.plan;
  if (
    request.size !== old.size ||
    request.seed !== old.seed ||
    request.cellSize !== old.cellSize ||
    canonicalJson(result.style) !== canonicalJson(old.style) ||
    canonicalJson(result.tiles) !== canonicalJson(old.tiles) ||
    canonicalJson(result.rivers) !== canonicalJson(old.rivers) ||
    canonicalJson(result.lakes) !== canonicalJson(old.lakes) ||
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
  return !blocked.size || result.placed.every((p) => unobstructed(p, request, blocked, stock));
}
