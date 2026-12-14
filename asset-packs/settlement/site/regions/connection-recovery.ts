import type { SiteStockRegistry } from "../../builders/site/stock";
import { cell } from "../lattice";
import type { SitePlan, SiteRequest, SiteTile } from "../model";
import { unobstructed } from "../occupied";
import {
  fieldProposal,
  freshTerrainTrials,
  readPaint,
  requiresCover,
  terrainWord,
} from "../terrain";

const retainedKeys: ReadonlySet<string> = new Set<keyof SitePlan>([
  "size",
  "cellSize",
  "seed",
  "style",
  "tiles",
  "placed",
  "preparedWater",
  "patches",
  "crossings",
  "rivers",
  "lakes",
]);

/** @param request - Authored requirements.
 * @param plan - Closed cells already verified against stock, spill and wet stations.
 * @param stock - Linked constructors, not a footprint list from the candidate.
 * @returns Cells whose cover was physically cleared before the feeder.
 * Reuse the footprint and doorway observer. A projecting awning can clear
 * ground outside the nominal bounds; an upstairs chair clears no ground. */
function cleared(request: SiteRequest, plan: SitePlan, stock: SiteStockRegistry) {
  const body = new Int16Array(plan.tiles.length);
  const approaches = new Map<string, number>();
  const empty = new Set<number>();
  for (const piece of plan.placed)
    if (!unobstructed(piece, request, empty, stock, body, approaches)) return;
  for (const port of approaches.values()) body[port] = 1;
  return body;
}

/** @param request - Unchanged genesis request, never an occupied extension.
 * @param plan - Provider-local projection, after ordinary geometry and both
 * road proofs. This inverse neither grants a road nor verifies its junctions.
 * @param stock - Same trusted registry used to observe that projection.
 * @returns The unique pre-paving survey, or no evidence. No guessed zeros,
 * serialized backup densities, chosen trial numbers or placement search.
 *
 * For historical terrain the coast caps height only. Cover depends solely
 * on the trial word, lattice coordinates, paint and proven clearances. Each
 * legal realization must therefore agree with at least one of these fields.
 * Keep even variants that might fail a different constraint: a superset can
 * cause conservative refusal, but cannot hide a second possible preimage.
 * The V1 ceiling is 6 × 48² = 13,824 cover probes, independent of the signed
 * district's distance; the only live guesses are two local tile vectors. */
export function recoverSurvey(
  request: SiteRequest,
  plan: SitePlan,
  stock: SiteStockRegistry,
): SitePlan | undefined {
  const { feeders, avenue, districts, ...base } = plan;
  const feeder = feeders?.[0];
  // An optional relief provider may change cover as a function of shore or
  // later shaping. Its inverse needs its own contract, not this V1 formula.
  if (
    stock.landscape ||
    !feeder ||
    feeders.length !== 1 ||
    !avenue ||
    !districts ||
    Object.keys(base).some((k) => !retainedKeys.has(k)) ||
    base.tiles.some((t) => Object.keys(t).length !== 7)
  )
    return;
  const paint = readPaint(request);
  if (typeof paint === "string") return;
  const body = cleared(request, plan, stock);
  if (!body) return;
  const added = new Set(feeder.cells.slice(1));
  const patches = new Set(base.patches?.flatMap((p) => p.cells));
  for (const i of added) {
    const p = paint[i];
    if (!p || p.road !== undefined || requiresCover(p) || patches.has(i)) return;
  }

  let original: readonly SiteTile[] | undefined;
  variant: for (let trial = 0; trial < freshTerrainTrials; trial++) {
    const word = terrainWord(request, trial);
    const tiles = base.tiles.slice();
    for (const [i, tile] of base.tiles.entries()) {
      const p = paint[i];
      if (!p) return;
      // Neither a graded height nor an existing road can identify a trial.
      // Also exclude the synthesized non-clearing fallback and feature masks.
      // Those stations are immutable, never part of this arm.
      const changed = added.has(i);
      if (!changed && (tile.road || tile.water || patches.has(i) || p.clear === 0)) continue;
      const [x, z] = cell(i, request.size);
      const bare = !!body[i] || (p.clear ?? 0) > 0;
      const field = bare
        ? undefined
        : fieldProposal(undefined, request, word, x, z, Infinity, Infinity);
      const vegetation = field ? (p.forest ?? field.vegetation) : 0;
      const rock = field ? (p.rock ?? field.rock) : 0;
      if (changed) tiles[i] = { ...tile, road: false, vegetation, rock };
      else if (tile.vegetation !== vegetation || tile.rock !== rock) continue variant;
    }
    // A different value even at the last restored station is ambiguous.
    // Several field words are harmless only if all erased bytes agree.
    if (original) {
      for (const i of added)
        if (
          original[i]?.rock !== tiles[i]?.rock ||
          original[i]?.vegetation !== tiles[i]?.vegetation
        )
          return;
    }
    original = tiles;
  }
  return original ? { ...base, tiles: original } : undefined;
}
