import type { Area, Bounds, Issue, VectorMap } from "../contracts";
import { boundsOf, LIMITS, pointInPolygon } from "../core/index";
import { touches } from "../core/spatial";
import { cuts, PITCH } from "./fields";

// Smaller than input quantization, larger than floating point noise when a
// long surveyed edge crosses a lattice knot at the far end of the map.
const EPSILON = 1e-8;

/** Look for one strictly interior sample, not just a boundary contact.
 * A horizontal notch can lie directly on the scanline. Exclude every such
 * edge and isolated tangency before accepting the first interior knot. */
function hasInteriorSample(f: Area, axis: "x" | "z", row: number): boolean {
  const other = axis === "x" ? "z" : "x";
  const hits: number[] = [],
    shore: [number, number][] = [];
  let a = f.points.at(-1);
  if (!a) return false;
  for (const b of f.points) {
    const u = a[axis],
      v = b[axis],
      x = a[other],
      y = b[other];
    if (u > row !== v > row) hits.push(x + ((row - u) * (y - x)) / (v - u));
    if (u === row) shore.push(v === row ? [Math.min(x, y), Math.max(x, y)] : [x, x]);
    a = b;
  }
  hits.sort((a, b) => a - b);
  shore.sort((a, b) => a[0] - b[0]);
  let j = 0;
  for (let i = 1; i < hits.length; i += 2) {
    const left = Number(hits[i - 1]),
      right = Number(hits[i]);
    let candidate = PITCH * (1 + Math.floor((left + EPSILON) / PITCH));
    while (j < shore.length) {
      const block = shore[j];
      if (!block || block[0] > candidate + EPSILON) break;
      if (block[1] >= candidate - EPSILON)
        candidate = PITCH * (1 + Math.floor((block[1] + EPSILON) / PITCH));
      j++;
    }
    if (candidate < right - EPSILON) return true;
  }
  return false;
}

/** A diagonal basin can have an enormous bounding box. Only report a
 * diagnostic on pages actually crossed by it, never on unrelated pages
 * inside that broad-phase rectangle or touching an outer corner. */
function crosses(f: Area, page: Bounds): boolean {
  let a = f.points.at(-1);
  for (const b of f.points) {
    if (a && cuts(a, b, page, -EPSILON)) return true;
    a = b;
  }
  return pointInPolygon(
    { x: (page.min.x + page.max.x) / 2, z: (page.min.z + page.max.z) / 2 },
    f.points,
  );
}

/** Detect a whole pond or explicit landform that would otherwise vanish at the common pitch.
 * This is a witness on the author's actual polygon, independent of whether
 * a different lake or river already wets the page. Never scan the area of
 * a huge region. A thin outline that exhausts the survey is not proof of
 * impossibility: distinguish budget from a completed negative search. */
export function unresolvedBasins(map: VectorMap, page: Bounds, signal?: AbortSignal): Issue[] {
  const issues: Issue[] = [];
  for (const f of map.features) {
    if ((f.role !== "lake" && f.role !== "sea" && f.role !== "land") || f.id.startsWith("~auto:"))
      continue;
    const bounds = boundsOf(f.points);
    if (!touches(bounds, page) || !crosses(f, page)) continue;
    // A tiny landmark can vanish just as a narrow pond does. A standalone
    // land ring outside all seas requests no physical change: no warning.
    if (
      f.role === "land" &&
      !map.features.some(
        (s) => s.role === "sea" && touches(boundsOf(s.points), bounds) && crosses(s, bounds),
      )
    )
      continue;
    signal?.throwIfAborted();
    const { min, max } = bounds;
    const axis = max.x - min.x < max.z - min.z ? "x" : "z";
    const first = Math.floor(min[axis] / PITCH) + 1,
      last = Math.ceil(max[axis] / PITCH) - 1;
    const count = last - first + 1,
      trials = Math.min(count, LIMITS.candidates);
    let found = false;
    for (let i = 0; i < trials; i++) {
      // Visit the middle early, then spread remaining checks across the
      // whole span. Small ponds inspect every possible row exactly once.
      const step = (i + Math.floor(trials / 2)) % trials;
      const row = first + Math.round((step * (count - 1)) / Math.max(1, trials - 1));
      if (hasInteriorSample(f, axis, row * PITCH)) {
        found = true;
        break;
      }
    }
    if (!found) {
      const exhaustive = count <= trials;
      issues.push({
        source: f.id,
        bounds,
        code: exhaustive ? "unsupported" : "budget",
        message: exhaustive
          ? "No strictly interior 4m terrain sample in this " +
            f.role +
            "; enlarge or reposition the polygon."
          : "Could not verify an interior 4m terrain sample in the " +
            f.role +
            " survey budget; widen the polygon.",
      });
    }
  }
  return issues;
}
