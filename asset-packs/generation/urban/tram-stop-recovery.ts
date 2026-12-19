import type { Context, PageInput, Surface } from "../contracts";
import { boundsOf } from "../core";
import type { SurveyInput } from "./district";
import { distance } from "./metric";
import { streets } from "./network";
import { allocate, projectStreet } from "./projection";
import { services } from "./service";
import { regionalAsphalt } from "./street-finish";
import { fitCurbStops } from "./tram-stop-access";
import type { RoadPiece, TramCourse } from "./types";

type Input = PageInput & SurveyInput;
type Service = ReturnType<typeof services>[number];
type Road = Readonly<{ piece: RoadPiece; track: TramCourse; context: Context }>;
type Receipts = ReadonlySet<string>;
const none: Receipts = new Set();
const memos = new WeakMap<NonNullable<SurveyInput["transitAt"]>, Map<string, Receipts>>();

const minimumGap = 520;
const separation = 170;
const maximumSurvey = 1080;
/** @param track - Signed course before page ownership. @returns Average chainage in metres. */
const station = (track: TramCourse) => (track.start + track.end) / 2;

/** @param context - Resolved physical recipe. @returns Whether the optional
 * correction may use the same level, unmodified public sidewalk. */
const ordinary = (context: Context) =>
  regionalAsphalt(context) &&
  !context.urbanRelief &&
  !context.roadWear &&
  !context.wetness &&
  context.walkLeftDemand === undefined &&
  context.walkRightDemand === undefined &&
  (context.urbanDetail ?? 1) >= 0.2;

/** @param row - Exact clipped local roadway and its sole tram course.
 * @returns A conservative possible waiting site before projecting any curb.
 * Keep wet, graded or foreign schedule spans as spacing reservations if
 * they could already own an ordinary stop. Only elect dry modern Russian
 * repairs later. A bridge, private siding or nominally short span is not
 * an old curb location under the native provider's hard constraints. */
function canHost({ piece, track, context }: Road) {
  const { route } = piece;
  const link = route.links[0];
  return (
    piece.classId === "road" &&
    route.links.length === 1 &&
    route.tram?.length === 1 &&
    !!link &&
    !route.turnHeads?.length &&
    !link.bend &&
    !link.deck &&
    !link.transitOnly &&
    !link.use &&
    !track.reserved &&
    !track.hub &&
    !track.bend &&
    !track.height &&
    !track.garage &&
    distance(track.a, track.b) >= 30 &&
    route.nodes[link.from]?.y === 0 &&
    route.nodes[link.to]?.y === 0 &&
    allocate(link, context).lanes === 2
  );
}

/** @param row - Surveyed road. @param recover - Test the same geometry in an
 * underserved window instead of the legacy periodic slot.
 * @param signal - Cancel before the bounded native projection and do not cache partial work.
 * @returns Chainages of the two witnessed curb markers, or a refusal. */
function fitted(row: Road, recover: boolean, signal?: AbortSignal) {
  const { piece, context, track } = row;
  const { route } = piece;
  signal?.throwIfAborted();
  let projected: ReturnType<typeof projectStreet>;
  try {
    projected = projectStreet(route, context, 1, signal);
  } catch (error) {
    if (error instanceof RangeError) return;
    throw error;
  }
  const { meshes, ports } = projected;
  const hits = fitCurbStops(route, meshes, ports, 1, context.urbanDetail ?? 1, recover);
  if (hits.length !== 2 || hits[0]?.side !== -1 || hits[1]?.side !== 1) return;
  return hits.map((h) => track.start + h.at * (track.end - track.start));
}

/** @param input - Signed immutable request. @param service - Complete inferred
 * route, before any observer culls it. @returns A small signed set of roads
 * with genuinely missed boarding coverage; nothing moves existing stops.
 * Keep the original route, shore, road and ownership. Fit only a handful of
 * promising spans. Treat the *full* legacy span as reserved for spacing so a
 * later curb-fit or driveway change cannot put old and new markers too close. */
function survey(input: Input, service: Service): Receipts {
  const fetch = input.transitAt;
  if (!fetch || service.path.length > 72) return none;
  const points = service.path.flatMap((p) => [p.a, p.b]);
  if (!points.length) return none;
  const bounds = boundsOf(points);
  if (bounds.max.x - bounds.min.x > maximumSurvey || bounds.max.z - bounds.min.z > maximumSurvey)
    return none;
  const window = fetch(bounds);
  let plan: ReturnType<typeof streets>;
  try {
    plan = streets(
      {
        ...window,
        contextAt: input.contextAt,
        transitAt: fetch,
        ...(input.surveyAt && { surveyAt: input.surveyAt }),
      },
      window.surface,
    );
  } catch (error) {
    // A wide optional waiting-point survey may exceed ordinary local limits.
    // Do not change the required road work, budget or error semantics.
    if (
      error instanceof RangeError &&
      error.message === "Active street work exceeds the page budget"
    )
      return none;
    throw error;
  }
  if (plan.issues.length) return none;
  const rows = plan.pieces
    .flatMap((piece) =>
      (piece.route.tram ?? []).flatMap((track) =>
        track.id === service.id
          ? [{ piece, track, context: (input.streetContextAt ?? input.contextAt)(piece.at) }]
          : [],
      ),
    )
    .sort((a, b) => a.track.start - b.track.start);
  const first = rows[0],
    last = rows.at(-1);
  if (!first || !last || rows.length < 6) return none;
  // Do not infer a scheduling gap across a missed or duplicate chain
  // span. A closed first mouth may start after station zero; its last
  // connecting hub then ends at the same offset after a complete loop.
  const length = last.track.length;
  if (
    service.closed
      ? Math.abs(last.track.end - first.track.start - length) > 0.005
      : Math.abs(first.track.start) > 0.005 || Math.abs(last.track.end - length) > 0.005
  )
    return none;
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i],
      prev = rows[i - 1];
    if (!row || !prev || Math.abs(row.track.start - prev.track.end) > 0.005) return none;
  }
  const eligible = rows.filter(canHost);
  const old = eligible.filter((row) => Math.floor(station(row.track) / 108) % 3 === 0);
  const recovery = new Set<string>();
  let projections = 0;
  for (let i = 1; i < old.length; i++) {
    const before = old[i - 1],
      after = old[i];
    if (
      !before ||
      !after ||
      station(after.track) - station(before.track) < minimumGap ||
      !ordinary(before.context) ||
      !ordinary(after.context) ||
      projections >= 14
    )
      continue;
    const mid = (station(before.track) + station(after.track)) / 2;
    const alternatives = eligible
      .filter(
        (row) =>
          Math.floor(station(row.track) / 108) % 3 !== 0 &&
          row.track.start - before.track.end >= separation &&
          after.track.start - row.track.end >= separation &&
          ordinary(row.context) &&
          !row.track.terminalA &&
          !row.track.terminalB &&
          !plan.heritage.has(row.piece.id) &&
          !plan.heritage.has(before.piece.id) &&
          !plan.heritage.has(after.piece.id),
      )
      .sort(
        (a, b) =>
          Math.abs(station(a.track) - mid) - Math.abs(station(b.track) - mid) ||
          (a.piece.id < b.piece.id ? -1 : a.piece.id > b.piece.id ? 1 : 0),
      );
    if (!alternatives.length) continue;
    projections += 2;
    const lead = fitted(before, false, input.signal),
      tail = fitted(after, false, input.signal);
    if (!lead || !tail || tail.some((p, i) => p - (lead[i] ?? p) < minimumGap)) continue;
    for (const candidate of alternatives) {
      if (projections >= 16) break;
      projections++;
      // Both approach banks and the return direction still pass the same
      // full native contact/mast gate. A backend failure never adds paint.
      if (fitted(candidate, true, input.signal)) {
        recovery.add(candidate.piece.id);
        break;
      }
    }
  }
  return recovery;
}

/** @param input - Existing urban request, with canonical transit survey.
 * @param surface - Actual local street terrain. @param plan - Native layout.
 * @returns Same correction on every observer and LOD that can show stops.
 * Only selected automatic service routes enter the bounded one-time audit. */
export function recoveryStops(
  input: Input,
  surface: Surface,
  plan: ReturnType<typeof streets>,
): Receipts {
  const query = input.transitAt;
  if (!query || input.lod === 2 || !plan.towns.length) return none;
  const local = new Set(
    plan.pieces.flatMap((piece) =>
      piece.classId === "road" && ordinary(input.contextAt(piece.at))
        ? (piece.route.tram ?? []).filter((t) => !t.height && !t.garage && !t.hub).map((t) => t.id)
        : [],
    ),
  );
  if (!local.size) return none;
  let cache = memos.get(query);
  if (!cache) {
    cache = new Map();
    memos.set(query, cache);
  }
  const active = new Set<string>();
  for (const service of services(input, surface, plan.towns)) {
    if (!local.has(service.id)) continue;
    let sites = cache.get(service.id);
    if (!sites) {
      sites = survey(input, service);
      if (cache.size >= 24) {
        const first = cache.keys().next();
        if (!first.done) cache.delete(first.value);
      }
      cache.set(service.id, sites);
    }
    for (const id of sites) active.add(id);
  }
  return active.size ? active : none;
}
