import { turnBayWidthAt, type TurnBay } from "@scenurgy/routes-pack/roadway";
import { fitTurnBays } from "./turn-bay-sites";
import { widenCollector } from "./arterial";
import { preserveFuelAccess, type FuelAccessGuard } from "./arterial-access";
import { laneEnvelope } from "../core/era";
import { riverStreets } from "./river";
import { depotFootprint } from "./depot";
import { authoredDepotCampuses, depotCampusOccupies, depotCampusReserves } from "./depot-campus";
import { streetAccess } from "./access";
import type { Bounds, Issue, Reservation, Surface, XZ } from "../contracts";
import { inBounds } from "../core";
import { expand, touches } from "../core/spatial";
import { districts, roadY, type Run, type District, type SurveyInput } from "./district";
import { address, corners, distance, heading, hits, interpolate, offset, relative, sweep } from "./metric";
import { station, stitch, strokes, subdivide } from "./strokes";
import type { RoadPiece, RouteSpec, StreetLink, Sweep } from "./types";

import { tramPlan, spanCourse, hubCourses } from "./transit";
import { localJunctionRadiusLimit, shareStaggeredThroat, trim, type Junction } from "./junction";
import { fitAcuteAprons } from "./acute-apron";
import { allocate, raisedCrossingAperture } from "./projection";
import { turnHeadClaims } from "./turn-head";
import { closeInterruptedStreets } from "./local-reconnect";
import { fitAnnularJunctions } from "./roundabout-sites";
import { fitChannelizedJunctions } from "./channelized-sites";
import { stockRoadSpan } from "./bridge-datum";

/** @param first - Lower survey station. @param last - Upper survey station.
 * @param length - Length of the uncut source chord. @param at - World station evaluator.
 * @param surface - Signed shoreline in metres. @param toe - Bearing reach beyond freshwater.
 * @returns Consecutive structural intervals. Detect a crossing at the centre
 * line, then carry the deck over each sloping bank. A wet coarse boundary
 * cannot convert two complete 108 m intervals into an oversized bridge.
 * A close pair of crossings shares a deck instead of a sliver of asphalt. */
function shore(
  first: number,
  last: number,
  length: number,
  at: (s: number) => XZ,
  surface: Surface,
  toe: number = stockRoadSpan.bankToe,
) {
  // Marine profiles have a longer, gentler sand shelf than inland water.
  // Only pay for the additional shore survey near a marine crossing.
  const middle = at((first + last) / 2);
  const bank = (surface.seaDistance?.(middle) ?? Infinity) <= (last - first) / 2 + 35 ? 32 : toe,
    minLength = 3;
  const dry = { start: first, end: last, wet: false };
  if (surface.wetDistance(at((first + last) / 2)) > (last - first) / 2 + bank + minLength)
    return [dry];
  const lo = Math.max(0, first - bank - minLength),
    hi = Math.min(length, last + bank + minLength);
  const spans: { start: number; end: number; wet: boolean }[] = [];
  const n = Math.ceil((hi - lo) / 1.25);
  let previous = lo,
    submerged = surface.wetDistance(at(lo)) < -0.001,
    entered = lo;
  const add = (end: number) => {
    const start = Math.max(first, entered - bank),
      stop = Math.min(last, end + bank);
    if (stop <= start) return;
    const prev = spans.at(-1);
    if (prev && start - prev.end < minLength) prev.end = stop;
    else spans.push({ start, end: stop, wet: true });
  };
  for (let i = 1; i <= n; i++) {
    const current = lo + ((hi - lo) * i) / n;
    const next = surface.wetDistance(at(current)) < -0.001;
    if (next !== submerged) {
      // Locate the bank to below one millimetre irrespective of river skew.
      let a = previous,
        b = current;
      for (let k = 0; k < 11; k++) {
        const mid = (a + b) / 2;
        if (surface.wetDistance(at(mid)) < -0.001 === next) b = mid;
        else a = mid;
      }
      if (next) entered = (a + b) / 2;
      else add((a + b) / 2);
      submerged = next;
    }
    previous = current;
  }
  if (submerged) add(hi);
  const result: typeof spans = [];
  let cursor = first;
  for (const interval of spans) {
    // A tiny dry tail remains on structure. A tiny continuation from the
    // neighbour can instead be carried by the bank, not by a lone pier.
    if (interval.end - interval.start < minLength && last - first >= 2 * minLength) continue;
    if (interval.start - cursor < minLength) interval.start = cursor;
    if (last - interval.end < minLength) interval.end = last;
    if (cursor < interval.start) result.push({ start: cursor, end: interval.start, wet: false });
    result.push(interval);
    cursor = interval.end;
  }
  if (cursor < last) result.push({ start: cursor, end: last, wet: false });
  return result;
}

/** @param run - Road classification. @param bridge - Length on structure, 0 for grade.
 * @param reversed - A hub points outward, so the upstream approach swaps banks.
 * @param rails - Service membership retains the original cross-section.
 * A dry authored viaduct can partition existing lanes without moving the cut.
 * @returns Cross-section stock with metre-scale bearing pitch, fixed on
 * the same bed datum even if a bank interrupts one of the end approaches. */
function section(
  run: Run, bridge: number, reversed: boolean,
  rails?: { readonly roadBands?: true; readonly garage?: true },
) {
  // A certified freshwater crossing of a rural link keeps exactly the
  // motor section that arrives from both banks. Adding default urban
  // sidewalks to a 7 m deck silently drops one of its opposing lanes.
  // The native outer parapets and whole structural width are unchanged.
  const ruralDeck = bridge > 0 && run.source.startsWith("~auto:rural-road:town-pair:") &&
    run.walks?.[0] === 0 && run.walks[1] === 0;
  const walks = !rails && (!bridge || ruralDeck) ? run.walks : undefined;
  return {
    width: run.width,
    ...(walks && { walks: reversed ? [walks[1], walks[0]] as const : walks }),
    ...(!bridge && !run.transitOnly && !run.use && !rails?.garage && rails?.roadBands &&
      { raisedTramRoadBands: true as const }),
    ...(run.transitOnly && { transitOnly: true as const }),
    ...(run.use && { use: run.use }),
    ...(bridge > 0 && {
      // A district-scale truss uses paired bearings on both sides of
      // the channel spine. Keep an even count of piers: no pile on
      // the thalweg. Approach pads never acquire structural stock.
      deck: run.throughTruss
        ? {
            piers: Math.min(10, Math.max(4, 2 * Math.ceil((bridge / 29 - 1) / 2))),
            baseY: -16,
            beam: 1.15,
            truss: 3.6,
          }
        : { piers: Math.min(5, Math.floor(bridge / 21)), baseY: -16 },
    }),
  };
}

/** @param run - Active straight edge. @param nodes - Incident junction trims.
 * @param surface - Hydrology query. @param area - Visibility extent.
 * @param issues - Disconnected mandatory stroke diagnostics.
 * @param tram - Authored and automatic service membership.
 * @returns Localized intervals. The count derives from the full, uncut
 * segment. Dot-project only this page into its interval series: no march
 * from the world origin, nor one iteration per kilometre of distant line. */
function runsFor(
  run: Run,
  nodes: Map<string, Junction>,
  surface: Surface,
  area: Bounds,
  issues: Issue[],
  tram: ReturnType<typeof tramPlan>["plan"],
  turnBay?: TurnBay & {readonly width:number},
) {
  const out: RoadPiece[] = [];
  const len = distance(run.a, run.b);
  const start = run.overRiver?.[0] ?? nodes.get(station(run.a))?.radius ?? 0,
    end = run.overRiver?.[1] ?? nodes.get(station(run.b))?.radius ?? 0;
  if (len - start - end < 2) {
    if (hits(area, run))
      issues.push({
        code: "unsupported",
        source: run.source,
        bounds: run.bounds,
        message:
          "No physical room between road junctions; lengthen the segment or separate the strokes.",
      });
    return out;
  }
  const base = run.baseline ?? run;
  const length = distance(base.a, base.b);
  const yaw = heading(base.a, base.b);
  const at = (s: number) => interpolate(base.a, base.b, s / length);
  const lower = distance(base.a, run.a) + start,
    upper = distance(base.a, run.b) - end;
  // Only stations within this page halo are enumerated. Both the phase
  // and identifier survive a remote crossing being culled from the map.
  // Keep the bearing rhythm of a bounded single river span independent of
  // arbitrary course cuts. Each dry ramp and the deck remain separate assets.
  const unit = turnBay || run.overRiver || upper - lower < 6 ? length + 1 : stockRoadSpan.interval;
  const pos = relative(base.a, yaw, interpolate(area.min, area.max, 0.5)).z;
  const reach = distance(area.min, area.max) / 2 + run.radius + 5;
  const lo = Math.max(Math.floor(lower / unit), Math.floor((pos - reach) / unit));
  const hi = Math.min(Math.floor(upper / unit), Math.floor((pos + reach) / unit));
  for (let i = lo; i <= hi; i++) {
    let left = Math.max(lower, i * unit),
      right = Math.min(upper, (i + 1) * unit);
    if (right - left < 3 && upper - lower >= 6) continue;
    if (left - lower < 3) left = lower;
    if (upper - right < 3) right = upper;
    if (right <= left || !hits(area, sweep(at(left), at(right), run.radius + 0.5))) continue;
    const intervals =
      run.hard || run.overRiver
        ? shore(left, right, length, at, surface, run.overRiver ? 20 : stockRoadSpan.bankToe)
        : [{ start: left, end: right, wet: false }];
    for (const span of intervals) {
      const metres = span.end - span.start;
      const a = at(span.start),
        b = at(span.end);
      if (run.overRiver && !hits(area, sweep(a, b, run.radius + 0.5))) continue;
      const track = tram.get(run);
      const route: RouteSpec = {
        ...(turnBay && {turnBay}),
        ...(track && {
          tram: [
            {
              ...spanCourse(track, span.start, span.end, lower, upper),
              ...(run.transitOnly && { reserved: true as const }),
            },
          ],
        }),
        nodes: [
          { x: 0, y: 0, z: -metres / 2 },
          { x: 0, y: 0, z: metres / 2 },
        ],
        links: [{ from: 0, to: 1, ...section(run, span.wet ? metres : 0, false, track),
          ...(turnBay && {width:turnBay.width,pocketApproach:true as const}) }],
      };
      out.push({
        source: run.source,
        id: address(base.id, station(a), station(b)),
        classId: span.wet ? "bridge" : "road",
        at: { ...at((span.start + span.end) / 2), y: roadY },
        yaw,
        route,
      });
    }
  }
  return out;
}

/** @param point - Local hub. @param surface - Hydrology profile.
 * @param plan - Transit membership. @param issues - Insufficient clearance.
 * @param input - Optional authoritative survey for a possibly raised crossing.
 * @returns The actual native road mouth geometry between the cut intervals. */
function hub(
  point: Junction,
  surface: Surface,
  plan: ReturnType<typeof tramPlan>["plan"],
  issues: Issue[],
  input?: SurveyInput,
): RoadPiece {
  const { p, radius, arms } = point;
  const first = arms[0];
  if (!first) throw new Error("No incident street");
  const yaw = first.angle;
  const water = surface.wetDistance(p) < 0;
  const nodes: RouteSpec["nodes"][number][] = [
    { x: 0, y: 0, z: 0, ...(water && { supportY: -16 }),
      ...(point.nativeSetback !== undefined && { setback: point.nativeSetback }),
      ...(point.annularApron !== undefined &&
        { roundaboutRadius:point.annularApron, roundaboutAnnular:true as const }) },
  ];
  const links: StreetLink[] = [];
  for (const { angle, run, toward } of arms) {
    const v = offset({ x: 0, z: 0 }, angle - yaw, 0, radius);
    links.push({ from: 0, to: nodes.length, ...section(run, water ? radius : 0, toward === run.a, plan.get(run)),
      ...(point.leftTurnPocket===links.length && {pocketApproach:true as const}) });
    nodes.push({ ...v, y: 0 });
  }
  const tram = hubCourses(plan, arms, nodes.slice(1), p, issues, input && (course => {
    const owner = input.surveyAt?.(p);
    const land = owner?.surface ?? surface;
    const map = owner?.map ?? input.map;
    const protectedLand = owner?.protectedLand ?? input.protectedLand;
    const full = radius * 2 + 8;
    // One stable owner surveys both landings. Relief would be sampled at
    // different vertices by the deck and roadway; a shoreline may need
    // shared bridge stock. Neither case gets the flat apron clearance.
    if (map.context?.urbanRelief || map.features.some(f => f.context?.urbanRelief) ||
        land.wetDistance(p) <= Math.SQRT2 * full / 2 ||
        protectedLand?.(corners(p, yaw, full, full))) return;
    return raisedCrossingAperture({ nodes, links, tram: [course] },
      input.contextAt?.(p) ?? map.context ?? {}, course);
  }));
  return {
    source: first.run.source,
    id: address("hub", station(p)),
    classId: "junction",
    at: { ...p, y: roadY },
    yaw,
    route: { nodes, links, ...(tram.length && { tram }), ...(point.rightTurn && { slipLane: point.rightTurn }),
      ...(point.leftTurnPocket!==undefined && {leftTurnPocketArm:point.leftTurnPocket}) },
    ...(point.junctionFootprint && { junctionFootprint: point.junctionFootprint }),
  };
}

/** @param piece - Local route. @returns Sweep intervals at most 9 m long.
 * Bends are sampled from a circular arc, not its chord. Adding the chord
 * error to each radius conservatively covers the true outer edge. */
export function intervals(piece: RoadPiece): Sweep[] {
  const result: Sweep[] = [...(piece.junctionFootprint ?? [])];
  const circle=piece.route.nodes[0];
  if (circle?.roundaboutAnnular && circle.roundaboutRadius!==undefined) {
    // Radial arms alone don't cover a circular road between them. Include
    // the central physical lease so yards and foundations cannot overlap it.
    result.push(sweep(piece.at,piece.at,circle.roundaboutRadius+7.35));
  }
  for (const edge of piece.route.links) {
    const a = piece.route.nodes[edge.from],
      b = piece.route.nodes[edge.to];
    if (!a || !b) throw new Error("Unresolved network port");
    const angle = ((edge.bend ?? 0) * Math.PI) / 180,
      chord = distance(a, b);
    const n = Math.ceil(chord / 9);
    const radius = angle ? chord / (2 * Math.sin(angle / 2)) : 0;
    const start = heading(a, b) - angle / 2;
    function sample(t: number) {
      if (!a || !b) throw new Error("Missing station");
      const v = angle
        ? offset(a, start, radius * (1 - Math.cos(angle * t)), radius * Math.sin(angle * t))
        : interpolate(a, b, t);
      return offset(piece.at, piece.yaw, v.x, v.z);
    }
    let prev = sample(0);
    const padding=Math.abs(radius)*(1-Math.cos(angle/(2*n)))+(edge.deck ? .25 : .12);
    const bay=piece.route.turnBay;
    const widthAt=(i:number)=>bay?turnBayWidthAt(edge.width,bay,(bay.end==="start"?i:n-i)*chord/n):edge.width;
    for (let i = 1; i <= n; i++) {
      const p = sample(i / n);
      result.push(sweep(prev,p,Math.max(widthAt(i-1),widthAt(i))/2+padding));
      prev = p;
    }
  }
  return result;
}

/** This survey has no water links of its own. A bridge decision can inspect the
 * two receiving neighbourhoods without recursing into another bridge or page. */
function bed(input: SurveyInput, surface: Surface, issues: Issue[]) {
  const drawing = strokes(input);
  const { towns, runs, exchanges } = districts(input, surface, drawing);
  // A signed and accessible transport plot outranks an inferred local
  // frontage, but not any user-authored course or a primary route/portal.
  const campuses = authoredDepotCampuses(input, surface, drawing,
    [...runs.filter(r => r.socket || r.use || r.width >= 17), ...exchanges.flatMap(intervals)]);
  const free = campuses.length ? runs.filter(r =>
    !campuses.some(site => depotCampusOccupies(site, r))) : runs;
  const survey = campuses.length ? { ...input,
    reservations: [...input.reservations, ...campuses.flatMap(depotCampusReserves)],
  } : input;
  const motor = campuses.map(c => c.campus.motor);
  const terminals = campuses.length ? new Set(campuses.map(c => station(c.siding.a))) : undefined;
  const { linked, kept } = stitch(motor.length ? [...drawing, ...motor] : drawing, towns, free, survey, surface, terminals);
  // Fit optional feeders on the remaining original motor graph, not the
  // exclusive service driveway ending at the fenced gate.
  const { legs, taps } = streetAccess(survey, motor.length ? linked.filter(r => !motor.includes(r)) : linked, free, kept, surface);
  const edges = subdivide(input, linked, issues, taps);
  for (const run of kept) {
    if (!run.tap) {
      edges.push(run);
      continue;
    }
    // Split only for pavement projection. Frontage and tram routing refer
    // to the original collector, as with taps on an authored avenue.
    const baseline = { id: run.id, a: run.a, b: run.b };
    edges.push(
      { ...run, ...sweep(run.a, run.tap, run.radius), baseline },
      { ...run, ...sweep(run.tap, run.b, run.radius), baseline },
    );
  }
  edges.push(...legs);

  const area = expand(input.bounds, 80);
  const {
    plan: tram,
    depots,
    spans,
  } = tramPlan(input, surface, towns, drawing, edges, expand(area, 110), issues, campuses);
  for (const d of depots) edges.push(d.siding);
  edges.push(...spans);
  return { edges, towns, kept, exchanges, area, tram, depots, original: free, survey };
}

/** The existing physical graph, without any adaptive traffic capacity. */
function groundGraph(input: SurveyInput, surface: Surface, issues: Issue[]) {
  const plan = bed(input, surface, issues);
  const { towns, kept, edges, exchanges, tram, original, survey } = plan;
  if (towns.length) edges.push(...riverStreets(input, surface, bed));
  return {
    ...plan,
    edges: closeInterruptedStreets(
      survey,
      surface,
      original,
      kept,
      edges,
      tram,
      exchanges.flatMap(intervals),
    ),
  };
}

/** @param input - Page-local map and exact obstacle set. @param surface - Shared bed.
 * @returns Local land partition, retained street frontages, and complete
 * native route requests. Owners and their immediate neighbours use precisely
 * the same topology. No mesh buffers are allocated during this stage. */
export function streets(
  input: SurveyInput,
  surface: Surface,
): ReturnType<typeof projectGraph> {
  const issues: Issue[] = [];
  const original = groundGraph(input, surface, issues);
  const edges = widenCollector(
    input,
    original.towns,
    original.edges,
    (r) => original.tram.has(r),
    (survey, land) => {
      const local = groundGraph(survey, land, []);
      let known: FuelAccessGuard | undefined;
      return {
        edges: local.edges,
        exchanges: new Set(local.exchanges.map((p) => p.source)),
        rail: (r) => local.tram.has(r),
        protectedSweeps: [
          ...local.exchanges.flatMap(intervals),
          ...local.depots.map((d) => depotFootprint(d).run),
        ],
        survey: local.survey,
        surface: land,
        keepsAccess: (roads, mouths) =>
          (known ??= preserveFuelAccess(
            local.survey,
            land,
            local.edges.length,
            () =>
              projectGraph(survey, land, [], local, local.edges, local.kept),
          ))(roads, mouths),
      };
    },
  );
  // The same admitted section sets the real vehicle verge and the land
  // survey. A stale 10.6 m frontage against 18 m pavement erases lots.
  const admitted =
    edges === original.edges
      ? undefined
      : new Map(
          edges.flatMap((r, i) =>
            r === original.edges[i] ? [] : [[r.id, r] as const],
          ),
        );
  const kept = admitted?.size
    ? original.kept.map((r) => admitted.get(r.id) ?? r)
    : original.kept;
  return projectGraph(input, surface, issues, original, edges, kept);
}

function projectGraph(
  input: SurveyInput,
  surface: Surface,
  issues: Issue[],
  plan: ReturnType<typeof groundGraph>,
  edges: readonly Run[],
  kept: readonly Run[],
) {
  const { towns, exchanges, area, tram, depots } = plan;
  const nodes = trim(edges);

  shareStaggeredThroat(nodes, edges, (edge, a, b) => {
    const middle = interpolate(a.p, b.p, .5);
    // No overlays on an authored rail, marine approach, elevated street,
    // inherited terrain fit, or another region's crossing rules. Sampling
    // both ports and the sketched connector keeps seam owners in agreement.
    for (const [p, reach] of [[a.p, a.radius], [middle, edge.radius], [b.p, b.radius]] as const) {
      const c = input.contextAt?.(p);
      if (c?.region !== "russia" || (c.era ?? "modern") !== "modern" || (c.scifi ?? 0) > .65 ||
          (c.urbanRelief ?? 0) !== 0 || surface.wetDistance(p) <= reach + edge.radius + 2)
        return false;
    }
    if (input.protectedLand?.(laneEnvelope(edge.a, edge.b, edge.radius, .75))) return false;
    const c = input.contextAt?.(middle);
    const motorLanes = (r: Run) => allocate({ from: 0, to: 1, width: r.width,
      ...(r.walks && { walks: r.walks }) }, c).lanes;
    const throughLanes = motorLanes(edge);
    // Four- and six-lane avenues have the same raised-footway depth and
    // two-way two-lane side roads. The common bounded mouth allowance is
    // measured along the approach, independent of the preserved lane width.
    if (throughLanes !== 4 && throughLanes !== 6) return false;
    for (const n of [a, b]) {
      if (n.arms.some(({ run }) => tram.has(run)) ||
          n.arms.filter(({ run }) => run.source === edge.source && motorLanes(run) === throughLanes).length !== 2 ||
          n.arms.filter(({ run }) => run.source !== edge.source && motorLanes(run) === 2).length !== 1)
        return false;
    }
    return true;
  });
  fitAcuteAprons(input, surface, nodes, edges, (run) => tram.has(run),
    (node) => hub(node, surface, tram, []), issues);
  const stock = [...exchanges.flatMap(intervals), ...depots.map(d=>depotFootprint(d).run)];
  fitAnnularJunctions(nodes, edges, input, surface, r=>tram.has(r), stock,
    n=>hub(n,surface,tram,[]));
  fitChannelizedJunctions(nodes, edges, input, surface, r=>tram.has(r), stock,
    n=>hub(n,surface,tram,[]));
  const pockets=fitTurnBays(nodes,edges,input,surface,r=>tram.has(r),stock,
    n=>hub(n,surface,tram,[]));
  const pieces: RoadPiece[] = [...exchanges];
  for (const n of nodes.values()) {
    if (n.radius > 0 && n.radius < localJunctionRadiusLimit &&
        inBounds(expand(area, n.radius + 15), n.p)) {
      pieces.push(hub(n, surface, tram, issues, input));
    }
  }
  // Do not infer parcel access from a route name, a raw diagonal or a
  // missing grid edge. Only a surviving at-grade length can serve a door.
  const fronts = new Map<RoadPiece, District>();
  const estateFeeders = new Set<RoadPiece>();
  for (const edge of edges) {
    if (!hits(area, edge)) continue;
    const spans = runsFor(edge, nodes, surface, area, issues, tram, pockets.get(edge));
    pieces.push(...spans);
    if (edge.frontage && edge.district)
      for (const piece of spans) {
        fronts.set(piece, edge.district);
        if (edge.frontage === "estate-feeder") estateFeeders.add(piece);
      }
  }
  if (pieces.length > 640) throw new RangeError("Active street work exceeds the page budget");
  // Elect one physical finish for a whole socket assembly in Near and
  // Horizon. Clip only after the query: a street pivot may be modern while
  // one end of that same section crosses a thin historical district.
  const heritage = new Set<string>();
  const paved = pieces.flatMap((piece) => {
    const runs = intervals(piece);
    const land = input.protectedLand;
    if (land && runs.some(({ a, b, radius }) => land(laneEnvelope(a, b, radius, 0.5))))
      heritage.add(piece.id);
    return runs.filter((run) => touches(run.bounds, area)).map((run) => ({ id: piece.id, run }));
  });
  for (const site of depots) paved.push(depotFootprint(site));
  for (const { piece, head, run } of turnHeadClaims(pieces, nodes, paved, input, surface)) {
    const route = { ...piece.route, turnHeads: [...(piece.route.turnHeads ?? []), head] };
    // Keep existing piece identity for its frontage and estate-feeder maps.
    Object.assign(piece, { route });
    paved.push({ id: piece.id, run });
  }
  return { towns, kept, pieces, issues, paved, depots, fronts, estateFeeders, heritage };
}

/** @param input - Bounded page atmosphere and obstacles. @param surface - Wet query.
 * @param options - Hard pins check the drawing only; optional quotas can seek
 * an unoccupied slot between inferred streets. @returns Per-interval bounds. */
export function streetReservations(
  input: SurveyInput,
  surface: Surface,
  options: { authoredOnly?: boolean; keepStreetSweep?: true } = {},
): readonly Reservation[] {
  if (!options.authoredOnly)
    return streets(input, surface).paved.map(({ id, run }) => ({ id, bounds: run.bounds }));
  const out: Reservation[] = [];
  const measured = options.keepStreetSweep
    ? new Set(input.map.features.flatMap(f => f.kind === "line" && f.role === "road" && !(f.height ?? 0)
      ? [f.id] : []))
    : undefined;
  for (const run of strokes(input)) {
    if (run.source.startsWith("~auto:")) continue;
    const len = distance(run.a, run.b),
      n = Math.ceil(len / 6);
    const at = relative(
      run.a,
      heading(run.a, run.b),
      interpolate(input.bounds.min, input.bounds.max, 0.5),
    ).z;
    const reach = distance(input.bounds.min, input.bounds.max) / 2 + 80;
    const hi = Math.min(n - 1, Math.floor(((at + reach) * n) / len));
    for (let i = Math.max(0, Math.floor(((at - reach) * n) / len)); i <= hi; i++) {
      const seg = sweep(
        interpolate(run.a, run.b, i / n),
        interpolate(run.a, run.b, (i + 1) / n),
        run.radius,
      );
      out.push({ id: run.id, bounds: seg.bounds,
        ...(measured?.has(run.source) && { streetSweep: seg }),
      });
    }
  }
  return out;
}
