import type { Surface, XZ } from "../contracts";
import { pointInPolygon, segmentDistance } from "../core/geometry";
import { laneEnvelope } from "../core/era";
import { compareId, expand, touches } from "../core/spatial";
import type { District, Run, SurveyInput } from "./district";
import { collectorWidth } from "./interchange";
import { station, trim, turn, type Junction } from "./junction";
import {
  address,
  crosses,
  distance,
  heading,
  hits,
  interpolate,
  offset,
  sweep,
  within,
} from "./metric";
import { regionalAsphalt } from "./street-finish";
import { clearsStreet } from "./strokes";
import type { Sweep } from "./types";

/** One commonly buildable urban carriageway, not a motorway or an
 * instruction to turn every collector into a boulevard. Native stock
 * gives four traffic lanes and two 2 m sidewalks in the same 18 m band. */
const boulevardWidth = 18;
const searchRows = [-4, -2, 0, 2, 4] as const;
const ordinary = (r: Run) =>
  r.width === collectorWidth &&
  !r.hard &&
  !r.socket &&
  !r.tap &&
  !r.overRiver &&
  !r.transitOnly &&
  !r.use;

type Network = {
  readonly edges: readonly Run[];
  readonly exchanges: ReadonlySet<string>;
  readonly rail: (r: Run) => boolean;
  readonly protectedSweeps: readonly Sweep[];
  readonly survey: SurveyInput;
  readonly surface: Surface;
  /** Preserve already admitted functioning forecourts in the old graph. */
  readonly keepsAccess: (
    widened: readonly Run[],
    mouths: readonly Junction[],
  ) => boolean;
};
type Read = (input: SurveyInput, surface: Surface) => Network;
type Choice = { readonly links: ReadonlySet<string> };
const empty: Choice = { links: new Set() };

// One static source callback per admitted world. Prepasses can look at
// different required leases, so the cache also names all exact reservations
// in that canonical window; it must not carry a draft into the final plan.
const choices = new WeakMap<
  NonNullable<SurveyInput["transitAt"]>,
  Map<string, Choice>
>();
function signature(id: string, reservations: SurveyInput["reservations"]) {
  return JSON.stringify([
    id,
    reservations
      .slice()
      .sort(compareId)
      .map(({ id, bounds: { min, max } }) => [id, min.x, min.z, max.x, max.z]),
  ]);
}

function busy(d: District, source: SurveyInput) {
  const c = source.contextAt?.(d.center);
  return (
    d.zone.role === "city" &&
    d.pitch >= 60 &&
    d.density >= 0.65 &&
    c &&
    regionalAsphalt(c) &&
    c.urbanDetail !== 0 &&
    (c.urbanRelief ?? 0) === 0
  );
}

function room(survey: SurveyInput, surface: Surface, p: XZ, reach: number) {
  return (
    surface.wetDistance(p) > reach + 17 &&
    (surface.seaDistance?.(p) ?? Infinity) > reach + 36 &&
    !survey.reservations.some((r) =>
      touches(r.bounds, expand({ min: p, max: p }, reach)),
    ) &&
    !survey.protectedLand?.([
      { x: p.x - reach, z: p.z - reach },
      { x: p.x + reach, z: p.z - reach },
      { x: p.x + reach, z: p.z + reach },
      { x: p.x - reach, z: p.z + reach },
    ])
  );
}

function fits(run: Run, district: District, plan: Network) {
  const { survey, surface } = plan,
    { a, b } = run;
  const envelope = laneEnvelope(a, b, run.radius, 1);
  if (
    !within(district.zone.points, a, b, run.radius + 1) ||
    survey.protectedLand?.(envelope) ||
    survey.reservations.some((r) =>
      hits(r.bounds, sweep(a, b, run.radius + 1)),
    ) ||
    plan.protectedSweeps.some((s) => crosses(run, s))
  )
    return false;
  const max = Math.ceil(distance(a, b) / 9),
    yaw = heading(a, b);
  // Both outer banks can resolve to historic stock or reserved low-density
  // parkland even if the axis itself is inside a dense modern city.
  for (let i = 0; i <= max; i++) {
    const p = interpolate(a, b, i / max);
    if (
      surface.wetDistance(p) <= run.radius + 17 ||
      (surface.seaDistance?.(p) ?? Infinity) <= run.radius + 36
    )
      return false;
    for (const lateral of [-run.radius, 0, run.radius]) {
      const bank = offset(p, yaw, lateral, 0),
        c = survey.contextAt?.(bank);
      if (
        !c ||
        !regionalAsphalt(c) ||
        (c.urbanRelief ?? 0) > 0 ||
        (c.density ?? district.density) < 0.6 ||
        c.urbanDetail === 0 ||
        Math.abs(surface.urbanLiftAt?.(bank) ?? 0) > 0.002
      )
        return false;
    }
  }
  return true;
}

function select(d: District, plan: Network): Choice {
  const { edges, exchanges, rail, survey, surface } = plan;
  // Do not compete with a built interchange, a normal broad inferred
  // avenue, or a sufficiently long already-authorized wide city street.
  // The narrow collector is a fallback, never a parallel road draft.
  if (
    exchanges.has(d.zone.id) ||
    edges.some(
      (r) =>
        (r.district?.zone.id === d.zone.id && r.width >= boulevardWidth) ||
        (r.hard &&
          r.width >= 16 &&
          !r.transitOnly &&
          !rail(r) &&
          segmentDistance(d.center, r.a, r.b) < 0.75 * d.radius &&
          pointInPolygon(interpolate(r.a, r.b, 0.5), d.zone.points) &&
          distance(r.baseline?.a ?? r.a, r.baseline?.b ?? r.b) >=
            2.5 * d.pitch),
    )
  )
    return empty;

  const base = trim(edges),
    byId = new Map(edges.map((r) => [r.id, r]));
  const node = (p: XZ) => base.get(station(p));
  const viable = new Map<Run, Run | null>();
  function broad(run: Run) {
    const prior = viable.get(run);
    if (prior !== undefined) return prior;
    const b = {
      ...run,
      ...sweep(run.a, run.b, boulevardWidth * 0.5),
      width: boulevardWidth,
    };
    const fitted = fits(b, d, plan) ? b : null;
    viable.set(run, fitted);
    return fitted;
  }
  function coreNode(n: Junction | undefined): n is Junction {
    if (
      !n ||
      n.arms.length < 2 ||
      n.arms.length > 4 ||
      n.arms.some(
        ({ run }) =>
          run.hard ||
          run.socket ||
          run.use ||
          run.overRiver ||
          run.transitOnly ||
          rail(run),
      )
    )
      return false;
    return n.arms.every((a) =>
      n.arms.every((b) => a === b || turn(a.angle, b.angle) >= 1.13),
    );
  }
  const rest = (r: Run, g: Pick<ReadonlyMap<string, Junction>, "get">) =>
    distance(r.a, r.b) -
    (g.get(station(r.a))?.radius ?? 0) -
    (g.get(station(r.b))?.radius ?? 0);
  let best:
    | { score: number; key: string; links: ReadonlySet<string> }
    | undefined;
  // Enumerate 3–5 neighbouring links on retained collector axes, not
  // independent block dice. A handsome road without two receivers is
  // not useful capacity. Choose once beyond any individual view slice.
  for (const east of [true, false])
    for (const row of searchRows)
      for (let from = -4; from <= 1; from++)
        for (let n = 3; n <= 5 && from + n <= 4; n++) {
          const originals: Run[] = [],
            widened: Run[] = [];
          for (let k = from; k < from + n; k++) {
            const id = address(
              d.zone.id,
              "edge",
              east ? k : row,
              east ? row : k,
              east ? "east" : "north",
            );
            const a = byId.get(id);
            if (!a || !ordinary(a) || rail(a)) break;
            const b = broad(a);
            if (!b) break;
            originals.push(a);
            widened.push(b);
          }
          if (originals.length !== n) continue;
          const group = new Set(originals),
            ends = [originals[0]!.a, originals[n - 1]!.b] as const;
          const joints = [node(ends[0]), ...originals.map((r) => node(r.b))];
          if (!joints.every(coreNode)) continue;
          // Adjacent banks distribute outward rather than dropping four
          // lanes onto one dead-end or a footway. Both receivers already lead
          // to other native intersections, at least one is a true collector.
          const receivers = [joints[0]!, joints[n]!].map((gateway) =>
            gateway.arms.filter(
              ({ run, toward }) =>
                !group.has(run) &&
                run.width >= 8.8 &&
                (node(toward)?.arms.length ?? 0) >= 2,
            ),
          );
          if (
            receivers.some(
              (list) =>
                list.length < 2 ||
                !list.some(({ run }) => run.width >= collectorWidth),
            )
          )
            continue;
          // Width may not create a new collision, intersection or graph arm.
          // The earlier signed graph is authoritative, including minor roads.
          if (
            widened.some((r) =>
              edges.some((e) => !group.has(e) && !clearsStreet(r, e)),
            )
          )
            continue;
          const incident = new Set(
            joints.flatMap((j) => j.arms.map((a) => a.run)),
          );
          const local = trim(
            [...incident].filter((r) => !group.has(r)).concat(widened),
          );
          const affected = new Set(joints.map((j) => station(j.p)));
          const trimFor = {
            get: (key: string) =>
              affected.has(key) ? local.get(key) : base.get(key),
          };
          if (
            widened.some((r) => rest(r, trimFor) < boulevardWidth) ||
            [...incident].some(
              (r) =>
                !group.has(r) && rest(r, trimFor) < Math.min(6, rest(r, base)),
            )
          )
            continue;
          // Check the whole larger mouth, not only its two wide strips.
          // If an unrelated road or reserved square falls inside it, leave
          // the old section. Wet banks remain the river planner's business.
          if (
            joints.some((j) => {
              const mouth = local.get(station(j.p));
              if (!mouth || mouth.radius > Math.min(30, d.pitch * 0.37))
                return true;
              return (
                !room(survey, surface, j.p, mouth.radius) ||
                plan.protectedSweeps.some((s) =>
                  crosses(s, sweep(j.p, j.p, mouth.radius)),
                ) ||
                edges.some(
                  (r) =>
                    !j.arms.some((a) => a.run === r) &&
                    segmentDistance(j.p, r.a, r.b) <=
                      mouth.radius +
                        (group.has(r) ? boulevardWidth * 0.5 : r.radius) +
                        0.5,
                )
              );
            })
          )
            continue;
          const mouths = joints.map((j) => local.get(station(j.p))!);
          if (!plan.keepsAccess(widened, mouths)) continue;
          const displacement = distance(ends[0], ends[1]);
          // Length earns capacity, but a block near accessible services and
          // multiple streets beats a longer, marginal corridor at the fringe.
          const score =
            displacement +
            15 * (receivers[0]!.length + receivers[1]!.length) -
            0.26 * distance(d.center, interpolate(ends[0], ends[1], 0.5));
          const key = originals[0]!.id;
          if (
            !best ||
            score > best.score ||
            (score === best.score && key < best.key)
          )
            best = { score, key, links: new Set(originals.map((r) => r.id)) };
        }
  return best ?? empty;
}

/** Retain route identities, station coordinates and the entire existing
 * network. Only the native cross-sections and their physical trim may
 * change. A viewport that sees only the last block reads the same whole
 * signed catchment and cannot accidentally widen the other end instead. */
export function widenCollector(
  input: SurveyInput,
  candidates: readonly District[],
  edges: Run[],
  rail: Network["rail"],
  read: Read,
): Run[] {
  const query = input.transitAt;
  if (!query || !input.contextAt) return edges;
  const keys = new Set<string>();
  for (const d of candidates) {
    if (!busy(d, input)) continue;
    const bounds = expand({ min: d.center, max: d.center }, 4.35 * d.pitch);
    if (!touches(bounds, expand(input.bounds, 160))) continue;
    const authority = query(bounds),
      id = signature(d.zone.id, authority.reservations);
    let cache = choices.get(query);
    if (!cache) choices.set(query, (cache = new Map()));
    let decision = cache.get(id);
    if (!decision) {
      // Use the same pre-widening physical network in the source survey.
      // This invokes no page builder, asset provider or recursive fit.
      decision = select(d, read({ ...input, ...authority }, authority.surface));
      if (cache.size >= 12) {
        const oldest = cache.keys().next();
        if (!oldest.done) cache.delete(oldest.value);
      }
      cache.set(id, decision);
    }
    for (const key of decision.links) keys.add(key);
  }
  if (!keys.size) return edges;
  return edges.map((r) =>
    keys.has(r.id) && ordinary(r) && !rail(r)
      ? {
          ...r,
          ...sweep(r.a, r.b, boulevardWidth * 0.5),
          width: boulevardWidth,
        }
      : r,
  );
}
