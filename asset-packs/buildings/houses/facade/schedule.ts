import { houseCourse } from "../../courses";
import { partitionStops } from "../interior/plan";
import type { House } from "../parameters";

/** Signed wall-local u increases to the right of an outside observer. */
export type Side = "front" | "right" | "back" | "left";

/** Opening measured from the centre of its wall (u) and the walking floor (y), in metres. */
export interface Opening {
  /** Only an entrance has no spandrel below the cut. */
  readonly door: boolean;
  /** Start in wall-local u, not including adjacent solid stock. */
  readonly lo: number;
  /** End in wall-local u, not including adjacent solid stock. */
  readonly hi: number;
  /** Bottom above the walking floor; zero at an entrance. */
  readonly sill: number;
  /** Top above the same walking floor. */
  readonly head: number;
}

/** A free wall interval carrying an evenly spaced sequence of rough glazing cuts. */
export interface WindowRun {
  /** First station in metres; from here the first centre is half a bay away. */
  readonly lo: number;
  /** Last station in metres; from here the last centre is half a bay away. */
  readonly hi: number;
  /** Count of equal, non-overlapping bays across the interval. */
  readonly count: number;
  /** Horizontal opening width in metres, not including frame external trim. */
  readonly width: number;
}

/** Measured structural span after corner ownership and wing contact. */
export interface WallSpan {
  /** Structural half span in metres. */
  readonly half: number;
  /** Start of the exposed opening run, in wall-local u. */
  readonly start: number;
  /** End of the exposed opening run, in wall-local u. */
  readonly end: number;
  /** True when the whole house warrants broader repeated bays. */
  readonly compact: boolean;
  /** True when this high upper storey uses picture windows. */
  readonly highRise: boolean;
}

/** Wall thickness shared by the main front/rear stock and the flanking contact. */
export const wallThickness = 0.24;

/** Opening jamb plus handle/casing reserve, before a deployed leaf adds its width. */
const casing = 0.12;

/**
 * @param p - Admitted residential dimensions and style.
 * @param side - Outward plane before the house is rotated into the world.
 * @param floor - Zero-based storey used to exclude attached stock on the ground floor.
 * @returns The span independent of the Draft, LOD and world coordinates.
 */
export function wallSpan(p: House, side: Side, floor: number): WallSpan {
  const flank = side === "right" || side === "left";
  const half = flank ? p.depth / 2 - wallThickness : p.width / 2;
  const wing = floor === 0 && side === p.annexSide && p.annex !== "none";
  const rear = p.depth * (0.5 - p.annexDepth);
  // A wing contacts the front end of one flank. Its sign differs because
  // the right wall's u points down -Z and the left wall's along +Z.
  const start = wing && side === "right" ? Math.max(-half, -rear) : -half;
  const end = wing && side === "left" ? Math.min(half, rear) : half;
  const wallLength = 2 * (p.width + p.depth) * p.floors;
  return {
    half,
    start,
    end,
    // Around 45 normal bays share the same building's fabrication budget.
    compact: wallLength > 140,
    // Preserve fully readable street-level apertures even on large blocks.
    highRise: floor > 0 && (p.floors >= 6 || wallLength > 240),
  };
}

/**
 * @param p - Admitted house dimensions and door/room controls.
 * @param side - Only the public front has this physical threshold.
 * @param floor - Zero-based storey, not a proxy LOD index.
 * @returns The exact rough cut and no-window interval, if the front has a threshold here.
 */
export function threshold(p: House, side: Side, floor: number) {
  if (side !== "front" || (floor !== 0 && !(floor === 1 && p.balcony > 0))) return;
  const radius = p.doorWidth / 2;
  const opening: Opening = { lo: -radius, hi: radius, sill: 0, head: 2.25, door: true };
  // When rooms are built the leaf folds onto the positive pier, so that
  // jamb needs the whole door-width in addition to the shared casing.
  const clear = [-radius - casing, radius + (p.interior ? p.doorWidth : 0) + casing] as const;
  return { opening, clear };
}

/** Geometry-free result consumed by both native wall fabrication and the prototype. */
interface Schedule {
  /** Does not contribute a window even when the door is closed. */
  readonly entry: ReturnType<typeof threshold>;
  /** One record per disjoint span wide enough to carry a window. */
  readonly runs: readonly WindowRun[];
  /** Rough window sill height above the walking level, in metres. */
  readonly sill: number;
  /** Rough window head height above the walking level, in metres. */
  readonly head: number;
}

/**
 * @param p - Admitted dimensions and room plan; no tessellation is performed.
 * @param side - Wall plane in the provider's native frame.
 * @param floor - Zero-based storey.
 * @param span - Shared structural survey, optionally already owned by a native Wall.
 * @returns Lossless run chart, including real closed/non-glazed door space.
 */
export function apertureRuns(
  p: House,
  side: Side,
  floor: number,
  span = wallSpan(p, side, floor),
): Schedule {
  const entry = threshold(p, side, floor);
  // Interior stops use world-X/Z within the local house; rear/right u
  // points along the negative axis. Do not build a room plan for shell stock.
  const flip = side === "back" || side === "right";
  const stops = p.interior
    ? partitionStops(p, side).map(([a, b]) => (flip ? ([-b, -a] as const) : ([a, b] as const)))
    : [];
  if (entry) stops.push(entry.clear);
  const runs: WindowRun[] = [];
  const { sill, head, pitch, fraction } = houseCourse(p, span.compact);
  /** @param lo - Free run start in metres. @param hi - Free run end in metres. */
  function fill(lo: number, hi: number): void {
    const run = hi - lo;
    // Keep both 0.26 m reveals around the minimum 0.70 m casement.
    if (run < 1.22) return;
    const count = span.highRise ? Math.ceil(run / 8) : Math.max(1, Math.round(run / pitch));
    const step = run / count;
    const width = Math.min(step - 0.52, Math.max(0.7, step * fraction));
    runs.push({ lo, hi, count, width });
  }
  // Start 0.2 m inside each corner. Taking the max of occupied stops
  // merges nested intervals instead of filling a fictitious small pier.
  let cursor = span.start + 0.2;
  for (const [a, b] of stops.sort(([a], [b]) => a - b)) {
    fill(cursor, Math.min(span.end - 0.2, a));
    cursor = Math.max(cursor, b);
  }
  fill(cursor, span.end - 0.2);
  return { entry, runs, sill, head };
}

/**
 * @param wall - Wall and its already measured physical span at a single storey.
 * @returns Original wall cuts, sorted left to right for piers, sashes and trim.
 */
export function openings(wall: WallSpan & { p: House; side: Side; floor: number }): Opening[] {
  const { entry, runs, sill, head } = apertureRuns(wall.p, wall.side, wall.floor, wall);
  const out: Opening[] = entry ? [entry.opening] : [];
  for (const { lo, hi, count, width } of runs) {
    const step = (hi - lo) / count;
    for (let i = 0; i < count; i++) {
      const u = lo + (i + 0.5) * step;
      out.push({ lo: u - width / 2, hi: u + width / 2, sill, head, door: false });
    }
  }
  return out.sort((a, b) => a.lo - b.lo);
}
