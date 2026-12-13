import type { SpatialBudget } from "@scenurgy/spatial-solver";
import { address, directions, noise } from "./lattice";
import type { SiteStockRegistry } from "../builders/site/stock";
import { needsLanding } from "./relief";
import type { Cell, SitePlan, SiteRequest } from "./model";
import type { Tile } from "./terrain";
import { curvature, raisedGround, spreadBanks } from "./upland";

/** @param n - Survey side. @param i - Measured station index.
 * @param visit - Receives only in-bounds corners of incident terrain quads.
 * A diagonal foreign bank can matter just as much as an axial one. */
function around(n: number, i: number, visit: (j: number) => void): void {
  const x = i % n,
    z = Math.floor(i / n);
  for (let row = z - 1; row <= z + 1; row++)
    for (let col = x - 1; col <= x + 1; col++) {
      const j = address(col, row, n);
      if (j >= 0) visit(j);
    }
}

/** @param r - Admitted survey including hardness of water and height paint.
 * @param plan - Measured routes, stock, impoundments and ordered through-streams.
 * @param registry - Authenticated ground and stock contracts.
 * @returns A zero-datum control mask, derived without trusting any proposed height.
 * A table, an unrelated river or a walking deck must not become an accidental
 * spillway. Protect the entire contact apron as well as the object itself. */
function controls(r: SiteRequest, plan: SitePlan, registry: SiteStockRegistry): Uint8Array {
  const n = r.size;
  const keep = Uint8Array.from(plan.tiles, (t) => Number(t.road || t.excluded));
  const at = ([x, z]: Cell) => z * n + x;
  for (const s of r.samples)
    if (s.layer === "height" || (s.layer === "water" && s.value > 0)) keep[at(s.at)] = 1;
  for (const lake of plan.lakes) for (const p of lake) keep[at(p)] = 1;
  for (const p of plan.placed) {
    const [x, z] = p.at;
    const a = ((p.turn % 2 ? p.depth : p.width) + 1) / 2;
    const b = ((p.turn % 2 ? p.width : p.depth) + 1) / 2;
    // Malformed placement dimensions cannot send a readback into an unbounded loop.
    if (
      !Number.isSafeInteger(a) ||
      !Number.isSafeInteger(b) ||
      a < 1 ||
      b < 1 ||
      a > n ||
      b > n ||
      !Number.isSafeInteger(x) ||
      !Number.isSafeInteger(z) ||
      address(x, z, n) < 0
    )
      throw Error("Invalid basin reservation");
    for (let row = z - b; row <= z + b; row++)
      for (let col = x - a; col <= x + a; col++) {
        const j = address(col, row, n);
        if (j >= 0) keep[j] = 1;
      }
    if (needsLanding(registry, p)) {
      // Keep the cut landing out of secondary bank uplift as well as the
      // hydrograph itself, even when a tributary grazes a diagonal vertex.
      const [dx, dz] = directions[p.turn];
      const opposed = registry.form(p.form)?.approaches === "opposed/v1";
      for (const sign of opposed ? [1, -1] : [1]) {
        const port = address(x + sign * a * dx, z + sign * b * dz, n);
        if (port < 0) throw Error("Missing ground landing");
        around(n, port, (i) => {
          keep[i] = 1;
        });
      }
    }
  }
  return keep;
}

/** @param request - Static metric and solved obligations.
 * @param plan - Provisional accepted surface; water levels are deliberately ignored.
 * @param keep - Previously derived authoritative hard control mask.
 * @returns One water stage (metres above basin datum) per station, zero off
 * the admitted course. Storage and traversal are O(survey area + actual paths).
 * Never promote an isolated painted wet cell to a river. */
function levels(request: SiteRequest, plan: SitePlan, keep: Uint8Array): Float64Array {
  const { size: n, seed, cellSize: pitch, relief } = request;
  const stage = new Float64Array(n * n);
  // The per-path ordinal excludes even same-stream shortcuts. A path may
  // touch itself around a bend, but a second arm three or more stations away
  // must meet the first at a common datum. Different paths are never joined.
  const order = new Int16Array(n * n).fill(-1);
  const index = ([x, z]: Cell) => z * n + x;
  for (const [lane, line] of plan.rivers.entries()) {
    const path = line.map(index);
    path.forEach((i, k) => {
      order[i] = k;
    });
    let run = path.length - 1;
    for (const [k, i] of path.entries()) {
      if (k >= run) break;
      around(n, i, (j) => {
        const other = Number(order[j]);
        if (keep[j] || (plan.tiles[j]?.water && (other < 0 || Math.abs(other - k) > 2)))
          run = Math.max(0, k - 1);
      });
    }
    for (const i of path) order[i] = -1;
    // Leave several full spans for a supported head reach. At the first
    // control and below it, all water stays at the surveyed basin/deck datum.
    if (run < 4) continue;
    const key = seed ^ Math.imul(lane + 1, 0x59de2a31);
    const head = Math.min(relief * (0.27 + 0.11 * noise(key)), pitch * run * 0.16);
    if (!head) continue;
    let lip = -1;
    if (head > pitch * 0.58 && run >= 7) {
      const preferred = run * (0.31 + 0.36 * noise(key ^ 0x3cb52e8b));
      let distance = Infinity;
      for (let i = 1; i < run - 2; i++) {
        const a = line[i - 1],
          b = line[i + 2];
        // A fall belongs on a straight reach, not inside a sharp bend.
        if (!a || !b || (Math.abs(a[0] - b[0]) !== 3 && Math.abs(a[1] - b[1]) !== 3)) continue;
        const d = Math.abs(i - preferred);
        if (d < distance) {
          distance = d;
          lip = i;
        }
      }
    }
    // A long free reach spends most of its head at one bedrock step and
    // the rest as positive channel grade. Flat surveys never manufacture a fall.
    const fall = lip < 0 ? 0 : 0.68 * head;
    for (let k = 0; k < run; k++) {
      const i = path[k];
      if (i !== undefined) stage[i] = (head - fall) * (1 - k / run) + (k <= lip ? fall : 0);
    }
  }
  return stage;
}

/** Keep an observable dry shoulder above the neighbouring source stage.
 * @param pitch - Physical station spacing. @returns Minimum freeboard in metres. */
export const freeboard = (pitch: number) => Math.min(0.07, pitch * 0.032);

/** @param r - Physical scale. @param p - Routed survey. @param stage - Hydraulic datum.
 * @param keep - Private control mask, extended here over every road apron.
 * @returns One dry minimum in metres per station or no raised reach.
 * A low road, painted elevation, structure or locked excavation is not an
 * invitation to change its foundation. The wet solution never moves. */
function shoulder(r: SiteRequest, p: SitePlan, stage: Float64Array, keep: Uint8Array) {
  if (!stage.some((h) => h > 0)) return;
  const bank = new Float64Array(stage.length);
  for (const [i, h] of stage.entries()) {
    if (p.tiles[i]?.road)
      around(r.size, i, (j) => {
        keep[j] = 1;
      });
    if (h <= 0) continue;
    const source = Math.sqrt(Math.min(r.relief, h + freeboard(r.cellSize)));
    around(r.size, i, (j) => {
      bank[j] = Math.max(Number(bank[j]), source);
    });
  }
  spreadBanks(bank, r.size, curvature(r));
  for (const [i, v] of bank.entries()) bank[i] = keep[i] || p.tiles[i]?.water ? 0 : v * v;
  return bank;
}

/** @param request - Admitted field and exact paint. @param plan - Routed survey.
 * @param tiles - Trial-private array, never a retained survey.
 * @param budget - Shared bounded work allowance.
 * @param registry - Installed grading contract and its reserved stock landings. */
export function gradeChannels(
  request: SiteRequest,
  plan: SitePlan,
  tiles: Tile[],
  budget: SpatialBudget,
  registry: SiteStockRegistry,
): void {
  if (!request.rivers || !request.relief) return;
  // Parcel suppliers can exceed the ordinary 9×9 stock footprint. Account
  // for the true padded reservation even when it reaches the survey edge.
  const footprints = plan.placed.reduce(
    (n, p) =>
      n +
      Math.max(121, (p.width + 2) * (p.depth + 2)) +
      (needsLanding(registry, p)
        ? registry.form(p.form)?.approaches === "opposed/v1"
          ? 18
          : 9
        : 0),
    0,
  );
  budget.spend(5 * tiles.length + footprints);
  const keep = controls(request, plan, registry);
  const stage = levels(request, plan, keep);
  if (registry.landscape?.shoulder) {
    budget.spend(12 * tiles.length);
    const bank = shoulder(request, plan, stage, keep);
    if (bank)
      for (const [i, uplift] of bank.entries()) {
        const t = tiles[i];
        if (t && uplift > 0) t.y = raisedGround(t.y, uplift, request.relief);
      }
  }
  for (const [i, h] of stage.entries()) {
    const t = tiles[i];
    if (!t || !h) continue;
    t.y = h;
    const bank = Math.min(request.relief, h + freeboard(request.cellSize));
    around(request.size, i, (j) => {
      const b = tiles[j];
      if (b && !b.water && b.y < bank) b.y = bank;
    });
  }
}

/** @param r - Checked survey. @param plan - Received final stations.
 * @param registry - Exact installed stock and grading edition.
 * @returns Whether the ordered stream pays its full prescribed head before its
 * first control, falls monotonically and has no flooding over either dry bank.
 * Contact and geometry readers still measure actual indexed construction. */
export function checkFlow(r: SiteRequest, plan: SitePlan, registry: SiteStockRegistry): boolean {
  const keep = controls(r, plan, registry);
  const expected = levels(r, plan, keep);
  const bank = registry.landscape?.shoulder ? shoulder(r, plan, expected, keep) : undefined;
  let agrees = true;
  for (const [i, t] of plan.tiles.entries()) {
    if (!t.water) {
      if (bank && t.y + 1e-9 < Number(bank[i])) return false;
      continue;
    }
    if (t.y !== expected[i] || (t.bridge && t.y !== 0)) return false;
    if (!t.y) continue;
    const need = Math.min(r.relief, t.y + freeboard(r.cellSize));
    around(r.size, i, (j) => {
      const b = plan.tiles[j];
      if (!b || (!b.water && b.y < need)) agrees = false;
    });
  }
  for (const path of plan.rivers) {
    let last = Infinity;
    for (const [x, z] of path) {
      const y = plan.tiles[z * r.size + x]?.y;
      if (y === undefined || y > last) return false;
      last = y;
    }
    if (last !== 0) return false;
  }
  return agrees;
}
