import { canonicalJson } from "@scenurgy/contracts";
import type { SiteStockRegistry } from "../../builders/site/stock";
import { planSiteFrontier, type SiteFrontier } from "../frontier";
import { address, cell, directions } from "../lattice";
import type { SiteRequest } from "../model";
import { roadRise } from "../road-profile";

/** A degree-one dry outlet with no independent local demand must not lose
 * its route proof in transit. Existing named roads, dry door approaches and
 * wet bridge bearings are already justified by the closed-survey readback. */
function freeEnds(request: SiteRequest, field: SiteFrontier, served: ReadonlySet<string>) {
  const { plan } = field,
    n = plan.size;
  const demanded = new Set(
    request.samples
      .filter((s) => s.layer === "road" && s.value > 0)
      .map((s) => address(...s.at, n)),
  );
  const linked = new Set(
    request.links.filter((l) => l.kind === "connect").flatMap((l) => [l.from, l.to]),
  );
  for (const p of plan.placed)
    if (linked.has(p.id)) {
      const [dx, dz] = directions[p.turn],
        distance = (p.depth + 1) / 2;
      demanded.add(address(p.at[0] + dx * distance, p.at[1] + dz * distance, n));
    }
  const leaves = new Set<string>();
  for (const port of field.ports) {
    if (!served.has(port.id) || port.kind !== "road") continue;
    const [x, z] = port.at,
      [dx, dz] = port.out;
    if (demanded.has(address(x, z, n))) continue;
    const a = plan.tiles[address(x - dx, z - dz, n)];
    if (!a?.road || a.water) continue;
    if (
      !plan.tiles[address(x + dz, z + dx, n)]?.road &&
      !plan.tiles[address(x - dz, z - dx, n)]?.road
    )
      leaves.add(port.id);
  }
  return { leaves, demanded };
}

/** @param request - Original Director requirements. @param field - Independently
 * verified local circulation and actually measured boundary ports.
 * @param stock - Authenticated provider set. @param enabled - Trusted installation.
 * @param branches - Exact grant for a shared prefix, never a field in a receipt.
 * @returns True only for real, authorized, necessary approach arms. Removing
 * every inferred arm must leave a valid, independently rooted local network
 * with precisely its former ports. No search, elevations or synthetic locks
 * are replayed. A path or an illuminated road alone is not a certificate. */
export function verifyFeeders(
  request: SiteRequest,
  field: SiteFrontier,
  stock: SiteStockRegistry,
  enabled: boolean,
  branches = false,
): boolean {
  const { plan } = field,
    { feeders, tiles, size: n } = plan;
  const served = new Set(plan.districts?.map((plot) => plot.port));
  const { leaves: required, demanded } = freeEnds(request, field, served);
  // Erasing both the capability and the path must not admit the same
  // inferred arm as an ordinary street in a previous installation.
  if (feeders === undefined) return required.size === 0;
  const list = (value: unknown): boolean => Array.isArray(value);
  if (
    !enabled ||
    !list(feeders) ||
    !feeders.length ||
    feeders.length > 4 ||
    feeders.length !== required.size
  )
    return false;
  const originals = tiles.slice();
  // A predecessor is a physical claim, not a count. The same predecessor
  // is allowed twice only along a common trunk of newly paved stations.
  const parents = branches ? new Map<number, number>() : undefined;
  const starts = new Set<number>();
  const removed = new Set<string>();
  const rise = roadRise(plan.cellSize, false, false);
  for (const feeder of feeders) {
    if (
      !required.delete(feeder.port) ||
      !list(feeder.cells) ||
      feeder.cells.length < 2 ||
      feeder.cells.length > tiles.length
    )
      return false;
    const port = field.ports.find((p) => p.id === feeder.port);
    if (!port || removed.has(port.id)) return false;
    removed.add(port.id);
    const [x, z] = port.at,
      [dx, dz] = port.out;
    if (
      feeder.cells.at(-1) !== address(x, z, n) ||
      feeder.cells.at(-2) !== address(x - dx, z - dz, n)
    )
      return false;
    let prior = -1;
    const visited = parents && new Set<number>();
    for (const i of feeder.cells) {
      if (!Number.isSafeInteger(i) || i < 0 || i >= tiles.length) return false;
      if (visited?.has(i)) return false;
      visited?.add(i);
      const t = (parents ? tiles : originals)[i];
      if (!t?.road || t.bridge || t.water || t.excluded) return false;
      const [u, v] = cell(i, n);
      if (i !== feeder.cells.at(-1) && (u === 0 || u === n - 1 || v === 0 || v === n - 1))
        return false;
      if (prior < 0) starts.add(i);
      else {
        const a = tiles[prior],
          [h, k] = cell(prior, n);
        if (!a || Math.abs(u - h) + Math.abs(v - k) !== 1 || Math.abs(t.y - a.y) > rise)
          return false;
        for (const [du, dv] of directions)
          if (tiles[address(u + du, v + dv, n)]?.bridge) return false;
        const agreed = parents?.get(i);
        if (agreed !== undefined && agreed !== prior) return false;
        parents?.set(i, prior);
        originals[i] = { ...t, road: false };
      }
      prior = i;
    }
  }
  for (const i of starts) {
    const [x, z] = cell(i, n);
    // A spur truncated at its second station would leave a new degree-one
    // root on the reconstructed street. Only a real local endpoint (hard
    // road or linked entrance) may hang from one remaining incident arm.
    const adjacent = directions
      .map(([dx, dz]) => originals[address(x + dx, z + dz, n)])
      .filter((t) => t?.road);
    if (
      !originals[i]?.road ||
      !adjacent.some((t) => t && !t.water) ||
      (adjacent.length < 2 && !demanded.has(i))
    )
      return false;
  }
  // The verifier checks the unmarked candidate too. Otherwise a detached
  // supplied loop could purport to be its own substrate or its own demand.
  const base = planSiteFrontier(request, { ...plan, tiles: originals }, stock);
  return (
    base.kind === "Planned" &&
    canonicalJson(base.ports) === canonicalJson(field.ports.filter((p) => !removed.has(p.id)))
  );
}
