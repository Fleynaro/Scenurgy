import { fitWell } from "@scenurgy/buildings-pack/architecture";
import { block, site, type Block, type Shaft } from "./plates";
import type { Skyscrapers } from "./parameters";

/** One face of the space contained in every occupied section of a block.
 * Coordinates are relative to the nominal shaft centre, before any setbacks. */
interface Plane {
  /** Horizontal normal pointing outside the tower. */ readonly x: number;
  /** Depth component of the unit normal. */ readonly z: number;
  /** Distance to the weather screen, less its maintenance clearance. */ readonly limit: number;
}

/** @param p - Measured envelope controls. @param b - One continuous loft.
 * @returns Inward constraints from every integer curtain station. Each rounded
 * corner uses the coarsest occupied silhouette. Finer convex chords remain
 * outside that polygon. Reserve the full possible atrium indentation even
 * where the ellipse covers only a portion of the front. */
function constraints(p: Skyscrapers, b: Block) {
  const result: Plane[] = [];
  const count = Math.ceil(4 * p.roundness);
  for (let f = b.first; f <= b.end; f++) {
    const { point } = b.plate(f);
    for (let side = 0; side < 4; side++)
      for (let j = 0; j <= count; j++) {
        const a = point(side, j === 0 ? 0 : 1 + (j - 1) / count, 0, false);
        const c = point(side, 1 + j / count, 0, false);
        const dx = c[0] - a[0],
          dz = c[2] - a[2],
          length = Math.hypot(dx, dz);
        // A clockwise run starting at the left of the front has outward
        // normal (-dz,dx). Intersecting these half-spaces also excludes any
        // atrium concavity and leaves a stable chart for the vertical stair.
        const x = -dz / length,
          z = dx / length;
        result.push({ x, z, limit: x * (a[0] - b.s.x) + z * (a[2] - b.s.z) - 0.38 - b.recess });
      }
  }
  return result;
}

/** @param height - Clear structural interval in metres. @param bands - Requested levels.
 * @returns Usable storey count and pitch. Divide exceptionally tall bands
 * into mezzanines. Suppress nominal window rows under a low inclined roof
 * when they cannot supply standing clearance above a finished floor. */
function schedule(height: number, bands: number) {
  const floors = Math.max(Math.ceil(height / 7), Math.min(bands, Math.floor(height / 2.39)));
  if (floors < 1 || height / floors < 2.39)
    throw RangeError("No standing height in tower transfer");
  return { floors, rise: height / floors };
}

/** @param planes - Common inset of all rings within a block.
 * @param axis - Signed lateral location of the common stair.
 * @param minimum - Half-depth needed to walk round the aperture.
 * @returns Fitted room boundaries relative to the stair. At each depth the
 * tightest left and right inequalities give the widest allowable rectangle.
 * The bounded sweep includes the minimum feasible landing and sacrifices
 * at most one 1/48 depth interval to avoid quadratic line intersections. */
function fit(planes: readonly Plane[], axis: number, minimum: number) {
  let best = { left: 0, right: 0, depth: 0 },
    area = 0;
  for (let k = 0; k <= 48; k++) {
    const depth = minimum + ((60 - minimum) * k) / 48;
    let left = Infinity,
      right = Infinity;
    for (const a of planes) {
      const space = a.limit - a.x * axis - Math.abs(a.z) * depth;
      if (space < 0) {
        left = 0;
        break;
      }
      if (a.x > 1e-8) right = Math.min(right, space / a.x);
      if (a.x < -1e-8) left = Math.min(left, -space / a.x);
    }
    if (Math.min(left, right) < 3.45 - 1e-6) break;
    if (depth * (left + right) > area) {
      best = { left, right, depth };
      area = depth * (left + right);
    }
  }
  if (!area) throw RangeError("Tower has no clear circulation around the stair");
  return best;
}

/** @param p - Controls after range admission. @param s - Installed shaft.
 * @param lobbyRise - Finished retail pitch. @param signal - Worker cancellation.
 * @returns One fixed vertical opening and individually fitted transfer blocks.
 * The next block starts under its predecessor's lowest eave. Thus identical
 * floor and ceiling datums close the tower even with repeated roof cuts. */
function shaftPlan(p: Skyscrapers, s: Shaft, lobbyRise: number, signal?: AbortSignal) {
  const tiers = Array.from({ length: s.tiers }, (_, k) => {
    signal?.throwIfAborted();
    const b = block(p, s, k);
    const bottom = b.bottom - b.overlap,
      top = b.top - Math.abs(b.fall) * (b.top - b.bottom);
    return {
      b,
      bottom,
      top,
      ...schedule(top - bottom, b.end - b.first),
      planes: constraints(p, b),
    };
  });
  const well = fitWell(Math.max(lobbyRise, ...tiers.map((t) => t.rise)), 12, 2.52);
  const depth = well.length / 2 + 1.66;
  let low = -Infinity,
    high = Infinity;
  // Solve the stair translation once. A separately centred core per stage
  // would put the next landing over a solid deck at an asymmetric setback.
  for (const { planes } of tiers)
    for (const a of planes) {
      const slack = a.limit - 3.45 * Math.abs(a.x) - depth * Math.abs(a.z);
      if (a.x > 1e-8) high = Math.min(high, slack / a.x);
      else if (a.x < -1e-8) low = Math.max(low, slack / a.x);
      else if (slack < 0) throw RangeError("Tower depth cannot clear a stair");
    }
  if (low > high) throw RangeError("No common stair through the tower setbacks");
  const axis = (low + high) / 2;
  const stages = tiers.map(({ planes, ...tier }) => ({ ...tier, ...fit(planes, axis, depth) }));
  return { s, x: s.x + axis, z: s.z, well, stages };
}

/** @param p - Decoded survey. @param signal - Worker-owned cancellation.
 * @returns Shared podium levels and independent shafts with no geometry allocated. */
export function towerPlan(p: Skyscrapers, signal?: AbortSignal) {
  const base = site(p),
    lobby = schedule(base.height - 0.54, Math.min(p.lobby, Math.floor(base.height / 3)));
  const shafts = base.shafts.map((s) => shaftPlan(p, s, lobby.rise, signal));
  return { base, lobby, shafts };
}

/** One fitted core used by the podium and all the levels it serves. */
export type TowerPlan = ReturnType<typeof towerPlan>["shafts"][number];
