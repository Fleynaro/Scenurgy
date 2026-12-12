import type { SiteRequest } from "./model";

/** @param r - Physical survey size and maximum relief.
 * @returns Quadratic cost per squared station, measured in sqrt(m).
 * The square root makes a compact quartic falloff when squared back to
 * metres. A tall bank shapes a wider reach than a trickle; a fine survey
 * adds samples to a physical shoulder, not more vertical one-cell walls. */
export function curvature(r: SiteRequest): number {
  const reach = Math.max(3.4, (0.56 * r.relief) / r.cellSize);
  return Math.sqrt(0.38 * r.relief + Math.min(0.07, r.cellSize * 0.032)) / (reach * reach);
}

/** @param base - Dry elevation before this addition. @param lift - Residual
 * bank contribution. @param relief - Authored upper bound.
 * @returns Smooth uplift that cannot clip an existing summit into a plateau. */
export function raisedGround(base: number, lift: number, relief: number): number {
  return lift > 0 && relief > 0
    ? Math.min(relief, base + Math.min(relief, lift) * (1 - base / relief))
    : base;
}

/** @param stage - Absolute dry freeboard of the near bank.
 * @param distance - Lateral distance from the measured signed lane, in stations.
 * @param loss - Squared-distance cost fixed by the same original request.
 * @returns Closed form for an exterior cross-section. The first free land
 * ring is distance zero, as in the retained square's two-axis envelope. */
export function lateralLift(stage: number, distance: number, loss: number): number {
  const d = Math.max(0, distance - 1);
  const a = Math.max(0, Math.sqrt(stage) - loss * d * d);
  return a * a;
}

/** Find max_i (source[i] - loss * distance(i,j)^2) for all grid points j.
 * Each tap competes along a row and then a column. A more distant high
 * headwater can dominate a low bend; adding their heights would invent
 * spires at confluences. No neighbourhood search or per-point sort.
 * @param field - Input sqrt(m) sources. Overwritten by the two-pass result.
 * @param n - Number of samples on either side. @param loss - Positive cost. */
export function spreadBanks(field: Float64Array, n: number, loss: number): void {
  const sites = new Int32Array(n),
    start = new Float64Array(n),
    source = new Float64Array(n);
  const sweep = (offset: number, stride: number) => {
    // Retain the upper envelope of the parallel downward parabolas. A newer
    // source wins from the intersection rightwards. If that point precedes
    // its predecessor's winning interval, the predecessor can never win.
    let top = -1;
    for (let x = 0; x < n; x++) {
      const h = Number(field[offset + stride * x]);
      if (!(h > 0)) continue;
      source[x] = h;
      let edge = -Infinity;
      while (top >= 0) {
        const q = Number(sites[top]);
        edge = 0.5 * (x + q + (Number(source[q]) - h) / (loss * (x - q)));
        if (edge > Number(start[top])) break;
        top--;
      }
      top++;
      sites[top] = x;
      start[top] = top ? edge : -Infinity;
    }
    if (top < 0) return;
    let best = 0;
    for (let x = 0; x < n; x++) {
      while (best < top && Number(start[best + 1]) <= x) best++;
      const q = Number(sites[best]),
        d = x - q;
      field[offset + stride * x] = Math.max(0, Number(source[q]) - loss * d * d);
    }
  };
  for (let row = 0; row < n; row++) sweep(row * n, 1);
  for (let col = 0; col < n; col++) sweep(col, n);
}
