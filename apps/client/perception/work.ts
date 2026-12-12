/**
 * Per-realm work, not sensor state. A count of worker processes or scheduled
 * frames cannot distinguish a retained idle index from an active sight query.
 * In particular count a traced ray even if its caller cancels before delivery.
 * There are no poses, identifiers, hit kinds or mutable scene references here.
 */
const totals = { snapshot: 0, pack: 0, install: 0, batch: 0, release: 0, capture: 0, ray: 0 };
const key = "scenurgy.optics.work";
let queued = false;

/** Publish at most one cloned numeric record per uninterrupted work slice.
 * Unlike a per-ray mark, this never retains an unbounded list of samples. */
function publish(): void {
  queued = false;
  try {
    performance.clearMarks(key);
    performance.mark(key, { detail: totals });
  } catch {
    // User Timing can be unavailable or disabled; it is never optical authority.
  }
}

/** @param boundary - Actual call boundary, independent of later success or delivery.
 * A synchronous group of casts shares one microtask; idle frames call nothing. */
export function countOpticalWork(boundary: keyof typeof totals): void {
  totals[boundary]++;
  if (!queued) {
    queued = true;
    queueMicrotask(publish);
  }
}
