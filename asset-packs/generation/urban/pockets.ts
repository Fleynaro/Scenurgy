import type { CourtGate } from "./court-access";
import type { ResolveRequest, Values, XZ } from "../contracts";
import { dice } from "../core";
import type { Parcel } from "./frontage";
import { villageWall } from "./garden-wall";
import { boardingBay } from "./boarding-bay";
import { collectorWidth } from "./interchange";
import { offset } from "./metric";

export interface Kind {
  /** Optional typed offer selected by policy; explicit pins never join the global draw. */
  providerId?: string;
  classId: string;
  params?: Values;
}
/** Local connectivity receipt emitted by the housing planner after
 * its real door positions have been fitted. No new use is inferred from
 * the number of buildings, the scene name or a free green rectangle. */
export interface SharedResidentialCourt {
  readonly kind: "closed-residential";
  readonly receiving: CourtGate;
  readonly crossing: string;
  readonly parkingSideWalk: string;
  readonly exits: readonly { readonly walk: string; readonly frontage: string }[];
  readonly homes: readonly {
    readonly stock: string;
    readonly walk: string;
    readonly doorPaths: readonly string[];
  }[];
}

export interface Slot {
  sharedCourt?: SharedResidentialCourt;
  /** An alternative bus stop, submitted only after its whole footprint fits native stock. */
  boarding?: { readonly slots: readonly Slot[]; readonly clearAxis: number };
  /** Sidewalk cut reserved by this complete service bay. */
  gate?: CourtGate;
  id: string;
  at: XZ;
  width: number;
  depth: number;
  options: readonly Kind[];
  step?: number;
  /** Absolute bearing for a measured terrace, shared by actual and distant geometry. */
  y?: number;
  /** Coupled planter and trunk share an address. Never commit only half. */
  planting?: true;
  /** Relative to local +Z, which points out to the street. */
  turn?: number;
  /** Across the plot, around the inward-facing paths of a housing pair.
   * The native provider's longitudinal width is the plot's depth here. */
  perpendicular?: true;
  /** A separate inherited building in a compound, with an ordinary
   * width/depth envelope and a signed approach-facing yaw. */
  horizonMass?: true;
  /** Short private stair spur, not the shared court walk or public street. */
  entrySpur?: true;
  /** A long, narrow lot-local slot whose broad circle often crosses a
   * page seam even when no actual panel can be visible. */
  tightCrop?: true;
  streetside?: NonNullable<ResolveRequest["streetside"]>;
}

/** Keep the accessible through path **inside** the lot; the native road's
 * own sidewalk is additional and cannot be counted across an unbuilt seam. */
export const clearWalk = 1.9;
export const doorHalfWidth = 2.2;

/**
 * @param lot - Measured, unobstructed approach, including the whole verge.
 * @param seed - World seed, never a chunk or camera key.
 * @param use - Preferred land use before native stock fitting.
 * @param step - Real height of this paving above the local grade.
 * @param spur - If present, keep a second, symmetric pair of paths
 * (positive centre distance and half-width in metres) clear to the kerb.
 * @returns Bounded physical bays. Their longitudinal intervals are disjoint;
 * rejection removes a fitting, never shifts neighbours into the passage.
 */
export function pockets(
  lot: Parcel, seed: number, use: string, step: number, spur?: { axis: number; half: number },
): Slot[] {
  const { at, yaw, width, depth, verge, id, corridor, roadWidth, station, block } = lot;
  const pick = (key: string) => dice(seed, id + ":" + key);
  const rural = !step;
  const park = use === "park";
  const court = park || lot.court;
  const major = roadWidth >= collectorWidth;
  const setting = rural ? "rural" : court ? "square" : major ? "avenue" : "local";
  // The exterior café has its own door up to 4.5 m off the centreline.
  // Protect both entry axes and a clear jamb. Keep through services and
  // the spare tree socket by using the opposite unleased frontage.
  const twin = lot.guestAccess && use === "commercial";
  const lobby = twin ? 6.1 : doorHalfWidth;
  const capacity = width / 2 - lobby - 0.45;
  const band = verge - clearWalk - 0.18;
  if (capacity < 1.5 || band < 1) return [];
  const result: Slot[] = [];
  // An outward-facing lamp head serves the street. A seat faces the clear
  // promenade, not the exhaust of the nearest carriageway.
  const place = (
    tag: string,
    x: number,
    span: number,
    options: Kind[],
    turn = 0,
    lift = 0,
    platform = false,
  ) => {
    const panelRun = tag === "gate-west" || tag === "gate-east";
    result.push({
      id: id + ":" + tag,
      at: offset(at, yaw, x, depth / 2 + clearWalk + band / 2),
      width: span,
      depth: panelRun ? 0.32 : band,
      ...(panelRun && { tightCrop: true as const }),
      options,
      step: step + lift,
      turn,
      ...((tag === "bed" || tag === "tree") && { planting: true as const }),
      streetside: platform ? "platform" : setting,
    });
  };
  const rest = (x: number, span: number) => {
    const pair = span >= 4.5;
    const sign = Math.sign(x);
    place("seat", x - (pair ? sign * 0.82 : 0), 2.8, [{ classId: "bench" }], Math.PI);
    if (pair) place("bin", x + sign * 1.72, 0.93, [{ classId: "litter-bin" }]);
  };
  const plant = (x: number, span: number) => {
    if (rural) {
      place("hedge", x, span, [{ classId: "shrub" }]);
      return;
    }
    // Deliberate nesting, not an intersection with a second amenity: the
    // same owner leases a soil socket and the trunk planted in its centre.
    place("bed", x, span, [
      {
        classId: "planter",
        params: {
          width: 1.54,
          depth: 1.34,
          height: 0.2,
          clumps: 10,
          spread: 0.15,
          growth: 0.27,
          flowering: 0,
          taper: 0.99,
        },
      },
    ]);
    place(
      "tree",
      x,
      span,
      [
        {
          classId: "tree",
          params: {
            height: major ? 5.7 : 4.8,
            radius: 0.8,
            depth: 0.52,
            crownBase: 0.48,
            bend: 0.08,
            flare: 0.19,
            rootCount: 0,
            cluster: 0.52,
            irregularity: 0.16,
            pendant: 0.04,
            crooked: 0.13,
            droop: 0.06,
            leafDensity: 0.94,
            lean: 0,
            windsweep: 0,
            trunkRadius: 0.13,
            rootExposure: 0,
          },
        },
      ],
      0,
      0.2,
    );
  };
  // All parcels of a corridor use a common side and pitch, even if a
  // preceding plot was rejected. Secondary mews alternate lit pockets.
  const side = dice(seed, corridor + ":foot") < 0.5 ? -1 : 1;
  const lit = !rural && (!lot.court || (block + station) % 2 === 0 || park);
  // A three-stair facade has two additional approaches. Partition
  // the whole verge before drawing amenities, not just their anchors:
  // a trunk may miss a stair line while its wide soil bin cuts across it.
  // Keep the original open promenade and outer parcel margin. A narrow
  // remainder costs the nested planting pair, never the pedestrian route.
  const half = Math.min(capacity, 5.6, spur ? spur.axis - spur.half - lobby - 0.1 : Infinity);
  if (half < 1.5) return [];
  const inner = lobby + half / 2;
  const reserve = spur ? spur.axis + spur.half + 0.1 - lobby : half;
  const room = capacity - reserve;
  const outer = lobby + reserve + room / 2;
  if (lit) {
    const x = room >= 2.9 ? outer : inner;
    place("light", side * x, 1.2, [{ classId: "street-light" }]);
  }
  if (rural && lot.context.era === "medieval") {
    const detail = lot.context.urbanDetail ?? 1;
    if (detail > 0 && pick("hedge") < 0.65 * detail) plant(side * inner, half);
    if (band >= 1.65 && half >= 3 && pick("water") < detail * (use === "tavern" ? 0.75 : 0.12))
      place("water", -side * inner, half, [
        { classId: band >= 3 && pick("shaft") < 0.28 ? "draw-well" : "stock-trough" },
      ]);
    return result;
  }
  if (
    rural && lot.gateRise && use === "house" &&
    lot.context.region === "russia" && (lot.context.urbanDetail ?? 1) > 0 &&
    (lot.context.era === undefined || lot.context.era === "modern")
  ) {
    // A surveyed compact front has a single pedestrian axis. Keep the
    // 1.90 m setback, then place two matched runs across the private
    // frontage. In this narrow strip a public seat and bin would compete
    // with the opening. Skip both runs together on a chosen open garden.
    const detail = lot.context.urbanDetail ?? 1;
    if (pick("front:enclosed") < detail * 0.87) {
      const wood = pick("front:stock") < 0.59 - (lot.context.cost ?? 0.45) * 0.39;
      const halfOpening = 1.01;
      // Keep the original shrub in a neighbouring, non-overlapping
      // 2.7 m pocket when the private frontage is wide enough. The
      // shorter boards still mirror each other across the gate.
      const shoulder = width >= 18 && pick("hedge") < detail * 0.75 ? 2.7 : 0;
      const span = width / 2 - halfOpening - 0.14 - shoulder;
      const finish = 0.68 * dice(seed, corridor + ":yard") + 0.32 * pick("front:tint");
      const wall = villageWall(span, wood, finish);
      if (shoulder) plant(side * (width / 2 - 0.14 - shoulder / 2), shoulder - 0.1);
      for (const dir of [-1, 1])
        place(dir < 0 ? "gate-west" : "gate-east", dir * (halfOpening + span / 2), span, [wall]);
    } else if (pick("hedge") < detail * 0.75) plant(side * inner, half);
    return result;
  }
  if (rural) {
    if (pick("hedge") < 0.75) plant(side * inner, half);
    if (use === "tavern" || pick("rest") < 0.23) rest(-side * inner, half);
    else if (capacity >= 6.3 && pick("boundary") < 0.64)
      place("boundary", -side * (lobby + capacity / 2), capacity, [
        {
          classId: "fence",
          params: {
            survey: "[]",
            corner: 0,
            rise: 0,
            gate: false,
            opening: 0,
            bays: 3,
            pitch: 2,
          },
        },
      ]);
    return result;
  }
  const shade = () => {
    if (room >= 2.9) plant(-side * outer, room - 0.12);
    else if (!lit && pick("shade") < 0.75) plant(side * inner, half);
  };
  // A collector's service cadence is shared by both sides, not by all
  // similarly named streets. The first served lot on a block is downstream
  // of the kerb return. Residential, mixed and park destinations retain a
  // promoted stop. Never install it on service courts and elevated ramps.
  const cadence = lot.density >= 0.7 ? 3 : 4;
  const phase = Math.floor(dice(seed, corridor + ":service") * cadence);
  if (
    major &&
    !lot.court &&
    !lot.exposed &&
    station === 0 &&
    (block + phase) % cadence === 0 &&
    lot.kerbReach > 0 &&
    band >= 1.8 &&
    half >= 5.6 &&
    (use === "commercial" || use === "apartment" || park)
  ) {
    // The seats are nested under the canopy facing the arriving curb;
    // there is no lean rail. The sign is upstream, outside the eave.
    shade();
    const x = -side * inner;
    place("platform", x + 0.47, 4.3, [{ classId: "shelter" }], 0, 0, true);
    const roof = result.at(-1)!;
    // No planted sockets move: only the unused band before the existing
    // soil bed can extend a stop on a busier frontage. Respect stair runs.
    const bay = !lot.isolatedWalk && boardingBay({
      context: lot.context, density: lot.density, center: lot.centerScore,
      destination: use, room, band, extend: !spur && !twin, outside: side === 1 ? -1 : 1,
    });
    if (bay) {
      const centre = -side * (lobby + bay.span / 2);
      roof.boarding = { clearAxis: bay.clearAxis, slots: bay.fittings.map(p => ({
        id: id + ":" + p.id,
        at: offset(at, yaw, centre + p.x, depth / 2 + clearWalk + band / 2 + p.z),
        width: p.width, depth: p.depth, options: [p.offer], step, ...(p.turn !== undefined && { turn: p.turn }),
        streetside: "platform",
      })) };
    }
    place("waiting", x + 0.47, 2.8, [{ classId: "bench" }], 0, 0, true);
    place(
      "stop",
      x - 2.23,
      1.04,
      [{ classId: "traffic-sign", params: { symbol: "bus-stop" } }],
      -Math.PI / 2,
      0,
      true,
    );
    return result;
  }
  const draw = pick("destination");
  const detail = lot.context.urbanDetail ?? 1;
  // Leave service and crossing addresses alone. A billboard uses one
  // bounded kerb bay facing the road, never the clear pedestrian lane.
  if (
    use === "commercial" &&
    !lot.exposed &&
    !lot.court &&
    lot.kerbReach > 0 &&
    half >= 3.5 &&
    band >= 1.15 &&
    (lot.context.gothic ?? 0) < 0.6 &&
    pick("poster") < (major ? 0.56 : 0.23) * detail
  ) {
    const tall = lot.centerScore > 0.58 && pick("vertical") < 0.47;
    const summit = pick("travel") < 0.5;
    const warm = (lot.context.warmth ?? 0.5) > 0.6;
    const coast = pick("waterfront") < (warm ? 0.75 : 0.25);
    const art = tall ? "skyline" : summit ? (coast ? "coast" : "summit") : "festival";
    const width = tall ? 3.25 : Math.min(5, Math.floor((half - 0.1) * 4) / 4);
    // Deal from the outside in. A broad poster next to the doorstep
    // competes with the entrance sign even if the supports clear the
    // pedestrian line. Leave the same corner/stop reserve and keep the
    // whole tree socket in the remainder, not on the entry axis.
    const span = width + 0.1;
    const spare = capacity - span;
    if (spare >= 2.9) plant(-side * (lobby + spare - 1.45), 2.78);
    else if (twin) plant((doorHalfWidth + lobby) / 2, 2.78);
    place("billboard", -side * (lobby + spare + span / 2), span, [
      {
        classId: "advertising-board",
        params: {
          width,
          height: tall ? 4.25 : 2.25,
          artwork: art,
          pair: width >= 4.75 && major,
          clearance: tall ? 2.2 : major ? 3.9 : 2.9,
          blue: tall
            ? 0x383958
            : art === "festival"
              ? 0x943b39
              : art === "coast"
                ? 0x17667d
                : 0x164533,
          warning: tall ? 0xf88a3f : art === "summit" ? 0xdf6b38 : 0xfaca50,
        },
      },
    ]);
    return result;
  }
  shade();
  // A shop needs cycle parking; a threshold on a factory does not need a
  // bench, a memorial or a shelter. Leave some frontages completely quiet.
  if (park || (use === "apartment" && draw < 0.63) || (use === "commercial" && draw < 0.35))
    rest(-side * inner, half);
  else if (use === "commercial" && draw < 0.8 && !lot.exposed)
    place("cycles", -side * inner, half, [{ classId: "cycle-rack" }]);
  else if (use !== "industrial" && draw < 0.86)
    place("flowers", -side * inner, half, [{ classId: "planter" }]);
  if (room >= 2.9 && !park && use === "commercial" && pick("entry") < 0.42)
    place("flowers-inner", side * inner, half, [{ classId: "planter" }]);
  return result;
}
