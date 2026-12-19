import { laneEnvelope } from "../core/era";
import { workyardWalks } from "./workyard-walks";
import { avenueWalks } from "./avenue-walks";
import { localWalks } from "./local-walks";
import { weave } from "./weave";
import { contour, precinct } from "./contour";
import { fabric } from "./fabric";
import type { Area, Bounds, PageInput, Surface, XZ } from "../contracts";
import { boundsOf, dice, pointInPolygon, segmentDistance } from "../core";
import { expand, touches } from "../core/spatial";
import { collectorWidth, raisedCrossing, type Crossing } from "./interchange";
import {
  address,
  corners,
  distance,
  hits,
  interpolate,
  offset,
  relative,
  sweep,
  within,
} from "./metric";
import type { RoadPiece, StreetLink, Sweep } from "./types";
import { suburb } from "./suburb";
import { townGrain, type TownGrain } from "../core/town-grain";
import { clearsStreet, strokes } from "./strokes";
import { collectorRoom, station, trim } from "./junction";

type SurveyWindow = Pick<PageInput, "bounds" | "map" | "reservations" | "protectedLand" | "landUseCovers">;
export type SurveyInput = SurveyWindow & {
  readonly contextAt?: PageInput["contextAt"];
  /** Look up ground and source vectors at the owner's page. Never a generated
   * page: reading one observer must not enqueue or depend on another worker. */
  /** Shared map revision for a bounded, lazy, non-recursive district survey. */
  readonly transitAt?: (region: Bounds) => SurveyWindow & { readonly surface: Surface };
  readonly surveyAt?: (center: XZ) => SurveyWindow & { readonly surface: Surface };
};
export const roadY = 5.08;
/** Four 3.375 m traffic lanes, two 0.25 m shoulders and two 2 m walks
 * in the common provider; the centre divider is paint, not a raised island. */
const boulevardWidth = 18;
/** A linear demand before the junctions are physically trimmed. */
export interface Run extends Sweep {
  readonly walks?: StreetLink["walks"];
  readonly id: string;
  readonly source: string;
  readonly width: number;
  readonly use?: StreetLink["use"];
  readonly hard?: boolean;
  /** Owner-surveyed junction setbacks at the two ends of a local river crossing. */
  readonly overRiver?: readonly [number, number];
  /** District-scale through truss; never inferred from the length of a drawn road. */
  readonly throughTruss?: true;
  /** Passengers have a separate crossing only when both banks retain a road detour. */
  readonly transitOnly?: true;
  /** Original, uncut address: remote junctions cannot reset a local span. */
  readonly baseline?: { readonly id: string; readonly a: XZ; readonly b: XZ };
  /** Optional T-junction on a through street, not a new route stop. */
  readonly tap?: XZ;
  /** Realized frontage on a surviving diagonal or recovered straight lane;
   * neither grants a deed on the removed full grid chord. */
  readonly frontage?: "infill" | "estate-feeder";
  readonly socket?: boolean;
  readonly district?: District;
}
/** The frame is intrinsic to the whole polygon; no page-local random state. */
export interface District {
  readonly zone: Area;
  readonly fringe: ReturnType<typeof suburb>;
  readonly center: XZ;
  readonly yaw: number;
  readonly radius: number;
  readonly density: number;
  readonly pitch: number;
  readonly townGrain?: TownGrain;
  readonly preserveCore?: boolean;
  readonly crossing?: Crossing;
  readonly at: (i: number, j: number) => XZ;
}

/** @param zone - Possibly concave city. @returns A stable internal seed.
 * Use the widest centre-line interval if the AABB centre lies in a notch. */
function pole(zone: Area): XZ {
  const box = boundsOf(zone.points);
  const c = interpolate(box.min, box.max, 0.5);
  if (pointInPolygon(c, zone.points)) return c;
  const cuts: number[] = [];
  let prev = zone.points.at(-1);
  for (const p of zone.points) {
    if (prev && prev.z > c.z !== p.z > c.z)
      cuts.push(prev.x + ((p.x - prev.x) * (c.z - prev.z)) / (p.z - prev.z));
    prev = p;
  }
  cuts.sort((a, b) => a - b);
  let best = 0,
    anchor = c;
  for (let i = 1; i < cuts.length; i += 2) {
    const lo = cuts[i - 1],
      hi = cuts[i];
    if (lo !== undefined && hi !== undefined && hi - lo > best) {
      best = hi - lo;
      anchor = { x: (lo + hi) / 2, z: c.z };
    }
  }
  return anchor;
}

// The sampler or terrain identity belongs to one immutable map revision.
// Cache only the *pre-contour* coordinates. Local shore / relief samples
// are deliberately evaluated against the receiving page's own terrain.
// A bounded FIFO retains a few neighbourhoods without keeping old worlds.
interface Coordinates {
  rows: Map<number, Map<number, XZ>>;
  count: number;
}
const districtsBySession = new WeakMap<object, Map<string, Coordinates>>();
function coordinates(owner: object, id: string) {
  let plans = districtsBySession.get(owner);
  if (!plans) {
    plans = new Map();
    districtsBySession.set(owner, plans);
  }
  let store = plans.get(id);
  if (!store || store.count > 1536) {
    if (plans.size >= 20) {
      const oldest = plans.keys().next();
      if (!oldest.done) plans.delete(oldest.value);
    }
    store = { rows: new Map(), count: 0 };
    plans.set(id, store);
  }
  return store;
}

/** @param input - Page interest and exact obstacles. @param surface - Global land profile.
 * @param zone - One city or small settlement. @param roads - Existing corridors.
 * @returns One signed block lattice with smooth collector bends, axial and
 * local jitter. Warp is bounded so the inverse query needs only two extra
 * index steps, whether the city measures 200 m or two thousand kilometres. */
function frame(input: SurveyInput, surface: Surface, zone: Area, roads: readonly Run[]): District {
  const fringe = suburb(input.map, zone);
  const rand = (tag: string) => dice(input.map.seed, address(zone.id, tag));
  const center = pole(zone),
    box = boundsOf(zone.points);
  const size = Math.min(box.max.x - box.min.x, box.max.z - box.min.z);
  const radius = Math.max(1, size * 0.5);
  const form = zone.role === "city" ? townGrain(input.map.seed, zone.id, input.map.context) : undefined;
  // The macro polygon rotates +X toward +Z, opposite to the street
  // frame's yaw convention. A linear town aligns its retained collectors
  // with the same long axis, not more parallel roads clipped out of its sides.
  const macroAxis = form === "linear" ? dice(input.map.seed, zone.id + ":yaw") * Math.PI * 2 : 0;
  const yaw = form === "linear"
    ? ((-macroAxis % Math.PI + 1.5 * Math.PI) % Math.PI) - 0.5 * Math.PI
    : (rand("bearing") - 0.5) * 1.32;
  const density =
    zone.context?.density ?? input.map.context?.density ?? (zone.role === "city" ? 0.9 : 0.55);
  const historical = (zone.context?.era ?? input.map.context?.era) === "medieval";
  const large = zone.role === "city" && !historical && size >= 230;
  const largePitch = form === "market" ? 68 : form === "estate" ? 87 : 79;
  const pitch = large
    ? largePitch + rand("pitch") * 5
    : Math.max(30, Math.min(size * 0.3, 47 + rand("pitch") * 6));
  const candidate: Crossing = {
    across: pitch,
    ...(density >= 0.76 &&
      size >= 660 && { feeders: density >= 0.9 ? (4 as const) : (2 as const) }),
    along: 111 + rand("depth") * 4,
    rise: 6.4 + rand("height") * 0.08,
    turn: 8 + rand("deflection") * 7,
  };
  // All eight outward sockets must actually fit. Do not let another owner's
  // mandatory placement or an authored street vanish under the expressway.
  const span = 2 * (candidate.along + pitch + 11);
  const boundary = corners(center, yaw, 6 * pitch + 24, span);
  const reserve = boundsOf(boundary);
  // The city-wide collector pitch is intrinsic to the drawing. A remote
  // street page cannot tell whether a creek or protected building blocks
  // construction of the exchange; that decision must not move the lattice.
  // A dense architectural quarter can be a civic destination rather
  // than the right place to cut a central expressway. The drawing has
  // precedence; an explicit through street is still a through street.
  const civic = Math.max(
    zone.context?.gothic ?? input.map.context?.gothic ?? 0,
    zone.context?.royal ?? input.map.context?.royal ?? 0,
  );
  const planned =
    large &&
    form !== "market" &&
    civic < 0.54 &&
    density >= 0.58 &&
    size >= 480 &&
    !input.protectedLand?.(boundary) &&
    boundary.every((p, i) => within(zone.points, p, boundary[(i + 1) % 4] ?? p, 1));
  let crossing: Crossing | undefined;
  // Include the furthest socket (~252 m), a 128 m page half-diagonal,
  // the 80 m approach halo and one adjacent block. Beyond that no local
  // structure can observe the crossing and no secondary query is needed.
  if (planned && distance(center, interpolate(input.bounds.min, input.bounds.max, 0.5)) <= 540) {
    const local = input.surveyAt?.(center);
    const drawings = local ? strokes(local) : roads;
    if (
      fringe.plot(boundary, reserve) &&
      !input.reservations.some((r) => touches(r.bounds, reserve)) &&
      !local?.reservations.some((r) => touches(r.bounds, reserve)) &&
      !drawings.some((run) => hits(reserve, run)) &&
      (local?.surface ?? surface).wetDistance(center) > Math.hypot(pitch * 3 + 12, span * 0.5)
    )
      crossing = candidate;
  }
  const graded = (zone.context?.urbanRelief ?? input.map.context?.urbanRelief ?? 0) > 0;
  const shaped = large && size >= 580 && density > 0;
  const phase = rand("wave") * 6.28;
  const bend = shaped ? precinct(rand, pitch, yaw, center) : undefined;
  const memo = coordinates(
    input.surveyAt ?? surface,
    address(zone.id, input.map.seed, pitch, center.x, center.z, planned ? 1 : 0, fringe.reach),
  );
  const vertices = new Map<number, Map<number, XZ>>();
  function at(i: number, j: number) {
    let row = vertices.get(j);
    if (!row) {
      row = new Map();
      vertices.set(j, row);
    }
    const cached = row.get(i);
    if (cached) return cached;
    let template = memo.rows.get(j);
    if (!template) {
      template = new Map();
      memo.rows.set(j, template);
    }
    const fixed =
      planned && ((Math.abs(i) <= 3 && Math.abs(j) <= 1) || (Math.abs(i) <= 1 && Math.abs(j) <= 2));
    let p = template.get(i);
    if (!p) {
      p = station(i, j, fixed);
      template.set(i, p);
      memo.count++;
    }
    // Grade can deform the pavement vertically, but moving a feeder in
    // plan moves its intersection with a drawn road, splitting the authored
    // line into new spans. Preserve the full 135 m attachment search and
    // its candidate mouths, not only the strip of pavement at the kerb.
    const movable =
      graded &&
      !roads.some((r) => r.hard && segmentDistance(p, r.a, r.b) <= 135 + r.radius + pitch * 0.25);
    const result =
      shaped && !fixed && (i !== 0 || j !== 0) ? contour(surface, p, pitch, movable) : p;
    row.set(i, result);
    return result;
  }
  function station(i: number, j: number, fixed: boolean) {
    // At the interchange the last station before each socket is tangent to
    // its axis. Beyond that transition, locally perturbed block corners
    // share the same address in all four incident cells.
    const x = i * pitch;
    const z = j * pitch + (planned ? Math.sign(j) * (candidate.along - pitch) : 0);
    const amp = fixed ? 0 : Math.min(1, Math.hypot(i, j)) * pitch;
    // Preserve all interchange tangents and inner-city addresses. Outside,
    // turn the local residential fabric on a longer, coherent wave without
    // moving a node far enough to reorder the four corners of a block.
    const relaxed =
      fringe.reach && amp ? Math.min(1, fringe.gap(offset(center, yaw, x, z)) / pitch) : 0;
    const s = bend && amp ? bend(x, z) : offset(center, yaw, x, z);
    // Stagger only minor four-court nodes. Every second row and column
    // still coincide with the original collector poles. This shifts
    // whole block corners, so frontages and kerbs see the same geometry.
    const slope =
      shaped && amp && i % 2 && j % 2 && Number.isInteger(i) && Number.isInteger(j)
        ? Math.sin(phase + i * 0.49 + j * 0.51) * Math.min(1, Math.hypot(i, j) * 0.21)
        : 0;
    const p = offset(
      s,
      yaw,
      amp *
        (0.18 * slope +
          (0.127 + 0.074 * relaxed) * Math.sin(j * 0.71 + phase) +
          0.084 * (rand("x:" + String(i) + ":" + String(j)) - 0.5)),
      amp *
        (-0.12 * slope +
          (0.105 + 0.062 * relaxed) * Math.cos(i * 0.91 + phase) +
          0.083 * (rand("z:" + String(i) + ":" + String(j)) - 0.5)),
    );
    return p;
  }
  return {
    zone,
    fringe,
    center,
    yaw,
    radius,
    density,
    pitch,
    at,
    preserveCore: planned,
    ...(form && { townGrain: form }),
    ...(crossing && { crossing }),
  };
}

/** @param d - Signed grid. @param bounds - Requested area. @param margin - Local padding.
 * @param visit - Called once for each potentially intersecting address. */
export function cells(
  d: District,
  bounds: Bounds,
  margin: number,
  visit: (i: number, j: number) => void,
) {
  const { min, max } = expand(bounds, margin);
  const b = boundsOf(
    [min, max, { x: min.x, z: max.z }, { x: max.x, z: min.z }].map((p) =>
      relative(d.center, d.yaw, p),
    ),
  );
  const spare = d.pitch >= 60 ? 2.45 : 1.2;
  for (
    let i = Math.ceil(b.min.x / d.pitch - spare);
    i <= Math.floor(b.max.x / d.pitch + spare);
    i++
  )
    for (
      let j = Math.ceil(b.min.z / d.pitch - spare);
      j <= Math.floor(b.max.z / d.pitch + spare);
      j++
    )
      visit(i, j);
}

/** @param d - Local frame. @param i - Signed east index. @param j - Signed north index.
 * @returns Whether a joint is already represented by the interchange geometry. */
function internal(d: District, i: number, j: number) {
  return !!d.crossing && ((j === 0 && Math.abs(i) <= 2) || (i === 0 && Math.abs(j) <= 1));
}

/** @param surface - World land. @param run - Inferred collector or local road.
 * @returns Straight at-grade streets require a dry roadbed across the entire
 * cross-section. Wet cuts belong to the bridge-producing network instead. */
function dry(surface: Surface, run: Run) {
  const length = distance(run.a, run.b),
    margin = run.radius + 14.8;
  if (surface.seaDistance) {
    const mid = interpolate(run.a, run.b, 0.5);
    // The pedestrian shore and dry sand belong to the coast, not to a
    // street passing a naive dry-land test. Signed distance is 1-Lipschitz.
    if (surface.seaDistance(mid) <= run.radius + 32 + length / 2) {
      const n = Math.ceil(length / 8);
      for (let i = 0; i <= n; i++)
        if (surface.seaDistance(interpolate(run.a, run.b, i / n)) < run.radius + 36) return false;
    }
  }
  if (surface.wetDistance(interpolate(run.a, run.b, 0.5)) > margin + length / 2) return true;
  const n = Math.ceil(length / 8);
  for (let i = 0; i <= n; i++)
    if (surface.wetDistance(interpolate(run.a, run.b, i / n)) < margin + 4) return false;
  return true;
}

/** A denser central avenue has six 3.25 m lanes, two 0.25 m shoulders
 * and two 2 m walks. Never terminate those lanes mid-block: the three
 * central links need a four-lane continuation and cross collector at
 * both ends of the same, surveyed five-link alignment. */
const metropolitanWidth = 24;
const avenueCoreLinks = 3;
function majorAvenue(
  input: SurveyInput,
  surface: Surface,
  d: District,
  design: NonNullable<ReturnType<typeof fabric>>,
  allowed: (run: Run) => boolean,
  roads: readonly Run[],
) {
  const axis = design.avenue;
  // A city several times wider than its local block pitch can absorb an
  // extra through lane. The denser editor neighbourhood may override
  // density below; a town or an outer quiet district cannot buy capacity.
  if (!axis || d.radius < 4.1 * d.pitch || d.zone.role !== "city" || d.density < 0.74) return;
  const { step, shift } = axis;
  // Nearest lattice station to the city pole projected onto z = ±x + k.
  // Choose once in district coordinates, not relative to the loaded chunk.
  const first = Math.floor((-step * shift) / 2) - 2;
  const pts = Array.from({ length: avenueCoreLinks + 3 }, (_, n) => {
    const i = first + n, j = step * i + shift;
    return { i, j, at: d.at(i, j) };
  });
  const window = expand(boundsOf(pts.map((p) => p.at)), d.pitch + metropolitanWidth);
  if (!touches(expand(input.bounds, 170), window)) return;
  // Survey the same fixed owner window across chunk boundaries, including
  // hard roads and reservations beyond the current observer's horizon.
  const survey = input.transitAt?.(window);
  const land = survey?.surface ?? surface;
  const drawing = survey ? strokes(survey) : roads;
  const make = (a: XZ, b: XZ, width: number, id: string): Run => ({
    ...sweep(a, b, width / 2), id, source: d.zone.id, width, district: d,
  });
  const clear = (run: Run) =>
    allowed(run) &&
    dry(land, run) &&
    !survey?.reservations.some((r) => hits(r.bounds, sweep(run.a, run.b, run.radius + 1))) &&
    !survey?.protectedLand?.(laneEnvelope(run.a, run.b, run.radius, 1)) &&
    !input.protectedLand?.(laneEnvelope(run.a, run.b, run.radius, 1)) &&
    drawing.every((r) => clearsStreet(run, r));

  const main: Run[] = [];
  for (const [k, a] of pts.entries()) {
    const b = pts[k + 1];
    if (!b) break;
    if (internal(d, a.i, a.j) || internal(d, b.i, b.j)) return;
    const widened = k >= 1 && k <= avenueCoreLinks;
    const width = widened ? metropolitanWidth : boulevardWidth;
    const run = make(a.at, b.at, width, address(d.zone.id, "edge", a.i, a.j, "boulevard"));
    const length = distance(run.a, run.b);
    if (length < 4 * width || !within(d.zone.points, run.a, run.b, run.radius + 1) || !clear(run)) return;
    // A wide paved route does not replace existing steep streets, bridge
    // decks or fjord-side reservations. Check both land and the locally
    // resolved context so authored borders govern each end of the run.
    const n = Math.ceil(length / 12);
    const sample = land.urbanLiftAt ?? land.groundAt;
    let prev = sample(run.a);
    for (let m = 0; m <= n; m++) {
      const p = interpolate(run.a, run.b, m / n);
      const c = input.contextAt?.(p) ?? { ...input.map.context, ...d.zone.context };
      if (c.region !== "russia" || (c.era ?? "modern") !== "modern" || (c.scifi ?? 0) > 0.65)
        return;
      if (widened && ((c.density ?? d.density) < 0.74 || Math.abs(sample(p) - prev) > 0.045 * length / n))
        return;
      prev = sample(p);
    }
    main.push(run);
  }
  const banks: Run[] = [];
  for (const [n, p] of pts.entries()) {
    // At a lane drop both outer lanes can discharge into real collector
    // arms. A minor driveway or an unbuilt lane is not an avenue gateway.
    const gate = n === 1 || n === avenueCoreLinks + 1;
    const cross = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const;
    const arms = cross.map(([dx, dz]) => {
      const i = p.i + dx, j = p.j + dz, horizontal = dx !== 0;
      const category = design.link(Math.min(i, p.i), Math.min(j, p.j), horizontal);
      if (!category || internal(d, i, j)) return;
      const span = make(p.at, d.at(i, j), category === 2 ? collectorWidth : 8.8,
        address(d.zone.id, "avenue-width-survey", p.i, p.j, dx, dz));
      return clear(span) ? span : undefined;
    });
    const paired = (a?: Run, b?: Run) => a?.width === collectorWidth && b?.width === collectorWidth;
    if (gate && !paired(arms[0], arms[2]) && !paired(arms[1], arms[3])) return;
    for (const a of arms) if (a) banks.push(a);
  }
  const nodes = trim([...main, ...banks]);
  for (const run of main) {
    const consumed = (nodes.get(station(run.a))?.radius ?? 0) + (nodes.get(station(run.b))?.radius ?? 0);
    // Keep at least one full corridor width between the real junction
    // aprons, not just narrowly nonzero connectors with no useful lane.
    if (distance(run.a, run.b) - consumed < run.width) return;
  }
  return new Set(main.slice(1, avenueCoreLinks + 1).map((r) => r.id));
}

/**
 * @param input - Bounded active map. @param surface - Same datum and shore as terrain.
 * @param roads - Explicit zone-crossing streets. @returns Nearby local street
 * spans, stable block coordinates and the optional multi-level crossings.
 */
export function districts(input: SurveyInput, surface: Surface, roads: readonly Run[]) {
  const towns: District[] = [],
    runs: Run[] = [],
    exchanges: RoadPiece[] = [];
  const demand = expand(input.bounds, 265);
  const sources = expand(demand, 115);
  const zones = input.map.features
    .filter(
      (f): f is Area =>
        f.kind === "area" &&
        (f.role === "city" || f.role === "settlement") &&
        touches(boundsOf(f.points), sources),
    )
    .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || (a.id < b.id ? -1 : 1));
  if (zones.length > 16) throw new RangeError("Too many active settlement envelopes");
  for (const zone of zones) {
    const d = frame(input, surface, zone, roads);
    const { at, center, yaw, crossing } = d;
    if (crossing) {
      const route = raisedCrossing(crossing);
      exchanges.push({
        id: address(zone.id, "exchange"),
        source: zone.id,
        classId: "interchange",
        at: { ...center, y: roadY },
        yaw,
        route,
      });
      for (const link of route.links) {
        const node = route.nodes[link.to];
        if (!node || node.y !== 0 || link.use === "ramp" || (link.deck && link.use !== "trunk"))
          continue;
        if (!node.x && Math.abs(node.z) <= crossing.along) continue;
        const a = offset(center, yaw, node.x, node.z);
        const i = node.z === 0 ? 3 * Math.sign(node.x) : Math.sign(node.x);
        const j = node.x === 0 ? 2 * Math.sign(node.z) : Math.sign(node.z);
        const b = at(i, j);
        runs.push({
          id: address(zone.id, "portal", link.to),
          source: zone.id,
          ...sweep(a, b, link.width / 2),
          width: link.width,
          ...(link.use && { use: link.use }),
          socket: true,
          district: d,
        });
      }
    }
    const design = fabric(d, input, surface);
    const broadAvenue =
      d.density >= 0.64 &&
      (zone.context?.era ?? input.map.context?.era ?? "modern") === "modern" &&
      (zone.context?.scifi ?? input.map.context?.scifi ?? 0) <= 0.65;
    const first = runs.length;
    function allowed(run: Run) {
      const { a, b, width } = run;
      if (!d.fringe.street(run)) return false;
      if (
        towns.some(
          (t) =>
            pointInPolygon(interpolate(a, b, 0.5), t.zone.points) ||
            pointInPolygon(a, t.zone.points) ||
            pointInPolygon(b, t.zone.points),
        )
      )
        return false;
      if (input.reservations.some((r) => hits(r.bounds, sweep(a, b, width / 2 + 1)))) return false;
      return dry(surface, run);
    }
    const main = design && broadAvenue ? majorAvenue(input, surface, d, design, allowed, roads) : undefined;
    const neighbourhood = weave(d, input, surface, roads, design, allowed);
    const inspections: [i: number, j: number, station: XZ][] = [];
    const fixed = new Set<string>();
    cells(d, input.bounds, 240, (i, j) => {
      if (internal(d, i, j)) return;
      const a = at(i, j);
      if (neighbourhood) inspections.push([i, j, a]);
      const diagonal = design?.diagonal(i, j) ?? 0;
      for (const bearing of diagonal ? [0, 1, 2] : [0, 1]) {
        const horizontal = bearing === 0;
        const m = i + Number(bearing !== 1),
          n = j + (bearing === 2 ? diagonal : Number(!horizontal));
        const category = bearing === 2 ? 2 : design?.link(i, j, horizontal);
        if (category === 0) continue;
        if (internal(d, m, n)) continue;
        // Narrow settlement streets and secondary service lanes carry
        // different stock from arterial collectors, not just thinner paint.
        const major = category !== undefined ? category > 1 : (horizontal ? j : i) % 4 === 0;
        const width = d.pitch < 60 ? (major ? 6.4 : 4.8) : major ? collectorWidth : 8.8;
        const b = at(m, n);
        const run = {
          source: zone.id,
          id: address(
            zone.id,
            "edge",
            i,
            j,
            bearing === 2 ? "boulevard" : horizontal ? "east" : "north",
          ),
          ...sweep(a, b, width / 2),
          width,
          district: d,
        };
        if (!touches(run.bounds, demand) || !allowed(run)) continue;
        // Only the continuous amenity-serving diagonal already elected by
        // fabric gets the big section. Preserve station IDs and minor
        // collectors. A squeezed leg keeps its original corridor rather
        // than widening through a bank, reservation or Director stroke.
        if (bearing === 2 && broadAvenue) {
          const width = main?.has(run.id) ? metropolitanWidth : boulevardWidth;
          const broad = { ...run, ...sweep(a, b, width / 2), width };
          if (
            distance(a, b) >= 4 * width &&
            within(zone.points, a, b, broad.radius + 1) &&
            !input.protectedLand?.(laneEnvelope(a, b, broad.radius, 1)) &&
            allowed(broad) &&
            roads.every((road) => clearsStreet(broad, road))
          ) {
            const walks = avenueWalks(input, surface, d, broad);
            runs.push(walks ? { ...broad, walks } : broad);
            if (neighbourhood) fixed.add(broad.id);
            continue;
          }
        }
        const walks = bearing === 2 ? undefined : localWalks(input, d, run, horizontal, horizontal ? j : i);
        runs.push(walks ? { ...run, walks: workyardWalks(input, run, walks) } : run);
        if (neighbourhood && major) fixed.add(run.id);
      }
    });
    // Survey fixed widths before considering direct quay branches. Work
    // remains inside the signed lattice halo already used by the streets.
    if (neighbourhood) {
      let survey: ReturnType<typeof collectorRoom> | undefined;
      const room = (candidate: Run, replaced: string, tapped?: string) =>
        (survey ??= collectorRoom(runs.slice(first), fixed))(candidate, replaced, tapped);
      for (const [i, j, p] of inspections) neighbourhood.inspect(i, j, p, room);
    }
    if (neighbourhood?.swaps.size) {
      const next = runs.splice(first);
      neighbourhood.extend(next, runs);
      for (const replacement of neighbourhood.swaps.values())
        if (replacement && touches(replacement.bounds, demand)) runs.push(replacement);
    }
    towns.push(d);
  }
  return { towns, runs, exchanges };
}
