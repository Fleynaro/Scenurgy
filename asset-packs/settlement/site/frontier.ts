import { constrainLead, publicDepths, validPublicLead } from "./regions/public-lead";
import type { StreetPlot } from "./regions/contracts";
import type { SiteStockRegistry } from "../builders/site/stock";
import { address, directions, noise } from "./lattice";
import type { Cell, SitePlan, SiteRequest, SiteTile } from "./model";
import { roadRise } from "./road-profile";
import { freeboard } from "./flow";
import { curvature, raisedGround, lateralLift } from "./upland";
import { fieldProposal } from "./terrain";
import { valleyGuides } from "./valley";
import type { SiteGroundProvider } from "./relief";
import { verifySite } from "./verify";

/** Change when a regenerated, source-bound continuation would have different facts. */
export const siteFrontierVersion = "site:frontier/v1";
/** Local station blocks, not a new scale for the signed global surface grid. */
export const frontierSide = 8;
/** Shared read-only station halo used by normal, bank and road-bed stencils. */
export const frontierHalo = 2;
/** Bounded owner count for the separately installed dense-page reader only. */
export const densePageOwnerLimit = 2;

/** Both river ends are continuations of the same feature, but distinct boundary ports. */
export interface FrontierPort {
  /** Inclusive finite axial envelope in outward station depth. */ readonly lead?: Cell;
  readonly id: string;
  readonly kind: "road" | "river";
  readonly feature?: string;
  readonly at: Cell;
  readonly out: Cell;
  readonly y: number;
  /** Distance from the straight axis reserved for lateral motion on this side. */
  readonly swing: number;
}
export interface FrontierStation extends SiteTile {
  /** Only the revalidated dry collar is unavailable to every plot and apron. */
  readonly streetReserve?: true;
  /** Port ID, not a rendering or loader address. */
  readonly port?: string;
}
export interface SiteFrontier {
  /** Present only after independent grant, recipe and unmodified terrain verification. */
  readonly growth?: {
    readonly stock: SiteStockRegistry;
    /** Immutable canonical receipt for all already authorized owners of this address. */
    plots(cell: Cell): readonly StreetPlot[];
    /** Legacy singleton consumer. A plural receipt must not be truncated. */
    at(cell: Cell): StreetPlot | undefined;
  };
  readonly kind: "Planned";
  readonly plan: SitePlan;
  readonly ports: readonly FrontierPort[];
  /** Surface palette and station cover are bound to the same signed installation
   * as the relief, not decided by the host or the current camera range. */
  readonly finish?: SiteGroundProvider["finish"];
  /** Use the same channel and shore interpolation on both sides of the retained rim. */
  readonly drainage?: SiteGroundProvider["drainage"];
  /** Set only where all ports admit the independently issued course. */
  readonly valleyCourse?: SiteGroundProvider["valleyCourse"];
  /** Shared dry-grade policy; every block uses the same installation. */
  readonly contour?: SiteGroundProvider["contour"];
  /** Same limited dry-slope incision on either side of a signed seam. */
  readonly runnel?: SiteGroundProvider["runnel"];
  /** Adopt the same measured bearing for locally owned mineral shells. */
  readonly rockBurial?: SiteGroundProvider["rockBurial"];
  /** The same dry grass bearings on both sides of a signed seam. */
  readonly bladeSeat?: SiteGroundProvider["bladeSeat"];
  /** Measure dry rock footprints on the same signed, clipped earth. */
  readonly bankSeat?: SiteGroundProvider["bankSeat"];
  /** Optional station receiver on the clipped signed ground; immutable across LODs. */
  readonly rootSeat?: SiteGroundProvider["rootSeat"];
  /** Same continuous uphill response as the original field. */
  readonly crownFit?: SiteGroundProvider["crownFit"];
  readonly crownFan?: SiteGroundProvider["crownFan"];
  /** Previously admitted caps must include new exterior offers. */
  readonly limits?: NonNullable<SiteRequest["typeLimits"]>;
  /** @param x - Signed column. @param z - Signed row.
   * @returns A pure sample independent of prior visits, including all retained survey stations. */
  sample(x: number, z: number): FrontierStation;
}
export interface FrontierRefusal {
  readonly kind: "Unresolved";
  readonly reason: "InvalidSource" | "MissingBearing" | "UnresolvedPort";
  readonly detail: string;
}

function no(reason: FrontierRefusal["reason"], detail: string): FrontierRefusal {
  return { kind: "Unresolved", reason, detail };
}

/** @param p - Measured edge port. @param depth - Outward whole stations.
 * @param seed - Stable survey seed. @returns Inclusive lateral range for a station row,
 * including the intermediate cell needed on a turn. A diagonal touch never proves a route.
 * Adjacent guides are 6 stations apart and differ by at most 4 lateral stations; integer
 * rounding therefore moves by at most 1. Keep the first two rows axial for the join. */
export function frontierLane(
  p: FrontierPort,
  depth: number,
  seed: number,
): readonly [number, number] {
  return lane(p, depth, seed);
}

type Course = NonNullable<ReturnType<typeof valleyGuides>>;

function lane(p: FrontierPort, depth: number, seed: number, guideAt?: Course): Cell {
  const middle = p.out[0] === 0 ? p.at[0] : p.at[1];
  if (!p.swing || depth <= 2) return [middle, middle];
  const laneSeed = seed ^ Math.imul(p.out[0], 0x27d4eb2d) ^ Math.imul(p.out[1], 0x165667b1);
  const guide = (i: number) => {
    const prior = i === 0 ? 0 : (noise(laneSeed ^ Math.imul(i, 0x85ebca6b)) * 2 - 1) * p.swing;
    return guideAt ? guideAt(p, i, prior) : prior;
  };
  const offset = (d: number) => {
    const q = (d - 2) / 6,
      i = Math.floor(q);
    return Math.round(guide(i) + (q - i) * (guide(i + 1) - guide(i)));
  };
  const a = p.lead ? constrainLead(offset, depth - 1, p.lead) : offset(depth - 1),
    b = p.lead ? constrainLead(offset, depth, p.lead) : offset(depth);
  if (guideAt && !(Math.abs(a) <= p.swing && Math.abs(b) <= p.swing && Math.abs(a - b) <= 1))
    throw Error("Discontinuous valley course");
  return [middle + Math.min(a, b), middle + Math.max(a, b)];
}

/** @param port - One measured through-stream.
 * @param depth - Outward station row. @param cross - Transverse station.
 * @param seed - Original survey seed. @param distance - Gap to this row.
 * @param guides - The same optional course as the actual wet stations.
 * @returns Whether an adjacent row supplies a diagonal wet corner.
 *
 * The guide moves by at most one per row. A dry point not in the ordinary
 * lateral collar can therefore touch a wet quad ONLY at distance two.
 * Consult the same ordered guide, not the raw guide noise, mesh, occupancy
 * or another page. Do not recurse into sample: its own collar is irrelevant. */
function diagonalBank(
  port: FrontierPort,
  depth: number,
  cross: number,
  seed: number,
  distance: number,
  guides?: Course,
) {
  if (distance !== 2 || !port.swing || depth < 3) return false;
  for (let d = depth - 1; d <= depth + 1; d += 2) {
    const [lo, hi] = lane(port, d, seed, guides);
    if (lo <= cross + 1 && hi >= cross - 1) return true;
  }
  return false;
}

/** Maximum admitted normal rise of natural ground away from the
 * centre of a public lane, in vertical metres per horizontal metre. */
const roadGrade = 0.87;

/** @param p - Signed outlet. @param axis - One of its world station axes.
 * @returns Closed interval containing every possible occupied station
 * on that axis, including the connecting elbows. Along the flow the
 * outlet starts one station outside the survey; across it the linear
 * guide, integer rounding and its joins all stay within ±swing. */
function reach(p: FrontierPort, axis: 0 | 1): Cell {
  const d = p.out[axis],
    at = p.at[axis];
  if (d === 0) return [at - p.swing, at + p.swing];
  return d > 0 ? [at + 1, Infinity] : [-Infinity, at - 1];
}

/** @param stream - Elevated signed mouth. @param road - Dry public outlet.
 * @param bank - Proposed freeboard elevation, in metres above datum.
 * @param pitch - Station spacing, in metres.
 * @returns True only if the entire first ring of the stream is disjoint
 * from every possible page serving this road, including its read halo.
 *
 * Compare the full rays ONCE at compilation, not the few stations that
 * happen to be resident. Integer page bounds work in both signed
 * directions and need no limit on traversal depth. Expanding the wet
 * rectangle by one admits both axial and diagonal bank candidates. */
function separateBank(stream: FrontierPort, road: FrontierPort, bank: number, pitch: number) {
  if (stream.out[0] === road.out[0] && stream.out[1] === road.out[1]) {
    // The road's existing grade ceiling applies even beyond its page.
    // Use the tightest possible gap, subtracting the bank's one station.
    const cross = road.out[0] === 0 ? 0 : 1;
    const gap = Math.abs(stream.at[cross] - road.at[cross]) - stream.swing - road.swing - 1;
    if (gap <= 0 || bank > road.y + gap * pitch * roadGrade) return false;
  }
  for (const i of [0, 1] as const) {
    const [a, b] = reach(stream, i),
      [lo, hi] = reach(road, i);
    const first = Math.floor(lo / frontierSide) * frontierSide - frontierHalo;
    const last = (Math.floor(hi / frontierSide) + 1) * frontierSide - 1 + frontierHalo;
    if (b + 1 < first || a - 1 > last) return true;
  }
  return false;
}

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/**
 * Compile one small boundary graph from an independently verified, closed region, never
 * from a preset or the order in which the camera happens to visit surrounding stations.
 * @param request - Admitted survey and its hard samples. @param plan - Restored joint witness.
 * @param stock - Exact installed forms, also used to check retained occupancy.
 * @returns A finite source and pure signed field or an explicit refusal before materialization.
 */
export function planSiteFrontier(
  request: SiteRequest,
  plan: SitePlan,
  stock?: SiteStockRegistry,
): SiteFrontier | FrontierRefusal {
  if (!verifySite(request, plan, stock))
    return no("InvalidSource", "The retained survey no longer satisfies its requirements.");
  const { size: n, seed, cellSize } = plan;
  const tile = (x: number, z: number) => {
    const t = plan.tiles[address(x, z, n)];
    if (!t) throw Error("Missing verified station");
    return t;
  };
  const outlets: FrontierPort[] = [];
  const names = request.features?.filter((f) => f.kind === "river");
  // The path (not all wet stations) designates a channel and its axis. A lake or a pond
  // touching the edge has a bank, not a licence to invent a new infinite stream.
  for (const [i, line] of plan.rivers.entries()) {
    const a = line[0],
      b = line.at(-1);
    if (!a || !b) return no("InvalidSource", "Missing measured river endpoint.");
    const axis = Math.abs(a[0] - b[0]) === n - 1 ? 0 : 1;
    const feature = names?.[i]?.id;
    for (const [end, at] of [a, b].entries()) {
      const sign = at[axis] === 0 ? -1 : 1;
      const out: Cell = axis === 0 ? [sign, 0] : [0, sign];
      outlets.push({
        kind: "river",
        id: ["river", i, end].join(":"),
        ...(feature !== undefined && { feature }),
        at,
        out,
        y: tile(...at).y,
        swing: 0,
      });
    }
  }
  // Interior circulation is closed. Extend a dry public approach which points through
  // the frame, or a declared route station on its rim. Never clone internal buildings.
  const required = new Set(
    request.samples
      .filter((p) => p.layer === "road" && p.value > 0)
      .map((p) => address(...p.at, n)),
  );
  for (const out of directions)
    for (let k = 0; k < n; k++) {
      const x = out[0] === 0 ? k : out[0] > 0 ? n - 1 : 0,
        z = out[1] === 0 ? k : out[1] > 0 ? n - 1 : 0;
      const t = tile(x, z);
      if (!t.road) continue;
      const demand = required.has(address(x, z, n));
      const straight = tile(x - out[0], z - out[1]).road;
      if (!demand && !straight) continue;
      if (t.water) {
        // A transverse bridge may cross a mouth. Interpreting its painted wet endpoint
        // as an outward road into that same channel would require a longitudinal bridge
        // with no far bank. A raised stripe over water is not a supported crossing.
        if (
          demand &&
          outlets.some(
            (p) => p.at[0] === x && p.at[1] === z && p.out[0] === out[0] && p.out[1] === out[1],
          )
        )
          return no(
            "MissingBearing",
            "Required road at " +
              [x, z].join(",") +
              " would run along the river without a dry bearing.",
          );
        return no(
          "UnresolvedPort",
          "A wet road outlet needs verified external bridge bearings at " + [x, z].join(",") + ".",
        );
      }
      outlets.push({
        kind: "road",
        id: ["road", x, z, ...out].join(":"),
        at: [x, z],
        out,
        y: t.y,
        swing: 0,
      });
    }
  // A disjoint envelope proof is valid for every depth, including revisits after eviction.
  // At least one spare column prevents unrelated roads joining and rivers being relabelled.
  // Already adjacent exits instead keep their measured, parallel spacing and station grade.
  const ports: FrontierPort[] = outlets.map((p) => {
    const cross = p.out[0] === 0 ? 0 : 1;
    let swing = Math.min(2, p.at[cross], n - 1 - p.at[cross]);
    for (const peer of outlets)
      if (peer !== p && peer.out[0] === p.out[0] && peer.out[1] === p.out[1]) {
        const d = Math.abs(p.at[cross] - peer.at[cross]);
        swing = Math.min(swing, Math.max(0, Math.floor((d - 2) / 2)));
      }
    return { ...p, swing };
  });
  // Build a bounded envelope before sampling either lots or streets. The
  // authenticated regional receiver separately requires the same demand
  // on the actual graph and inspects the complete dry, unoccupied collar.
  if (request.frontages !== undefined) {
    if (!Array.isArray(request.frontages) || request.frontages.length > 16)
      return no("InvalidSource", "Unbounded frontage list.");
    for (const zone of request.frontages as readonly unknown[]) {
      if (!zone || typeof zone !== "object") return no("InvalidSource", "Invalid frontage");
      if (!("publicLead" in zone)) continue;
      const lead: unknown = zone.publicLead;
      if (lead === undefined) continue;
      if (!validPublicLead(lead)) return no("InvalidSource", "Invalid public alignment.");
      const i = ports.findIndex((p) => publicDepths(p, lead) !== undefined);
      const p = ports[i];
      if (!p || p.lead)
        return no("UnresolvedPort", "A single measured public road must carry this alignment.");
      const span = publicDepths(p, lead);
      if (!span) return no("UnresolvedPort", "Missing projected road.");
      ports[i] = { ...p, lead: span };
    }
  }
  const sides = directions.map((d) => ports.filter((p) => p.out[0] === d[0] && p.out[1] === d[1]));
  // Old diagonal freeboard applied to whole road-free surveys only.
  // Preserve that contract. A screened edition may also qualify single
  // mouths if every dry outlet proves disjoint. Commissioned districts
  // and secondary channels still need their own reservation evidence.
  const collar = stock?.landscape?.bendCollar;
  const unreserved =
    request.frontages === undefined &&
    plan.districts === undefined &&
    plan.feeders === undefined &&
    plan.avenue === undefined &&
    plan.blockStreets === undefined &&
    plan.tributary === undefined;
  const guides =
    unreserved &&
    !plan.crossings &&
    !request.crossings &&
    stock?.landscape?.valleyCourse === "guides/v1"
      ? valleyGuides(ports, stock.landscape, request, seed)
      : undefined;
  const dryRise = roadRise(cellSize, false, false);
  const upland = stock?.landscape?.shoulder ? curvature(request) : 0;
  const outletsForBanks = upland ? ports.filter((p) => p.kind === "river" && p.y > 0) : [];
  const shoulders =
    unreserved && (collar === "diagonal/v1" || collar === "screened/v2") && outletsForBanks.length
      ? new Set<FrontierPort>()
      : undefined;
  if (shoulders) {
    const roads = ports.filter((p) => p.kind === "road");
    for (const stream of outletsForBanks) {
      const h = Math.min(request.relief, stream.y + freeboard(cellSize));
      if (
        !roads.length ||
        (collar === "screened/v2" && roads.every((p) => separateBank(stream, p, h, cellSize)))
      )
        shoulders.add(stream);
    }
  }
  return {
    kind: "Planned",
    plan,
    ports,
    ...(guides && { valleyCourse: "guides/v1" as const }),
    ...(stock?.landscape?.finish && { finish: stock.landscape.finish }),
    ...(stock?.landscape?.drainage && { drainage: stock.landscape.drainage }),
    ...(stock?.landscape?.contour && { contour: stock.landscape.contour }),
    ...(stock?.landscape?.runnel && { runnel: stock.landscape.runnel }),
    ...(stock?.landscape?.rockBurial && { rockBurial: stock.landscape.rockBurial }),
    ...(stock?.landscape?.bladeSeat && { bladeSeat: stock.landscape.bladeSeat }),
    ...(stock?.landscape?.bankSeat && { bankSeat: stock.landscape.bankSeat }),
    ...(stock?.landscape?.rootSeat && { rootSeat: stock.landscape.rootSeat }),
    ...(stock?.landscape?.crownFit && { crownFit: stock.landscape.crownFit }),
    ...(stock?.landscape?.crownFan && { crownFan: stock.landscape.crownFan }),
    ...(request.typeLimits && { limits: request.typeLimits }),
    sample(x, z) {
      if (
        !Number.isSafeInteger(x) ||
        !Number.isSafeInteger(z) ||
        Math.max(Math.abs(x), Math.abs(z)) > 2 ** 35
      )
        throw RangeError("Station outside the signed continuation grid");
      const a = Math.min(n - 1, Math.max(0, x)),
        b = Math.min(n - 1, Math.max(0, z));
      const original = tile(a, b);
      if (a === x && b === z) return original;
      const depth = Math.max(Math.abs(x - a), Math.abs(z - b));
      // Side lanes stay within the survey's lateral extent; corners belong to neither
      // side. First outer stations faithfully prolong every wet edge up to a real bank.
      const side = a === x ? (z > b ? 0 : 2) : b === z ? (x > a ? 1 : 3) : -1;
      const cross = a === x ? x : z;
      let port: FrontierPort | undefined,
        shore = Infinity,
        highBank = 0,
        uplift = 0,
        apron = false,
        roadLow = -Infinity,
        roadHigh = Infinity;
      for (const p of sides[side] ?? []) {
        const [lo, hi] = lane(p, depth, seed, guides);
        const distance = Math.max(lo - cross, cross - hi, 0);
        if (distance === 0) port = p;
        if (p.kind === "river") {
          shore = Math.min(shore, distance);
          // Prolong the measured inlet stage at every signed depth; a bend
          // must not empty onto a lower patch of a newly generated bank.
          if (
            p.y > 0 &&
            (distance <= 1 ||
              (distance === 2 &&
                shoulders?.has(p) &&
                diagonalBank(p, depth, cross, seed, distance, guides)))
          )
            highBank = Math.max(highBank, Math.min(request.relief, p.y + freeboard(cellSize)));
          if (upland && p.y > 0)
            uplift = Math.max(
              uplift,
              lateralLift(Math.min(request.relief, p.y + freeboard(cellSize)), distance, upland),
            );
        } else if (stock?.landscape) {
          if (distance <= 1) apron = true;
          // Continue the retained cut/fill on both sides of a road arm.
          // Never authorize a replacement bearing or an invented crossing.
          const rise = distance * cellSize * roadGrade;
          roadLow = Math.max(roadLow, p.y - rise);
          roadHigh = Math.min(roadHigh, p.y + rise);
        }
      }
      if (upland && side < 0) {
        // A bank may cross a survey corner, but its wet lane may not.
        // Project onto each outward side separately: max(depthX,depthZ)
        // is not the lane's phase in this quadrant. At most six river
        // ports contribute, even at an arbitrarily distant address.
        for (const p of outletsForBanks) {
          const d = (x - p.at[0]) * p.out[0] + (z - p.at[1]) * p.out[1];
          if (d <= 0) continue;
          const c = p.out[0] === 0 ? x : z;
          const [lo, hi] = lane(p, d, seed, guides);
          const distance = Math.max(lo - c, c - hi, 0);
          shore = Math.min(shore, distance);
          // A lane at the transverse edge may own one dry neighbour in
          // this quadrant. Keep both original join rows exactly as signed.
          if (
            shoulders?.has(p) &&
            d >= 3 &&
            (distance <= 1 || diagonalBank(p, d, c, seed, distance, guides))
          )
            highBank = Math.max(highBank, Math.min(request.relief, p.y + freeboard(cellSize)));
          uplift = Math.max(
            uplift,
            lateralLift(Math.min(request.relief, p.y + freeboard(cellSize)), distance, upland),
          );
        }
      }
      const road = port?.kind === "road";
      const water = port?.kind === "river" || (!road && depth === 1 && original.water);
      // Blend out retained edits over six rows, retaining both the old boundary and
      // first exterior station exactly. Free fields use the survey's physical pitch,
      // relief and forest densities, not new draws local to the requesting tile.
      const q = clamp((depth - 1) / 6),
        mix = q * q * (3 - 2 * q);
      const field = fieldProposal(
        stock?.landscape,
        request,
        seed,
        x,
        z,
        shore,
        (shore * dryRise) / 2,
      );
      const blend = (v: number, t: number) => v + mix * (t - v);
      // Carry the retained shoulder smoothly into the infinite transverse
      // section. The very first exterior row remains the prior measured
      // rim, and water, road, bearing and signed plot pads take precedence.
      const dry = apron || !uplift ? field.y : raisedGround(field.y, uplift, request.relief);
      const y = blend(
        original.y,
        roadHigh < roadLow ? (roadHigh + roadLow) / 2 : Math.min(roadHigh, Math.max(roadLow, dry)),
      );
      return {
        ...(port && { port: port.id }),
        y: water ? (port?.y ?? original.y) : (port?.y ?? Math.max(highBank, y)),
        water,
        road,
        bridge: false,
        excluded: false,
        vegetation: water || road ? 0 : blend(original.vegetation, field.vegetation),
        rock: water || road ? 0 : blend(original.rock, field.rock),
      };
    },
  };
}
