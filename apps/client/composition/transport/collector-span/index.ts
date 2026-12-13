import { bridgeSettings } from "@scenurgy/routes-pack/bridges";
import { checkRoadJoin, roadSection } from "@scenurgy/routes-pack/roadway";
import {
  clippedPatchElevation,
  obstructs,
  respectsPatchHeight,
  type Face,
  type Point,
} from "@scenurgy/generation/routes/mesh";
import { fitsCollectorLane } from "@scenurgy/settlement-pack/frontier";
import { literalScale as L, literalTick } from "@scenurgy/settlement-pack/transport/literal-exact";
import type { readIndexedRoadSite } from "../grade-replay";
import type { NativeBridgeDemand } from "../native-bridge-contract";
import {
  box,
  full,
  sectionPiece,
  Survey,
  type Approach,
  type ClearSpan,
  type Section,
} from "./native";

type SurveyedSite = NonNullable<Awaited<ReturnType<typeof readIndexedRoadSite>>>;
type Limits = Pick<NativeBridgeDemand, "bearingMm" | "clearanceMm" | "headroomMm">;

/** @param model - Single native, pier-free span. @param width - Survey pitch in metres.
 * @returns A flat section within the existing collector domain. This is deliberately
 * narrower than the Routes builder; a pitched or girder-supported span needs a
 * different underside proof, never an extrapolation from the end sockets. */
function crossSection(model: ClearSpan, width: number) {
  const link = model.plan.spans[0];
  if (!link || model.plan.spans.length !== 1 || model.plan.nodes.length !== 2 || !link.edge.bridge)
    return;
  const { from, to, path, p, edge } = link,
    stock = bridgeSettings(link.edge.bridge);
  const a = from.at,
    b = to.at,
    axis = a[0] === b[0] ? 2 : 0,
    side = axis === 0 ? 2 : 0;
  if (
    a[side] !== b[side] ||
    a[axis] === b[axis] ||
    a[1] !== b[1] ||
    from.radius ||
    to.radius ||
    from.footY !== undefined ||
    to.footY !== undefined ||
    path.bend ||
    path.rise ||
    path.bank ||
    stock.piers ||
    stock.girderCount ||
    stock.trussHeight ||
    stock.railHeight ||
    p.holes ||
    p.curb ||
    p.lanes !== 2 ||
    p.shoulder !== 0 ||
    p.walkLeft !== p.walkRight ||
    roadSection(p).width !== width ||
    !fitsCollectorLane(width, p.laneWidth)
  )
    return;
  const top = a[1],
    under = top - p.thickness,
    bed = under - stock.depth,
    center = a[side];
  const s: Section = { axis, center, top, bed, lane: p.laneWidth, walk: p.walkLeft };
  if (
    !(bed < under && under < top) ||
    [
      top,
      under,
      bed,
      center - width / 2,
      center + width / 2,
      center - p.laneWidth,
      center,
      center + p.laneWidth,
    ].some((n) => literalTick(n) === undefined)
  )
    return;
  return { s, under, id: edge.id, a: a[axis], b: b[axis] };
}

/** @param f - Independent fluid surface. @returns Its horizontal projection;
 * a positive water witness is distinct from a height maximum or bearing. */
function project(f: Face): Face {
  const flat = ([x, , z]: Point): Point => [x, 0, z];
  return {
    ...f,
    points: [flat(f.points[0]), flat(f.points[1]), flat(f.points[2])],
    min: flat(f.min),
    max: flat(f.max),
  };
}

/** @param source - Complete, already scoped readIndexedRoadSite wet survey.
 * @param span - Actual single-span buildInterchange output, in that local Site frame.
 * @param approaches - Two separately built roadways, in either order; neither is
 * an implied open port on a published Site collector.
 * @param limits - Minimum bearing, head clearance and freeboard in millimetres.
 * @param signal - Shared operation lifetime.
 * @returns Detached all-strip measurement for this supplied LOD, or undefined
 * for an unsupported, obstructed, malformed or over-budget candidate. No grant,
 * no writer, no statement about access beyond the two outer approach planes. */
export function measureWetCollector(
  source: SurveyedSite,
  span: ClearSpan,
  approaches: readonly [Approach, Approach],
  limits: Limits,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { wet, plan, obstructions, sheets } = source;
  const { bearingMm, clearanceMm, headroomMm } = limits;
  if (
    !wet ||
    obstructions.length > 2048 ||
    ![bearingMm, clearanceMm, headroomMm].every((n) => Number.isSafeInteger(n) && n % 125 === 0) ||
    bearingMm < 250 ||
    bearingMm > 1500 ||
    clearanceMm < 125 ||
    clearanceMm > 6000 ||
    headroomMm < 1250 ||
    headroomMm > 5000
  )
    return;
  const pitch = plan.cellSize,
    survey = new Survey();
  let cross, deck, x, y;
  try {
    cross = crossSection(span, pitch);
    if (!cross) return;
    deck = sectionPiece(span, cross.s, survey, cross);
    x = sectionPiece(approaches[0], cross.s, survey);
    y = sectionPiece(approaches[1], cross.s, survey);
  } catch (error) {
    // Routes may reject an invalid structure parameter or a torn socket.
    if (error instanceof RangeError) return;
    throw error;
  }
  if (!deck || !x || !y) return;
  const [left, right] = x.low < y.low ? [x, y] : [y, x];
  const { s, a, b } = cross,
    { axis, bed, top } = s,
    { low, high } = deck;
  const bearing = bearingMm / 1000,
    center = (low + high) / 2;
  if (
    low !== Math.min(a, b) ||
    high !== Math.max(a, b) ||
    left.high !== low ||
    right.low !== high ||
    high - low < 2 * bearing + 1 ||
    !checkRoadJoin(left.last, deck.first).ok ||
    !checkRoadJoin(deck.last, right.first).ok
  )
    return;

  const entire = box(s, left.low, right.high);
  const dry = [box(s, left.low, low + bearing), box(s, high - bearing, right.high)];
  const band = box(s, center - 0.5, center + 0.5);
  const { x0, x1, z0, z1 } = entire,
    extent = (plan.size * pitch) / 2;
  if (x0 < -extent * L || x1 > extent * L || z0 < -extent * L || z1 > extent * L) return;
  // Only the intersecting finite cells are touched, not the rest of the map.
  const cell = (t: number) => t / (pitch * L) + plan.size / 2;
  for (let z = Math.floor(cell(z0)); z < Math.ceil(cell(z1)); z++)
    for (let u = Math.floor(cell(x0)); u < Math.ceil(cell(x1)); u++) {
      const tile = plan.tiles[z * plan.size + u];
      if (!tile || tile.excluded || tile.bridge) return;
    }
  const ceiling = top + headroomMm / 1000,
    floor = bed - clearanceMm / 1000;
  if (
    obstructions.some(
      ({ span: v }) =>
        v.min[0] * L < x1 &&
        v.max[0] * L > x0 &&
        v.min[2] * L < z1 &&
        v.max[2] * L > z0 &&
        v.min[1] < ceiling &&
        v.max[1] > floor,
    )
  )
    return;

  const fluid = survey.read(wet.fluid, entire);
  if (!fluid || !full(fluid.faces.map(project), band, 0)) return;
  let peak = -Infinity;
  for (const f of fluid.faces) {
    if (dry.some((r) => clippedPatchElevation(f, r))) return;
    const height = clippedPatchElevation(f, entire);
    if (height) peak = Math.max(peak, height.max);
  }
  if (!Number.isFinite(peak) || peak > floor * L) return;
  const window = {
    min: [x0, -257 * L, z0],
    max: [x1, 257 * L, z1],
    alongAxis: axis,
    omitUpperX: false,
  } as const;
  for (const channel of ["geometry", "collision"] as const) {
    signal.throwIfAborted();
    const ground = survey.read(wet.ground[channel], entire),
      old = survey.read(sheets.path[channel], entire);
    if (
      !old ||
      !ground ||
      old.faces.some((f) => obstructs(f, window)) ||
      !dry.every((r) => full(ground.faces, r, bed)) ||
      ground.faces.some(
        (f) =>
          !respectsPatchHeight(f, entire, bed * L, "atMost") ||
          !respectsPatchHeight(f, band, floor * L, "atMost"),
      )
    )
      return;
  }
  return {
    axis,
    spanM: high - low,
    laneM: s.lane,
    walkM: s.walk,
    seatM: bearing,
    bedM: bed,
    topM: top,
    freeboardM: bed - peak / L,
    headroomM: headroomMm / 1000,
    approachM: [low - left.low, right.high - high] as const,
    faces: 8192 - survey.remaining,
  };
}
