import { regionalAsphalt, streetFinish, streetPaint } from "./street-finish";
import { hubOutlets, railDeck } from "./rail-deck";
import {
  planNetwork,
  offerRoundabout,
  offerChannelizedTurn,
  projectInterchange,
  projectTurnBay,
  junctionPavedFootprint,
  raisedRailMotorPartition,
  roadSettings,
  type RoadLink,
  type RoadNetwork,
  type RoadEdits,
  type RoadSurfaceLook,
} from "@scenurgy/routes-pack/roadway";
import type { Context, Lod, ResolveRequest } from "../contracts";
import type { RouteSpec, StreetLink, TramCourse } from "./types";

type RoadSectionEdit = NonNullable<RoadLink["section"]>;
// Unlike an authored section override, every allocation fills these five
// measurements before downstream clearance checks inspect the actual lanes.
type AllocatedStreet = RoadSectionEdit & Required<Pick<
  RoadSectionEdit, "lanes" | "laneWidth" | "shoulder" | "walkLeft" | "walkRight"
>>;

/**
 * @param span - Directed road use and the Director's full corridor width.
 * @param context - Local occupation. A blank scope preserves the general street.
 * @returns A physical cross-section whose total is exactly that width.
 * Keep two walks unless the corridor has a signed local survey. Shared lanes
 * still have a real 1.8 m minimum driving surface, not two fictitious lanes.
 */
export function allocate(span: StreetLink, context?: Context): AllocatedStreet {
  const w = span.width;
  if (!Number.isFinite(w) || w < 2 || w > 30) throw new RangeError("Road corridor outside 2–30 m");
  if (span.use === "ramp") {
    // Budget the motor lane and lateral clearance together before choosing
    // the lane count. A van must fit between the edge lines; a shoulder is
    // not another lane. Never widen an invalid route past its reserved area.
    const lanes = Math.floor((w - 1.2 + 1e-8) / 3.6);
    if (!lanes) throw new RangeError("Motor ramp needs a 3.6 m lane and two 0.6 m margins");
    const laneWidth = Math.min(4, (w - 1.2) / lanes);
    return {
      lanes,
      laneWidth,
      shoulder: (w - lanes * laneWidth) / 2,
      walkLeft: 0,
      walkRight: 0,
      opposing: 0,
    };
  }
  if (marketTown(context) && !span.use && !span.transitOnly) {
    // The cart shares a lane with foot traffic. Two token strips on a
    // 5 m way would read as a miniature arterial. A wider fairway has
    // space for two stone standing places. Cap them at the old walk
    // plus shoulder width, so no street loses any usable central span.
    // Keep their outside edges on the very same sockets and lot line.
    const standing =
      w < 6.4 || context?.tradition === "rural-croft"
        ? 0
        : Math.min(2.25, Math.max(1, (w - 3.2) / 4));
    const aisle = w - 2 * standing;
    const lanes = Math.ceil(aisle / 6);
    return {
      lanes,
      laneWidth: aisle / lanes,
      shoulder: 0,
      walkLeft: standing,
      walkRight: standing,
      opposing: 0,
    };
  }
  const walk = span.use || w < 4 ? 0 : Math.min(2, (w - 3.2) * 0.25);
  const [walkLeft, walkRight] = span.walks ?? [walk, walk];
  const free = span.walks ? w - (walkLeft + walkRight) : w - 2 * walk;
  const shoulder = Math.min(span.use === "trunk" ? 0.3 : 0.25, (free - 1.8) / 2);
  const carriage = span.walks ? free - 2 * shoulder : w - 2 * (walk + shoulder);
  const lanes = Math.max(1, Math.round(carriage / 3.12));
  return {
    lanes,
    laneWidth: carriage / lanes,
    shoulder,
    walkLeft,
    walkRight,
    ...(lanes === 1 ? { opposing: 0 } : span.pocketApproach ? { opposing:.6 } : {}),
  };
}

/**
 * @param route - The complete local transfer assembly, in station indices.
 * A generated slip is internal to the exchange, never a loose terminal.
 * Starting on any of its ramps the other level must be able to return, even
 * when that return goes via another hub. Independent street sections and
 * arbitrary authored one-way graphs in Routes have no such constraint.
 */
function verifyTransfers(route: RouteSpec) {
  if (!route.links.some((span) => span.use === "ramp")) return;
  const through = new Set<number>();
  const outgoing = route.nodes.map(() => new Set<number>());
  const incoming = route.nodes.map(() => new Set<number>());
  for (const { from, to, use } of route.links) {
    outgoing[from]?.add(to);
    if (use === "ramp") {
      incoming[to]?.add(from);
      continue;
    }
    outgoing[to]?.add(from);
    through.add(from);
    through.add(to);
  }
  // A biarc can pass through a degree-two inflection. Follow the
  // one-in/one-out chain to a real receiving road, not a closed slip loop.
  // A fork or stub still needs actual merging stock at that station.
  function receives(n: number) {
    const passed = new Set<number>();
    while (!through.has(n)) {
      const next = outgoing[n];
      if (passed.has(n) || incoming[n]?.size !== 1 || next?.size !== 1) return false;
      passed.add(n);
      const [step] = next;
      if (step === undefined) return false;
      n = step;
    }
    return true;
  }
  for (const { from, to, use } of route.links) {
    if (use !== "ramp") continue;
    if (!receives(from) || !receives(to))
      throw new RangeError("Motor ramp needs a receiving street at each end");
    // At most 128 links in a native graph; no world or neighbour lookup.
    const reached = new Set([to]);
    for (const i of reached) {
      if (i === from) break;
      for (const n of outgoing[i] ?? []) reached.add(n);
    }
    if (!reached.has(from)) throw new RangeError("Motor ramp has no return route");
  }
}

/** The same snapped corner sectors as the native renderer. The fan
 * includes paved land between radial strips; it isn't a painted shoulder. */
export function streetJunctionFootprint(route: RouteSpec, context: Context) {
  return junctionPavedFootprint(graph(route, context), finish(context, route));
}

function marketTown(context?: Context) {
  return (
    context?.era === "medieval" &&
    (context.tradition === "timber-merchant" ||
      context.tradition === "warm-masonry" ||
      context.tradition === "rural-croft")
  );
}

/** @param route - Typed local station graph. @param context - Era and local section.
 * @returns A native, local-metre graph. */
function graph(route: RouteSpec, context: Context): RoadNetwork {
  const regional = regionalAsphalt(context);
  const section = (span: StreetLink) => {
    const shape = allocate(span, context);
    return regional ? { ...shape, ...streetPaint(context, span, shape) } : shape;
  };
  return {
    nodes: route.nodes.map(({ x, y, z, supportY, setback, roundaboutRadius, roundaboutAnnular }, i) => ({
      id: "n" + String(i),
      at: [x, y, z],
      ...(supportY !== undefined && { footY: supportY }),
      ...(setback !== undefined && { setback }),
      ...(roundaboutRadius !== undefined && { roundaboutRadius }),
      ...(roundaboutAnnular && { roundaboutAnnular }),
      ...(i === 0 && route.slipLane && { rightTurn: [`e${route.slipLane.edges[0]}`, `e${route.slipLane.edges[1]}`] as const }),
    })),
    edges: route.links.map((span, i) => ({
      id: "e" + String(i),
      from: "n" + String(span.from),
      to: "n" + String(span.to),
      ...(span.bend && { bend: span.bend }),
      ...(span.walks && span.walks[0] !== span.walks[1] && { centreReserve: true }),
      section: {
        ...section(span),
        ...(span.transitOnly && { stripe: 0, edgeLine: 0 }),
        ...(span.crossing && { crossing: 1 }),
      },
      ...(span.use === "ramp" && { oneWay: true }),
      ...(span.deck && {
        bridge: {
          piers: span.deck.piers,
          footY: span.deck.baseY,
          depth: 0.35,
          girderCount: span.deck.beam ? 5 : 2,
          girderDepth: span.deck.beam ?? 0.4,
          railHeight: 1,
          railRows: 2,
          panelLength: 5,
          pierWidth: span.deck.truss ? 1.45 : 1,
          ...(span.deck.truss && { trussHeight: span.deck.truss }),
          shaftSpread: span.deck.beam ? 0.5 : 0,
        },
      }),
    })),
    clearance: route.clearance ?? 4.5,
  };
}

/**
 * @param context - Local material axes, independent of the path topology.
 * @param route - Optional assembly for role selection in modern regional streets.
 * @param seed - World seed, shared with the distant survey.
 * @returns A common surface for the whole junction. Historical paving loses
 * contemporary line paint and electricity even if technical styling is inherited.
 */
export function finish(context: Context, route?: RouteSpec, seed = 0): RoadEdits {
  const age = context.era === "medieval";
  const tech = context.scifi ?? (context.era === "scifi" ? 0.8 : 0);
  const value = context.cost ?? 0.5;
  return {
    course: age ? "stone" : tech > 0.65 ? "concrete" : "asphalt",
    pavement: age ? 0x807469 : tech > 0.65 ? 0x647580 : 0x40444a,
    walkColor: age ? 0xada08e : 0xb9b7af,
    gradeLimit: 0.1,
    roughness: 0.93 - 0.18 * value,
    wear: 0.42 * (1 - value),
    stripe: age ? 0 : 0.13,
    // Ordinary permanently painted opposing lanes use the same white
    // pigment as the routes' other permanent dividing lines in this style.
    // This is a visual convention, not a temporary-marking or legal rule.
    ...(context.region === "russia" &&
      (context.era ?? "modern") === "modern" && {
        medianColor: 0xf2f2e5,
      }),
    ...(route &&
      regionalAsphalt(context) &&
      streetFinish(
        context,
        seed,
        route,
        route.links.map((span) => ({ span, section: allocate(span, context) })),
      )),
    emission: age ? 0 : tech * 0.64,
    ...(age && { edgeLine: 0 }),
    reflectorPitch: 0,
    crackDensity: 0,
    walkPitch: 2.4,
    ...(age && { jointPitch: 2, jointColumns: 3 }),
    // A 4 cm stone lip brings the market edge from +8 cm road grade to
    // the +12 cm public flags. Small courses, no bright concrete kerb.
    ...(marketTown(context) &&
      context.tradition !== "rural-croft" && {
        pavement: context.tradition === "warm-masonry" ? 0xa28665 : 0x847563,
        walkColor: 0x998973,
        curbColor: 0x786958,
        curb: 0.04,
        walkPitch: 1.2,
        jointPitch: 0.82,
        jointColumns: 7,
      }),
    // Along livestock lanes the track and the road share one grade.
    // A raised band would make a false threshold at a wide grant.
    ...(age &&
      context.tradition === "rural-croft" && {
        course: "clay" as const,
        pavement: 0xa58c68,
        curb: 0,
        jointColumns: 1,
        jointPitch: 0,
      }),
  };
}

/** @param route - The complete, unmodified native four-arm junction.
 * @param context - Its public street finish and section. @param rail -
 * A straight raised service across two of the surveyed mouths.
 * @returns Fractional rail interval over the entire internal motor/footway
 * fan. The outer lengths along the raised alignment carry only certified
 * motor bands beside the guideway. No curved, historic, overlapping or
 * unpartitioned stock is accepted in this secondary clearance test. */
export function raisedCrossingAperture(
  route: RouteSpec, context: Context, rail: TramCourse,
): readonly [number, number] | undefined {
  if ((context.era ?? "modern") !== "modern" || route.links.length !== 4 ||
      route.nodes.length !== 5 || route.nodes.some(n => n.y || n.supportY !== undefined ||
        n.setback !== undefined || n.roundaboutRadius !== undefined) ||
      route.links.some(l => l.from !== 0 || l.use || l.deck || l.walks || l.bend ||
        l.transitOnly || l.pocketApproach)) return;
  const length = Math.hypot(rail.b.x - rail.a.x, rail.b.z - rail.a.z);
  if (length < 2 || Math.hypot(rail.a.x + rail.b.x, rail.a.z + rail.b.z) > 1e-6) return;
  const x = (rail.b.x - rail.a.x) / length, z = (rail.b.z - rail.a.z) / length;
  const side = route.links.flatMap(link => link.raisedTramRoadBands ? [] : [route.nodes[link.to]]);
  const [a, b] = side;
  if (side.length !== 2 || !a || !b || Math.hypot(a.x + b.x, a.z + b.z) > 1e-6 ||
      Math.abs(a.x * x + a.z * z) > Math.hypot(a.x, a.z) * .42) return;
  // The non-reflex central fan is formed from the actual clipped road
  // and sidewalk socket edges, not the outer visibility setback.
  // Each fan face is triangular, so its axial extrema are these corners
  // or the hub origin. Any protruding rail over a side lane would also
  // invalidate the very same native motor partition used at projection.
  const { spans } = planNetwork(graph(route, context), roadSettings(finish(context, route)));
  let first = .5, last = .5, trackArms = 0;
  for (const [i, span] of spans.entries()) {
    if (route.links[i]?.raisedTramRoadBands) {
      const n = route.nodes[route.links[i].to];
      if (!n || Math.min(Math.hypot(n.x - rail.a.x, n.z - rail.a.z),
        Math.hypot(n.x - rail.b.x, n.z - rail.b.z)) > 1e-6 ||
        !raisedRailMotorPartition(span.p.lanes, span.p.laneWidth, true)) return;
      trackArms++;
    }
    const mouths = span.ports.filter(port => port.id === "start" || port.id.startsWith("start."));
    if (!mouths.some(port => port.surface === "road")) return;
    for (const port of mouths) for (const side of [-1, 1]) {
      const d = side * port.width / 2;
      const t = ((port.center[0] + port.right[0] * d - rail.a.x) * x +
        (port.center[2] + port.right[2] * d - rail.a.z) * z) / length;
      first = Math.min(first, t);
      last = Math.max(last, t);
    }
  }
  // A separate cross arm projecting outside the fan into either slab
  // socket removes the proof; do not extrapolate beyond this assembly.
  if (trackArms === 2 && first > 0 && last < 1) return [first, last];
  return;
}

/** Share the roadway builder's measured setup, not a second approximate
 * ring diameter. A candidate may never disable an otherwise valid junction. */
export function streetRoundaboutRadius(route: RouteSpec, context: Context) {
  return offerRoundabout(graph(route, context), { ...finish(context, route), crossDepth: 1.5 });
}

/** Measured before the three external road sockets are committed to the new setback. */
export function streetChannelizedWidth(route: RouteSpec, context: Context) {
  return offerChannelizedTurn(graph(route, context), { ...finish(context, route), crossDepth: 1.5 });
}

/** The world owner passes an already admitted pose, never an object control
 * or a signed-page index. Horizontal ownership is determined before lift. */
type StreetAppearanceAddress = Pick<ResolveRequest, "seed" | "routeTransform">;

/** A trimmed assembly shares one material context evaluated on its real
 * owner. Neither array/iteration order nor a far observer changes it. No
 * cut runs under rails; there is no evidence of a safe flange interval. */
function surfaceLook(
  route: RouteSpec,
  context: Context,
  address?: StreetAppearanceAddress,
): RoadSurfaceLook | undefined {
  const roadWear = context.roadWear ?? 0,
    wetness = context.wetness ?? 0;
  const world = address?.routeTransform;
  if (
    !address ||
    !world ||
    (!roadWear && !wetness) ||
    route.tram?.length ||
    route.links.some((e) => e.transitOnly)
  )
    return;
  return {
    roadWear,
    wetness,
    seed: address.seed,
    // Retain the original paired 13 cm line exclusion even when the
    // visible local road has thinner paint or none. Paint is not physics.
    ...(regionalAsphalt(context) && {
      paintReserve: 0.13 * 1.4,
      // A recent patch stays a little darker than the aged binder even
      // after rain. The native wear survey remains the sole patch owner.
      repairTone: 0.87 - 0.08 * roadWear,
    }),
    world,
    ...(world.verticalPostfit && !world.verifyLevelBed && { pooling: false as const }),
  };
}

/**
 * @param route - Worker-owned metre geometry. @param context - Surface controls.
 * @param lod - Native mesh detail, independent of physical clearance.
 * @param signal - Job cancellation before planning or mesh projection.
 * @param address - Optional owner pose and map seed, needed only for local road conditions.
 * @returns Native meshes and measured clearance, contact, port and slope
 * evidence. The route pack checks actual clipped mouths and pier footprints.
 * No SDK seal, renderer or legacy World generation operation is invoked.
 */
export function projectStreet(
  route: RouteSpec,
  context: Context,
  lod: Lod,
  signal?: AbortSignal,
  address?: StreetAppearanceAddress,
) {
  signal?.throwIfAborted();
  if (route.links.length === 1 && route.links[0]?.transitOnly) return railDeck(route, lod, signal);
  const network = graph(route, context);
  const edits = {
    ...finish(context, route, address?.seed),
    ...(route.links.some((link) => link.crossing) && { crossDepth: 1.5 }),
  };
  const { spans } = planNetwork(network, roadSettings(edits));
  // Validate graph size and node indices before traversing the transfer network.
  verifyTransfers(route);
  // The compact crossing has level sockets; the peak of its internal
  // 0.15 m smooth ramp is steeper than the ordinary path's centreline.
  let grade = route.priorityTable ? 1.5*0.15/2.8 : 0;
  for (const { path, p } of spans) {
    // The inner lane travels a shorter arc than the road centreline. Include
    // the full cross-section here, including the side with the longest walk.
    const half = p.lanes * p.laneWidth * 0.5 + p.shoulder + Math.max(p.walkLeft, p.walkRight);
    const run = path.length - ((Math.abs(path.bend ?? 0) * Math.PI) / 180) * half;
    grade = Math.max(grade, (Math.abs(path.rise ?? 0) * 1.5) / run);
  }
  // The clear walking surface and each rim must fit the actual
  // cross-section. A collector and a residential lane do not share one
  // nominal sidewalk width. Keep dimensions constant along each socket
  // pair and retain the total width, including narrow authored alleys.
  // Both sides of a fitted feeder zebra need the same lowered route
  // stock; the country's default optical footway does not grant access.
  const footway = (route.pairedLandings ||
    (regionalAsphalt(context) && context.urbanDetail !== 0))
    ? {
        road: 0.135 + 0.045 * (context.density ?? 0.7),
        garden: 0.065 + 0.025 * (context.cost ?? 0.5),
        ...(address?.routeTransform?.verticalPostfit && { postfit: true as const }),
      }
    : undefined;
  const separated = new Set<string>();
  if (context.era !== "medieval") for (const [i, link] of route.links.entries()) {
    const section = network.edges[i]?.section;
    if (link.raisedTramRoadBands && section?.lanes && section.laneWidth &&
        raisedRailMotorPartition(section.lanes, section.laneWidth, true)) separated.add("e" + String(i));
  }
  // Round only ordinary flat modern public collectors. Preserve transit,
  // junctions on structure, signed walks that decline the corner, giant
  // arterials and historical/custom assets. Both detail and LOD select
  // finishes independently of the physical curb return.
  const widest = Math.max(...route.links.map(link => link.width));
  const roundedCorners = (regionalAsphalt(context) || (context.region === "american" &&
      (context.era ?? "modern") === "modern" && (context.scifi ?? 0) <= .65)) &&
    (context.urbanRelief ?? 0) === 0 && !context.wetness && !context.roadWear &&
    widest >= 14 && widest <= 22 && (route.links.length === 3 || route.links.length === 4) &&
    route.links.every(l => l.from === 0 && !l.deck && !l.use && !l.bend && !l.transitOnly && l.width >= 8.8) &&
    route.nodes.every(n => n.supportY === undefined && n.setback === undefined && n.y === route.nodes[0]?.y) &&
    !route.tram?.length && !route.turnHeads?.length && !route.drives?.length && !route.priorityTable;
  const approach=route.turnBay && spans[0];
  if(route.turnBay && (!approach || spans.length!==1 || route.drives?.length ||
      route.turnHeads?.length || route.tram?.length || route.priorityTable || route.refuge))
    throw new RangeError("Turn pocket cannot replace a separately reserved road profile");
  const native = route.turnBay && approach
    ? projectTurnBay(approach.path,approach.p,route.turnBay,lod,signal,footway)
    : projectInterchange(
    network,
    edits,
    lod,
    signal,
    surfaceLook(route, context, address),
    route.drives,
    route.turnHeads,
    footway,
    { inferredArms: separated },
    route.links.length === 2 && separated.size === 2 &&
      !!route.tram?.some(t => t.hub && t.bend && t.height > 0),
    route.priorityTable,
    roundedCorners,
    route.refuge,
  );
  return {
    ...native,
    // The native observer assumes a concrete footway even for a stone
    // carriageway. These raised strips are ashlar; retain all face ranges.
    ...(marketTown(context) && {
      meshes: native.meshes.map((m) =>
        m.material === "routes:walk"
          ? { ...m, stock: "ashlar" as const }
          : m.material === "routes:joint"
            ? { ...m, stock: "stone" as const }
            : m,
      ),
    }),
    // Keep the physical namespace and the actual deformation mesh. Only
    // change the viewing recipe for the asphalt and its resurfaced islands.
    ...(regionalAsphalt(context) && {
      meshes: native.meshes.map((m) =>
        m.material === "routes:road" || m.material === "routes:repair" ||
        (footway && m.material === "routes:walk")
          ? { ...m, stock: "rolled-asphalt" as const }
          : m,
      ),
    }),
    ports: route.links.some((l) => l.transitOnly) ? hubOutlets(route, native.ports) : native.ports,
    grade,
  };
}
