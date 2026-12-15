import type { Bounds, Context, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { cells, type District } from "./district";
import { collectorWidth } from "./interchange";
import { address, corners, distance, interpolate, occupies, offset, within } from "./metric";
import type { streets } from "./network";

type Plan = ReturnType<typeof streets>;
/** A parcel on a specific street, in metres. Reserve the whole verge as well
 * as the building. This keeps the entrance and furniture independent of LOD. */
export interface Parcel {
  readonly id: string;
  readonly source: string;
  readonly context: Context;
  readonly yaw: number;
  readonly at: XZ;
  readonly width: number;
  readonly depth: number;
  readonly verge: number;
  /** Full at-grade carriageway and both sidewalks. Zero is a pedestrian court. */
  readonly roadWidth: number;
  /** Position in the full, uncut row, including skipped and vacant parcels. */
  readonly station: number;
  readonly count: number;
  /** Opposite fronts inherit the same corridor and block station. */
  readonly corridor: string;
  readonly block: number;
  /** Surveyed street apron. The building itself keeps its narrower plot. */
  readonly pavingWidth: number;
  readonly kerbReach: number;
  readonly centerScore: number;
  readonly density: number;
  readonly bounds: Bounds;
  readonly village: boolean;
  /** Secondary entrance along a mews, never a driveway onto a raised ramp. */
  readonly court: boolean;
  /** A near roadway can reduce useful height without reducing floor coverage. */
  readonly exposed: boolean;
}
type Quad = readonly [XZ, XZ, XZ, XZ];

/** @param a - Street start. @param b - Street end.
 * @param p - Probe. @returns Signed perpendicular distance, positive inside. */
function side(a: XZ, b: XZ, p: XZ) {
  return ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / distance(a, b);
}

/** @param plan - Locally expanded streets including hand-drawn alignments.
 * @param input - Required reservations, context and page of interest.
 * @param surface - Graded land and channel banks.
 * @returns An owner-independent fit predicate. It excludes real road ribbons,
 * not the diagonal street's whole AABB or the flyover's bounding rectangle. */
function clearance(plan: Plan, input: PageInput, surface: Surface) {
  const roadIndex = spatialIndex(plan.paved.map(({ run }) => ({ bounds: run.bounds, value: run })));
  return (d: District, q: Quad, loop: readonly XZ[], bounds: Bounds, kerb = 0) => {
    if (input.reservations.some((r) => touches(r.bounds, bounds))) return false;
    if (
      roadIndex(bounds).some((run) => {
        if (!occupies(loop, run)) return false;
        // Only a flush kerb may touch the outer sidewalk. The ordinary frontage
        // already passed full clearance with a 40 cm buffer. Keep the margin
        // at bends, ramps, wet decks and every non-collinear crossing street.
        return (
          !kerb ||
          Math.abs(run.radius - kerb / 2 - 0.12) > 1e-6 ||
          Math.abs(side(q[0], q[1], run.a)) > 1e-6 ||
          Math.abs(side(q[0], q[1], run.b)) > 1e-6
        );
      })
    )
      return false;
    if (surface.bearing) {
      const support = surface.bearing(loop);
      if (!support || support.min < 4.95 || support.max > 5.05) return false;
    }
    for (const town of plan.towns) {
      if (town === d) break;
      if (touches(boundsOf(town.zone.points), bounds)) return false;
    }
    // Bisecting the opposing edges partitions even a skewed block. Requiring
    // every footprint corner to satisfy all four half-planes is sufficient
    // for disjoint neighbours; no page-order collision resolution is needed.
    return loop.every((p, i) => {
      const next = loop[(i + 1) % 4] ?? p;
      return (
        q.every((a, k) => side(a, q[(k + 1) % 4] ?? a, p) >= 0.22) &&
        within(d.zone.points, p, next, 0.05) &&
        Math.abs(surface.groundAt(p) - 5) < 0.07
      );
    });
  };
}

/**
 * @param plan - Retained runs, rejected or displaced roads have no frontage.
 * @param input - Canonical addresses and local interest.
 * @param surface - Continuous ground and water.
 * @returns Parcels straddling or owned by this page. No remote mesh work.
 */
export function frontages(plan: Plan, input: PageInput, surface: Surface): Parcel[] {
  const cols = new Map(plan.kept.map((r) => [r.id, r.width]));
  const clear = clearance(plan, input, surface);
  const lots: Parcel[] = [];
  const demand = expand(input.bounds, 10);
  for (const d of plan.towns) {
    const source = d.zone.id;
    const village = d.pitch < 60;
    const edge = (i: number, j: number, h: boolean) => {
      // The lower street has eight real connecting sockets; only its six
      // at-grade approaches and through section can serve walkers. An upper
      // bridge or slip road is never a frontage, even if it passes nearby.
      if (d.crossing) {
        if (!h && i === 0 && Math.abs(j + 0.5) < 2) return collectorWidth;
        if (h && Math.abs(j) === 1 && Math.abs(i + 0.5) < 1) return collectorWidth;
      }
      return cols.get(address(source, "edge", i, j, h ? "east" : "north")) ?? 0;
    };
    cells(d, input.bounds, 24, (i, j) => {
      const a = d.at(i, j),
        b = d.at(i + 1, j),
        c = d.at(i + 1, j + 1),
        e = d.at(i, j + 1);
      if (!touches(boundsOf([a, b, c, e]), demand)) return;
      const south = edge(i, j, true),
        east = edge(i + 1, j, false),
        north = edge(i, j + 1, true),
        west = edge(i, j, false);
      // The interchange owns the missing central ground collector; the
      // overpass is never counted as a driveway. Its slip lanes still carve
      // out buildable wedges through the ordinary ribbon-clearance test.
      const axial = !!d.crossing && Math.abs(i + 0.5) < 1 && Math.abs(j + 0.5) < 2;
      const ns = Number(!!south) + Number(!!north),
        ew = Number(!!east) + Number(!!west);
      const northSouth =
        !axial &&
        (ns > ew ||
          (ns === ew && dice(input.map.seed, address(source, "orientation", i, j)) > 0.5));
      // A narrow hamlet block is one row of homes with rear yards. Splitting
      // it equally would make both nominal rows too shallow to inhabit.
      const compact = d.pitch < 45;
      const first =
        !compact ||
        !(northSouth ? north : east) ||
        (!!(northSouth ? south : west) && dice(input.map.seed, address(source, "row", i, j)) < 0.5);
      function row(axis: string, roadWidth: number, u: XZ, v: XZ, w: XZ, t: XZ) {
        const court = !roadWidth;
        if (court && (village || !(ns + ew))) return;
        const backLeft = compact ? t : interpolate(u, t, 0.5),
          backRight = compact ? w : interpolate(v, w, 0.5);
        const q: Quad = [u, v, backRight, backLeft];
        const len = distance(u, v);
        const yaw = Math.atan2(v.z - u.z, u.x - v.x);
        const endClearance = village ? 5.2 : 7.3;
        const useful = len - 2 * endClearance;
        const count = Math.max(
          1,
          compact ? Math.floor(useful / 18) : Math.round(useful / (village ? 21 : 32)),
        );
        const spacing = useful / count;
        const verge = village ? 3.5 : court ? 5.2 : 4.1;
        // Extra separation for a secondary pedestrian court. Its footway
        // lies on the back of the block and has lateral access; adjacency to
        // a motorway never creates a false at-grade access point.
        const kerb = court ? 8.8 : roadWidth / 2 + 0.4;
        for (let k = 0; k < count; k++) {
          const id = address(source, "parcel", i, j, axis, k);
          const start = interpolate(u, v, (endClearance + spacing * (k + 0.5)) / len);
          const front = offset(start, yaw, 0, -kerb);
          const context = input.contextAt(front),
            density = context.density ?? d.density;
          if (
            density <= 0 ||
            dice(input.map.seed, id + ":occupation") > Math.min(1, density * 1.19)
          )
            continue;
          const centerScore = Math.max(0, 1 - distance(front, d.center) / d.radius);
          // A skew or a nearby ramp can take only the back corners of a
          // plot. Try narrower and shallower contracts before leaving a gap.
          const depthLimit = Math.min(
            37,
            side(backRight, backLeft, front) - verge - (compact ? 5 : 0.6),
          );
          for (const [trim, shrink] of [
            [0, 0],
            [3, 2],
            [8, 4],
            [5, 9],
            [11, 12],
            [15, 16],
          ] as const) {
            const width = Math.floor(spacing - 1.1 - trim),
              depth = Math.floor(depthLimit - shrink);
            if (width < 12 || depth < 12) continue;
            const at = offset(front, yaw, 0, -verge - depth / 2);
            const center = offset(front, yaw, 0, -(verge + depth) / 2);
            const loop = corners(center, yaw, width, verge + depth),
              bounds = boundsOf(loop);
            if (!touches(bounds, demand)) continue;
            if (surface.wetDistance(center) < Math.hypot(width, depth + verge) * 0.5 + 11) continue;
            if (!clear(d, q, loop, bounds)) continue;
            let pavingWidth = width,
              kerbReach = 0,
              retained = bounds;
            if (!village && context.era !== "medieval") {
              // First try the whole frontage: equal station pitch gives
              // adjacent flagstones an identical shared seam. At a skewed
              // or constrained corner settle for the narrower plot instead.
              const reach = court ? 0 : 0.4;
              for (const size of [spacing, width]) {
                const edgeLoop = corners(
                  offset(center, yaw, 0, reach / 2),
                  yaw,
                  size,
                  verge + depth + reach,
                );
                const edgeBounds = boundsOf(edgeLoop);
                if (!clear(d, q, edgeLoop, edgeBounds, roadWidth)) continue;
                pavingWidth = size;
                kerbReach = reach;
                retained = edgeBounds;
                break;
              }
            }
            lots.push({
              id,
              source,
              context,
              at,
              yaw,
              density,
              centerScore,
              width,
              depth,
              verge,
              roadWidth,
              station: k,
              count,
              corridor: northSouth
                ? address(source, "row", "east", j + Number(axis === "n"))
                : address(source, "row", "north", i + Number(axis === "e")),
              block: northSouth ? i : j,
              bounds: retained,
              pavingWidth,
              kerbReach,
              village,
              court,
              exposed: axial && Math.abs(j + 0.5) < 1,
            });
            break;
          }
        }
      }
      if (northSouth) {
        if (first) row("s", south, a, b, c, e);
        if (!compact || !first) row("n", north, c, e, a, b);
      } else {
        if (first) row("w", west, e, a, b, c);
        if (!compact || !first) row("e", east, b, c, e, a);
      }
    });
  }
  return lots;
}
