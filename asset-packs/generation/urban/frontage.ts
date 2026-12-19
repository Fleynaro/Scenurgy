import { surveyWorkyardCorner, type WorkyardBank, type WorkyardCorner } from "./corner-workyards";
import { blockFace } from "./block-face";
import { inferDistrict, type SoftDistrict } from "./soft-district";
import { gateRise } from "./village-gates";
import { promenades } from "./promenade";
import { parkWalks } from "./park-walk";
import type { ParkRoomPlan } from "./park-rooms";
import { boulevardFootLinks } from "./boulevard-foot/plan";
import { signedFitnessGrounds, type FitnessLease } from "./sports/fitness-siting";
import { reachesSidewalk, servicedBy, type CourtGate } from "./court-access";
import type { RoadPiece } from "./types";
import { hillFronts } from "./hill";
import type { TownGrain } from "../core/town-grain";
import { ruralBearing } from "./medieval-rural-stock";
import { guildFronts } from "./guild";
import { openUse } from "./garden";
import { balanceCourtFoci } from "./court-focus";
import { connectWalk, type WalkLink } from "./club";
import { riverside, type Embankment } from "./riverside";
import { linkFronts, waysides } from "./wayside";
import { estateGardens } from "./estate-garden";
import { ribbon } from "./ribbon";
import { vacantRibbonPockets } from "./ribbon-pocket";
import type { Bounds, Context, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon } from "../core";
import { expand, spatialIndex, touches } from "../core/spatial";
import { surveyBench, type Bench } from "./terrace";
import { panelTerrace } from "./panel-terrace";
import { houseDepth } from "./homestead";
import { pavementRise } from "./forecourt";
import { cells, type District } from "./district";
import { collectorWidth } from "./interchange";
import { address, corners, cut, distance, interpolate, occupies, offset } from "./metric";
import { clearWalk, type Slot } from "./pockets";
import type { streets } from "./network";
import { streetJunctionFootprint } from "./projection";

type Plan = ReturnType<typeof streets>;
/** A parcel on a specific street, in metres. Reserve the whole verge as well
 * as the building. This keeps the entrance and furniture independent of LOD. */
export interface Parcel {
  /** A separately fitted public sports ground, never a housing lot. */
  readonly fitness?: FitnessLease;
  /** Optional light-industry lease; never a fallback house or exhibition. */
  readonly industrialCorner?: true;
  /** A signed public-only walk reservation, not a buildable lot or motor gate. */
  readonly parkWalk?: { readonly slots: readonly Slot[]; readonly footprint: readonly Bounds[];
    readonly room?: ParkRoomPlan };
  /** Shared public verge, admitted only on a surviving native sidewalk. */
  readonly promenade?: {
    readonly start: boolean;
    readonly end: boolean;
    readonly gateStart?: true;
    readonly gateEnd?: true;
  };
  /** Exact, dry public ramp from a river walk to a surviving sidewalk. */
  readonly quayAccess?: Slot;
  /** Retained street for a potential service crossing. Not an approval. */
  readonly driveFront?: RoadPiece;
  /** Retained at-grade street alongside a complete residential apron.
   * The route is a survey, not proof that its facing sidewalk exists. */
  readonly panelPairFront?: RoadPiece;
  /** Optional deeper dry half-block behind a wide residential frontage.
   * The original plot stays default unless the complete estate is built. */
  readonly spaciousEstate?: { readonly at:XZ;readonly depth:number;readonly bounds:Bounds };
  /** Only present after a separate lease for the entire drive was admitted. */
  readonly courtAccess?: CourtGate;
  /** Weak prior from the same signed town graph, never an authored axis. */
  readonly townGrain?: TownGrain;
  /** Optional preference from the same uncut block, never an authored use. */
  readonly districtBias?: SoftDistrict;
  /** A civic walk can use this bank's measured retained sidewalk. */
  readonly estateFeeder?: true;
  /** Compact frontage on a through road cutting across the grid. */
  readonly linkHouse?: true;
  /** Unbuilt public land with one certified entrance, no building options. */
  readonly estateGarden?: true;
  /** An existing café on the same public walk as an approved beach link. */
  readonly guestAccess?: boolean;
  /** Surveyed joint between lower and upper shelves or a graded row lease. */
  readonly hill?: Slot[];
  readonly hillGroup?: string;
  /** Shared kerb approach to an adjacent public walk. */
  readonly recreation?: WalkLink;
  /** A surveyed public path from an actual dry bridge approach. */
  readonly bank?: Embankment;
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
  /** Surveyed physical courses only on opted-in residential grades. */
  readonly bench?: Bench;
  /** A level bar and its sloping, signed court; never reuse a detached bench. */
  readonly terraceCourt?: readonly Slot[];
  /** Infill opening onto an existing drawn street, never onto an upper deck. */
  readonly ribbon?: true;
  /** A skipped ribbon vacancy with two certified public sidewalk mouths. */
  readonly ribbonPocket?: true;
  /** Protected unbuilt land between low-density homes, not another house. */
  readonly green?: true;
  /** A private gate on its own plot; no adjoining through-walk dedication. */
  readonly isolatedWalk?: true;
  /** A planted return at the blind end of a graded garden row. */
  readonly gardenEnd?: -1 | 1;
  readonly kerbReach: number;
  /** At-grade connections to a side street, paid for by terminal plots only. */
  readonly returns: readonly Slot[];
  /** Within one station only: meet the neighbouring public through-walk.
   * A pedestrian repair on an occupied apron cannot confer new building rights. */
  readonly courtLink?: Slot & { readonly accessOnly?: true };
  /** Infill only: stitch two existing walks without granting another frontage or vehicle access. */
  readonly sharedWalkSeam?: Slot;
  /** Inferred duplicate activity focus. All surrounding public access is unchanged. */
  readonly quietCourtFocus?: true;
  readonly centerScore: number;
  /** Envelope weight at the entrance; the same mask also grades ground and tree density. */
  readonly urbanity: number;
  readonly density: number;
  readonly bounds: Bounds;
  /** Measured signed street edge for an accepted compact threshold. */
  readonly gateRise?: 0.08 | 0.23;
  readonly village: boolean;
  /** Secondary entrance along a mews, never a driveway onto a raised ramp. */
  readonly court: boolean;
  /** A near roadway can reduce useful height without reducing floor coverage. */
  readonly exposed: boolean;
}
type Quad = readonly [XZ, XZ, XZ, XZ];

/** Width/depth deductions in metres. Bounded extra trials only for a
 * dense, street-accessible row. All existing trims stay in their order. */
const ordinaryCuts = [[0, 0], [3, 2], [8, 4], [5, 9], [11, 12], [15, 16]] as const;
const perimeterCuts = [[0, 0], [0, 2], [0, 5], ...ordinaryCuts.slice(1)] as const;

/** @param a - Street start. @param b - Street end.
 * @param p - Probe. @returns Signed perpendicular distance, positive inside. */
function side(a: XZ, b: XZ, p: XZ) {
  return ((b.x - a.x) * (p.z - a.z) - (b.z - a.z) * (p.x - a.x)) / distance(a, b);
}

/** A plot edge may cross a native corner even if both endpoints are clear. */
function sectorOverlap(lot: readonly XZ[], sector: readonly XZ[]) {
  if (lot.some((p) => pointInPolygon(p, sector)) || sector.some((p) => pointInPolygon(p, lot)))
    return true;
  return lot.some((p, i) => sector.some((q, j) => {
    const a = lot[(i + lot.length - 1) % lot.length], b = sector[(j + sector.length - 1) % sector.length];
    return !!(a && b && cut(a, p, b, q));
  }));
}

/** @param plan - Locally expanded streets including hand-drawn alignments.
 * @param input - Required reservations, context and page of interest.
 * @param surface - Graded land and channel banks.
 * @returns An owner-independent fit predicate. It excludes real road ribbons,
 * not the diagonal street's whole AABB or the flyover's bounding rectangle. */
function clearance(plan: Plan, input: PageInput, surface: Surface) {
  const roadIndex = spatialIndex(plan.paved.map(({ run }) => ({ bounds: run.bounds, value: run })));
  // A wide six-lane junction cannot reserve only its individual link sweeps:
  // diagonal apron sectors between those links are part of the street, too.
  // The same exact sectors guard a bounded acute apron, even if its wider
  // approach has four rather than six lanes.
  const cornerIndex = spatialIndex(plan.pieces.flatMap((piece) => {
    if (piece.classId !== "junction" || !piece.route.links.some((l) => l.width >= 24) &&
        !piece.route.nodes.some((n) => n.setback !== undefined))
      return [];
    return streetJunctionFootprint(piece.route, input.contextAt(piece.at)).map((sector) => {
      const value = sector.map(([x, , z]) => offset(piece.at, piece.yaw, x, z));
      return { bounds: boundsOf(value), value };
    });
  }));
  return (d: District, q: Quad, loop: readonly XZ[], bounds: Bounds, kerb = 0, across = 0) => {
    if (!d.fringe.plot(loop, bounds) || cornerIndex(bounds).some((sector) => sectorOverlap(loop, sector))) return false;
    if (input.reservations.some((r) => touches(r.bounds, bounds))) return false;
    if (
      roadIndex(bounds).some((run) => {
        if (!occupies(loop, run)) return false;
        // A surveyed stair may meet a second, parallel road. Restrict
        // the extra exemption to its exact opposite collinear socket.
        if (
          across &&
          Math.abs(run.radius - across / 2 - 0.12) <= 1e-6 &&
          Math.abs(side(q[2], q[3], run.a)) <= 1e-6 &&
          Math.abs(side(q[2], q[3], run.b)) <= 1e-6
        )
          return false;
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
      if (!support) return false;
      if (support.min < 4.95 || support.max > 5.05) {
        if (
          !loop.some((p) => (surface.urbanReliefAt?.(p) ?? 0) > 0) ||
          support.max - support.min > 1.95
        )
          return false;
      }
    }
    for (const town of plan.towns) {
      if (town === d) break;
      if (touches(boundsOf(town.zone.points), bounds)) return false;
    }
    // Bisecting the opposing edges partitions even a skewed block. Requiring
    // every footprint corner to satisfy all four half-planes is sufficient
    // for disjoint neighbours; no page-order collision resolution is needed.
    return loop.every((p) => {
      return (
        q.every((a, k) => side(a, q[(k + 1) % 4] ?? a, p) >= 0.22) &&
        Math.abs(surface.groundAt(p) - 5 - (surface.urbanLiftAt?.(p) ?? 0)) < 0.095
      );
    });
  };
}

/** @param at - Surveyed midpoint of a plot's inner footway.
 * @param heading - Outward frontage normal. @param sideSign - End of the walk.
 * @param span - Admitted court width. @param edge - Actual side-road centreline.
 * @param kerb - Side street envelope including its native sidewalk.
 * @returns A trapezoidal return continuous along the entire skew kerb.
 * Clipping each end separately avoids a triangular gap or a road overlap. */
function meet(at: XZ, heading: number, sideSign: number, span: number, edge: Quad, kerb: number) {
  const start = (z: number) => offset(at, heading, (sideSign * span) / 2, z);
  const gap = (p: XZ) => side(edge[0], edge[1], p) - kerb / 2;
  const rate = gap(start(0)) - gap(offset(start(0), heading, sideSign, 0));
  if (rate < 0.85) return;
  const a = start(-clearWalk / 2),
    b = start(clearWalk / 2);
  const na = gap(a) / rate,
    nb = gap(b) / rate;
  const width = Math.max(na, nb);
  if (Math.min(na, nb) < 1 || width > 12) return;
  const loop = [a, offset(a, heading, sideSign * na, 0), offset(b, heading, sideSign * nb, 0), b];
  return { loop, at: offset(start(0), heading, (sideSign * width) / 2, 0), width, skew: nb - na };
}

/** @param lots - Ordered candidates from one court bank, not across streets.
 * @param start - Start of the current row. @param pitch - Signed station spacing.
 * @param input - Original zoning, seed and historic restrictions.
 * @param plan - Final trimmed road sockets. @param surface - Actual elevations.
 * @param available - Test the entire extension against the same vetoes as the site.
 *
 * A narrower garden or apartment frontage may leave a short, unbuilt end of its own station
 * between the entrance walk and the next sidewalk. Never infer permission
 * to cross a missing neighbour. The adjacent through-walk must reach the
 * boundary already, with a verified direct return to a retained street.
 * Early exits keep this independent of detail, render order or snow.
 */
function joinCourtWalks(
  lots: Parcel[],
  start: number,
  pitch: number,
  input: PageInput,
  plan: Plan,
  surface: Surface,
  available: (loop: readonly XZ[], bounds: Bounds) => boolean,
) {
  const bearing = (p: Parcel) => surface.groundAt(offset(p.at, p.yaw, 0, p.verge / 2));
  for (let i = start; i < lots.length; i++) {
    const p = lots[i];
    if (!p || p.returns.length || p.context.era === "medieval") continue;
    const homeSetback = (pitch - p.pavingWidth) / 2;
    const occupied = !openUse(p, input.map.seed);
    if (occupied && p.context.region !== "russia") continue;
    for (const side of [1, -1]) {
      // Station numbers advance along the negative local X axis.
      const j = i - side,
        next = j >= start ? lots[j] : undefined;
      if (
        !next ||
        next.station !== p.station - side ||
        next.verge !== p.verge
      )
        continue;
      const nextSetback = (pitch - next.pavingWidth) / 2;
      const shared = nextSetback > 1e-6;
      // The public passing strips end at their actual edges, not at the
      // cadastral boundary between them. A clipped terminal address can
      // contribute its own unused frontage, but never its yard or driveway.
      const width = homeSetback + nextSetback;
      if (nextSetback < -1e-6 || homeSetback < -1e-6 || width < 1 ||
          width > (shared ? 6 * clearWalk : 8)) continue;
      if (shared && (!occupied || !p.court || !next.court ||
          p.green || next.green || p.bench || next.bench || p.exposed || next.exposed ||
          p.driveFront || next.driveFront || p.isolatedWalk || next.isolatedWalk ||
          p.context.walkLeftDemand === 0 || p.context.walkRightDemand === 0 ||
          next.context.walkLeftDemand === 0 || next.context.walkRightDemand === 0)) continue;
      const exit = next.returns.find((r) => r.options[0]?.params?.side === side);
      if (!exit) continue;
      const at = offset(
        p.at,
        p.yaw,
        (side * (p.pavingWidth + width)) / 2,
        (p.depth + clearWalk) / 2,
      );
      const loop = corners(at, p.yaw, width, clearWalk);
      const extent = boundsOf(loop);
      if (!available(loop, extent)) continue;
      if (shared && input.landUseOverlap?.(loop, ["service", "industrial"])) continue;
      if (occupied && !reachesSidewalk(p, next, exit, loop, input, surface, plan)) continue;
      const y = surface.groundAt(at);
      if (
        Math.abs(bearing(p) - y) > 0.0001 ||
        Math.abs(bearing(next) - y) > 0.0001 ||
        Math.abs(surface.groundAt(exit.at) - y) > 0.0001 ||
        loop.some((c) => Math.abs(surface.groundAt(c) - y) > 0.03) ||
        surface.wetDistance(at) < 11 + Math.hypot(width, clearWalk) / 2 ||
        (surface.seaDistance?.(at) ?? Infinity) < 32 + Math.hypot(width, clearWalk) / 2
      )
        continue;
      lots[i] = {
        ...p,
        bounds: boundsOf([p.bounds.min, p.bounds.max, ...loop]),
        [shared ? "sharedWalkSeam" : "courtLink"]: {
          ...(!shared && occupied && { accessOnly: true as const }),
          id: p.id + (shared ? ":shared-walk-seam" : ":court-walk"),
          at,
          width,
          depth: clearWalk,
          options: [
            { classId: "public-paving", params: { width, depth: clearWalk, skew: 0, side } },
          ],
        },
      };
      break;
    }
  }
}

/**
 * @param plan - Retained runs, rejected or displaced roads have no frontage.
 * @param input - Canonical addresses and local interest.
 * @param surface - Continuous ground and water.
 * @returns Parcels straddling or owned by this page. No remote mesh work.
 */
export function frontages(plan: Plan, input: PageInput, surface: Surface, includeFitness = false,
  workyardCorner?: (trial: WorkyardCorner)=>void): Parcel[] {
  const cols = new Map(plan.kept.map((r) => [r.id, r.width]));
  const clear = clearance(plan, input, surface);
  const pedestrian = (occupied: readonly Parcel[]) => {
    const routes = occupied.concat(promenades(occupied, plan, input, surface, clear));
    const formed = routes.concat(parkWalks(routes, plan, input, surface));
    // Existing parks, boulevard stock and private rights are settled first.
    const retained=formed.concat(boulevardFootLinks(formed, plan, input, surface));
    // The native pass certifies sports geometry. The skyline and inherited
    // terrain surveys keep the established walk/park/house inventory.
    return includeFitness ? retained.concat(signedFitnessGrounds(retained,plan,input,surface,clear)) : retained;
  };
  const lots: Parcel[] = [],
    greens: Parcel[] = [];
  // Wild roots are sampled up to 20 m beyond a page, with a 12 m crown setback.
  // Probe one additional lot diameter before adjudicating an oblique
  // parcel. Otherwise the rendering owner's neighbour could shrink the
  // very same property because a back-garden conflict was just out of view.
  const links = linkFronts(plan.pieces, plan.towns, input);
  const halo = plan.fronts.size || links.size ? 64 : 32;
  const demand = expand(input.bounds, halo);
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
    cells(d, input.bounds, halo, (i, j) => {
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
      const bias = input.softDistricts && !axial
        ? inferDistrict(input,surface,d,i,j,[a,b,c,e],[south,east,north,west]) : undefined;
      const ns = Number(!!south) + Number(!!north),
        ew = Number(!!east) + Number(!!west);
      if (workyardCorner && !village && !axial && ns===1 && ew===1 &&
          input.landUseOverlap?.([a,b,c,e],["industrial"])) {
        const banks:readonly WorkyardBank[] = south ? [ ["s",south,a,b,c,e] ] : [ ["n",north,c,e,a,b] ];
        const lateral:WorkyardBank = west ? ["w",west,e,a,b,c] : ["e",east,b,c,e,a];
        const corner=surveyWorkyardCorner(source,i,j,[...banks,lateral],input,surface,
          (q,ring,bounds,width)=>clear(d,q,ring,bounds,width));
        if(corner)workyardCorner(corner);
      }
      const northSouth =
        !axial &&
        (ns > ew ||
          (ns === ew && ((ns === 2 && !village
            ? blockFace(input, [a,b,c,e], [south,east,north,west], d.density, d.center, bias)
            : undefined) ?? (dice(input.map.seed, address(source, "orientation", i, j)) > 0.5))));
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
        // A smaller frontage supports real detached plots instead of leaving
        // room for two office-size slabs on every suburban block.
        const residential =
          !village &&
          !court &&
          (d.density <= 0.53 || (surface.urbanityAt?.(interpolate(u, v, 0.5)) ?? 1) < 0.6);
        const count = Math.max(
          1,
          compact
            ? Math.floor(useful / 18)
            : Math.round(useful / (village ? 21 : residential ? 23 : 32)),
        );
        const spacing = useful / count;
        const verge = village ? 3.5 : court ? 5.2 : 4.1;
        // Extra separation for a secondary pedestrian court. Its footway
        // lies on the back of the block and has lateral access; adjacency to
        // a motorway never creates a false at-grade access point.
        const kerb = court ? 8.8 : roadWidth / 2 + 0.4;
        const firstLot = lots.length;
        for (let k = 0; k < count; k++) {
          const id = address(source, "parcel", i, j, axis, k);
          const start = interpolate(u, v, (endClearance + spacing * (k + 0.5)) / len);
          const front = offset(start, yaw, 0, -kerb);
          const context = input.contextAt(front),
            density = context.density ?? d.density;
          const urbanity = village ? 1 : (surface.urbanityAt?.(front) ?? 1);
          const outside = d.fringe.reach ? d.fringe.gap(front) / d.fringe.reach : 0;
          // Prefer occupied blocks along the last through street. Beyond it
          // the occupation rate eases down towards individual gardens.
          const occupied = d.fringe.reach
            ? (0.82 + 0.18 * urbanity) * (1 - 0.71 * outside * outside)
            : 0.41 + 0.59 * urbanity;
          // Low density here buys a garden, not an empty parcel between
          // every two buildings. Below neighbourhood densities the number
          // of occupied addresses still falls smoothly all the way to zero.
          const fill = residential ? Math.min(0.94, density * 1.84) : density * 1.19;
          if (density <= 0) continue;
          const centerScore = Math.max(0, 1 - distance(front, d.center) / d.radius);
          const core = context.centrality ?? centerScore;
          // A sparse detached district buys a garden. In the denser belt,
          // losing one lease in a two-door bank discards HALF the street.
          // Recover a share of those incidental vacancies, not the land
          // already set aside for a square, private road, ramp or garden.
          const builtUp = !village && !court && !residential && !axial &&
            outside <= 0 && urbanity >= 0.82 && core >= 0.2 && density > 0.53 &&
            context.region === "russia" && (context.era === undefined || context.era === "modern") &&
            (context.urbanDetail ?? 1) > 0 && (context.industry ?? 0) < 0.45;
          const base = Math.min(1, Math.max(fill, density * 1.19));
          const occupation = dice(input.map.seed, id + ":occupation");
          const recovery = builtUp
            ? Math.min(1, (density - 0.53) / 0.16) *
              (0.37 + core * 0.46 + (roadWidth >= collectorWidth ? 0.13 : 0))
            : 0;
          const reclaimed = occupation > base * occupied && recovery > 0;
          const legacyGreen = occupation > (base + (1 - base) * recovery) * occupied;
          // A drawn private pocket in a large city still uses the same
          // physically surveyed bank. Restore only the missed residential
          // allowance; never re-cut the bank, add pitches or borrow the road.
          const localHome = legacyGreen && !!input.quietDensityCovers && !village && !court &&
            !residential && !axial && outside === 0 && urbanity >= 0.85 && roadWidth <= collectorWidth &&
            context.density === density && density >= 0.32 && density <= 0.53 &&
            context.region === "russia" && (context.era === undefined || context.era === "modern") &&
            (context.industry ?? 0) < 0.45 && context.urbanDetail !== 0 &&
            context.landUse !== "industrial" && context.landUse !== "service" &&
            occupation <= Math.min(0.94, density * 1.84) * occupied;
          const green = legacyGreen && !localHome;
          const localPlot = localHome && ((ring: readonly XZ[]) =>
            input.quietDensityCovers?.(ring, density) === true && !input.protectedLand?.(ring) &&
              !input.landUseOverlap?.(ring, ["industrial", "service"]));
          // An empty address INSIDE a residential row is not wilderness.
          // Still submit it to the complete clearance, veto and grade tests.
          // In the sparse fringe preserve the natural vegetation instead.
          if (
            green &&
            (!residential ||
              density < 0.32 ||
              density > 0.53 ||
              urbanity < 0.85 ||
              outside > 0 ||
              context.era === "medieval" ||
              axial)
          )
            continue;
          // A skew or a nearby ramp can take only the back corners of a
          // plot. Try narrower and shallower contracts before leaving a gap.
          const availableDepth=side(backRight, backLeft, front)-verge-(compact?5:.6);
          const depthLimit=Math.min(37,availableDepth);
          // A skew back line can clip only the last metre of a wing.
          // For an urban street wall, try shortening that wing's depth
          // BEFORE amputating whole entrance bays along the pavement.
          // The next full quad check remains authoritative for every corner.
          for (const [trim, shrink] of builtUp ? perimeterCuts : ordinaryCuts) {
            const width = Math.floor(spacing - 1.1 - trim),
              depth = Math.floor(depthLimit - shrink);
            const wider = !trim && shrink > 0;
            if (width < 12 || depth < 12 || ((wider || reclaimed) && (width < 16 || depth < 17))) continue;
            const at = offset(front, yaw, 0, -verge - depth / 2);
            const center = offset(front, yaw, 0, -(verge + depth) / 2);
            const loop = corners(center, yaw, width, verge + depth),
              bounds = boundsOf(loop);
            // A cut through one end of the bank must not hide a verified
            // side exit on the other. Survey this one court completely,
            // then crop its finished reservations back to the normal halo.
            if (!court && !touches(bounds, demand)) continue;
            if (surface.wetDistance(center) < Math.hypot(width, depth + verge) * 0.5 + 11) continue;
            if (
              surface.seaDistance &&
              surface.seaDistance(center) < Math.hypot(width, depth + verge) * 0.5 + 32
            )
              continue;
            if (!clear(d, q, loop, bounds) || (localPlot && !localPlot(loop))) continue;
            if (wider || reclaimed) {
              // Verify the WHOLE new lease inside the modern district. A
              // high-density frontage cannot pull the last garden across a
              // local policy boundary or onto a graded residential shelf.
              const excluded = (p: XZ) => {
                const c = input.contextAt(p);
                return c.region !== "russia" || (c.era !== undefined && c.era !== "modern") ||
                  (c.density ?? d.density) <= 0.53 || (c.centrality ?? centerScore) < 0.2 ||
                  c.urbanDetail === 0 || (c.industry ?? 0) >= 0.45 ||
                  (surface.urbanReliefAt?.(p) ?? 0) > 0;
              };
              if (excluded(at) || loop.some(excluded) || input.protectedLand?.(loop)) continue;
            }
            let pavingWidth = width,
              kerbReach = 0,
              retained = bounds;
            let gate: 0.08 | 0.23 | undefined;
            if (village && !court && Math.abs(surface.groundAt(at) - 5) < 0.001) {
              const rise = gateRise(plan.pieces, start, yaw, roadWidth, context, plan.heritage);
              if (rise) {
                // Claim the missing forty centimetres only after a second
                // exact collision pass. Keep the original plot on rejection.
                const lease = corners(offset(center, yaw, 0, 0.2), yaw, width, verge + depth + 0.4);
                const full = boundsOf(lease);
                if (clear(d, q, lease, full, roadWidth) && !input.protectedLand?.(lease)) {
                  retained = full;
                  gate = rise;
                }
              }
            }
            const farm = context.era === "medieval" && context.tradition === "rural-croft";
            if (farm) {
              // The normal 40 cm clearance would strand a cart walk short of
              // its lane. Re-test the entire straight frontage right up to
              // the kerb, including the two outer corners. Never take a
              // court, motorway or cross-street as an alternative entrance.
              if (court) continue;
              const apron = corners(offset(center, yaw, 0, 0.2), yaw, width, verge + depth + 0.4);
              retained = boundsOf(apron);
              if (!clear(d, q, apron, retained, roadWidth)) continue;
            } else if (!village && context.era !== "medieval") {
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
                if (!clear(d, q, edgeLoop, edgeBounds, roadWidth) || (localPlot && !localPlot(edgeLoop))) continue;
                pavingWidth = size;
                kerbReach = reach;
                retained = edgeBounds;
                break;
              }
            }
            if ((wider || reclaimed) && !kerbReach) continue;
            const returns: Slot[] = [];
            // The side plot, not a junction proxy, owns each extension.
            // Only use a retained, walkable side street: a nearby flyover
            // doesn't count. Never extend over another lot or a hard pin.
            if (!village && context.era !== "medieval" && court && (k === 0 || k === count - 1)) {
              const boundary = offset(at, yaw, 0, depth / 2 + clearWalk / 2);
              const left = axis === "s" ? west : axis === "n" ? east : axis === "w" ? north : south;
              const right =
                axis === "s" ? east : axis === "n" ? west : axis === "w" ? south : north;
              for (const sign of [1, -1]) {
                const widthAtSide = sign > 0 ? left : right;
                if (widthAtSide < 8.8 || (sign > 0 ? k !== 0 : k !== count - 1)) continue;
                const edge: Quad = sign > 0 ? [q[3], q[0], q[1], q[2]] : [q[1], q[2], q[3], q[0]];
                const join = meet(boundary, yaw, sign, pavingWidth, edge, widthAtSide);
                if (!join || !clear(d, edge, join.loop, boundsOf(join.loop), widthAtSide)) continue;
                retained = boundsOf([retained.min, retained.max, ...join.loop]);
                returns.push({
                  id: id + ":return:" + String(sign),
                  at: join.at,
                  width: join.width,
                  depth: clearWalk,
                  options: [
                    {
                      classId: "public-paving",
                      params: { width: join.width, depth: clearWalk, skew: join.skew, side: sign },
                    },
                  ],
                });
              }
            }
            const relief =
              (surface.urbanReliefAt?.(at) ?? 0) > 0 ||
              loop.some((p) => (surface.urbanReliefAt?.(p) ?? 0) > 0);
            let bench: Bench | undefined;
            if (relief) {
              // A road verge is not an access link to a raised deck. In a
              // sloping district, require a genuine entrance and enough room
              // to return to its grade before trying the next smaller plot.
              if (
                !kerbReach ||
                village ||
                court ||
                context.era === "medieval" ||
                width < 14 ||
                depth < 20 ||
                (axial && Math.abs(j + 0.5) < 1)
              )
                continue;
              bench = surveyBench(
                surface,
                at,
                yaw,
                pavingWidth,
                depth,
                verge + kerbReach,
                houseDepth(input.map.seed, id, depth),
                pavementRise,
              );
              if (!bench) continue;
            }
            if (green && (!kerbReach || width < 14 || depth < 20)) continue;
            const driveFront = builtUp && kerbReach && !relief && k + 1 === count &&
              width >= 25 && depth >= 23
              ? servicedBy(plan.pieces, plan.heritage, start, yaw, roadWidth) : undefined;
            const panelPairFront = builtUp && kerbReach && !relief && width >= 30.5 && depth >= 28
              ? driveFront ?? servicedBy(plan.pieces, plan.heritage, start, yaw, roadWidth, 17.5) : undefined;
            // The default 37 m address is still used by every ordinary lot.
            // Some high-demand estate ends can keep a deeper whole court
            // *inside this same surveyed half-block*. Retry contact and hard
            // masks with its real skew; never consume the opposing bank.
            let spaciousEstate:Parcel["spaciousEstate"];
            const grown=Math.min(42,Math.floor(availableDepth-1.10));
            if(driveFront&&panelPairFront&&width>=37&&depth>=36&&grown>=39&&
              pavingWidth>=width&&!green&&density>=.65&&core<.76&&(context.urbanDetail??1)>=.74&&
              (context.landUse===undefined||context.landUse==="residential"||context.landUse==="mixed")){
              const larger=offset(at,yaw,0,-(grown-depth)/2);
              const ring=corners(offset(larger,yaw,0,(verge+kerbReach)/2),yaw,pavingWidth,grown+verge+kerbReach);
              const largerBounds=boundsOf(ring);
              if(clear(d,q,ring,largerBounds,roadWidth)&&!input.protectedLand?.(ring)&&
                !input.landUseOverlap?.(ring,["service","industrial"])&&ring.every(p=>(surface.urbanReliefAt?.(p)??0)===0))
                spaciousEstate={at:larger,depth:grown,bounds:largerBounds};
            }
            const parcel: Parcel = {
              ...(spaciousEstate&&{spaciousEstate}),
              ...(gate && { gateRise: gate }),
              ...(driveFront && { driveFront }),
              ...(panelPairFront && { panelPairFront }),
              ...(green && { green: true as const }),
              ...(bench && { bench }),
              id,
              source,
              context,
              at,
              yaw,
              density,
              centerScore,
              ...(d.townGrain && { townGrain: d.townGrain }),
              ...(bias && context.landUse === undefined && { districtBias: bias }),
              urbanity,
              width,
              depth,
              verge: farm ? verge + 0.4 : verge,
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
              returns,
              village,
              court,
              exposed: axial && Math.abs(j + 0.5) < 1,
            };
            const street = bench && !green && context.region === "russia" &&
              servicedBy(plan.pieces, plan.heritage, start, yaw, roadWidth, 17.5);
            const terrace = street
              ? panelTerrace(parcel, input, surface, pavementRise, street, plan.pieces, plan.heritage)
              : undefined;
            // The private front strip is NOT the continuous public walk.
            // The first station faces +X at the blind end; the last faces
            // -X. There is a reserved junction setback beyond either end.
            // Use the signed street, never the current page's neighbour set.
            const sideWalk = street && street.route.links[0]?.walks;
            const detached = count === 1 || pavingWidth < spacing;
            const candidate = !terrace && street && (detached || k === 0 || k + 1 === count) &&
              (context.era === undefined || context.era === "modern") &&
              (!sideWalk || sideWalk[Math.sin(street.yaw - yaw) < 0 ? 0 : 1] >= 1.4);
            // The street, building and apron can belong to different
            // authored regions. Never trim through a non-Russian overlay.
            const local = (p: XZ) => {
              const c = input.contextAt(p);
              return c.region === "russia" && (c.era === undefined || c.era === "modern");
            };
            const home = candidate && local(at) && local(offset(at, yaw, 0, (verge + kerbReach) / 2)) ? {
              ...parcel,
              ...(detached ? { isolatedWalk: true as const } : { gardenEnd: k === 0 ? 1 as const : -1 as const }),
            } : parcel;
            (green ? greens : lots).push(terrace ?? home);
            break;
          }
        }
        if (court && lots.length > firstLot) {
          if (lots.length - firstLot >= 2)
            joinCourtWalks(lots, firstLot, spacing, input, plan, surface, (loop, bounds) =>
              clear(d, q, loop, bounds),
            );
          balanceCourtFoci(lots, firstLot, input);
          for (let i = lots.length - 1; i >= firstLot; i--) {
            const p = lots[i];
            if (p && !touches(p.bounds, demand)) lots.splice(i, 1);
          }
        }
        if (!village && !court && !residential)
          connectWalk(lots, firstLot, spacing, input.map.seed);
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
  const { leases, vacant } = ribbon(lots, plan.pieces, plan.towns, input, surface, clear);
  lots.push(...leases);
  lots.push(...guildFronts(lots, plan.pieces, plan.towns, input, surface, clear));
  // Drawn corridors have first refusal; a planted interstice is never
  // justification to displace even one legal door or access route.
  for (const plot of greens)
    if (!leases.some((l) => touches(l.bounds, plot.bounds))) lots.push(plot);
  const hill = hillFronts(input, plan.towns, plan.pieces, surface, clear);
  if (hill.length) {
    const other = lots.filter(
      (p) => p.context.era !== "medieval" || p.context.tradition !== "warm-masonry",
    );
    const occupied = spatialIndex(other.map((p) => ({ bounds: p.bounds, value: p })));
    const free = (p: Parcel) => !occupied(p.bounds).some((o) => touches(p.bounds, o.bounds));
    const blocked = new Set(hill.filter((p) => !free(p)).map((p) => p.hillGroup ?? p.id));
    lots.length = 0;
    lots.push(...other, ...hill.filter((p) => !blocked.has(p.hillGroup ?? p.id)));
  }
  const admitted = lots.filter(
    (p) =>
      p.context.era !== "medieval" ||
      p.context.tradition !== "rural-croft" ||
      ruralBearing(p, surface, input.contextAt),
  );
  if (!plan.fronts.size && !links.size) {
    const placed = riverside(admitted, plan, input, surface);
    const occupied = placed.concat(vacantRibbonPockets(vacant,placed,input));
    return pedestrian(occupied);
  }
  const view = expand(input.bounds, 32);
  const additions = waysides(admitted, plan.fronts, input, surface, clear, plan.estateFeeders, links);
  const placed = riverside(
    admitted.concat(additions).filter((p) => touches(view, p.bounds)),
    plan,
    input,
    surface,
  );
  // Retain the full clearance survey but return only current-page land.
  // Including river stock as a blocker preserves its prior priority.
  const survey = admitted.concat(additions, placed.filter((p) => p.bank !== undefined));
  const estate = estateGardens(survey, plan.fronts, plan.estateFeeders, input, surface, clear);
  const occupied = placed.concat(estate, vacantRibbonPockets(vacant,survey.concat(estate),input));
  return pedestrian(occupied);
}
