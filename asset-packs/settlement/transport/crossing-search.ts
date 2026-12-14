import { freezeData, parseDurableId, type DurableId, type Vec3 } from "@scenurgy/contracts";
import {
  proposeGroundedDistrictRoads,
  type GroundedDistrictChoice,
  type GroundedDistrictRequest,
  type GroundedDistrictSurvey,
} from "./grounded-district";

const directions = {
  east: [1, 0],
  south: [0, 1],
  west: [-1, 0],
  north: [0, -1],
} as const;
type Direction = keyof typeof directions;
type Lane = GroundedDistrictRequest["corridors"][number];
type Junction = GroundedDistrictRequest["junctions"][number];
type Chosen = Extract<GroundedDistrictChoice, { kind: "Proposed" }>;

interface EndpointChoice {
  /** Permitted station on the installed road's 125 mm construction lattice. */
  readonly atMm: Vec3;
  /** Existing approach looks outward from this station into the new connector. */
  readonly outward?: Direction;
  /** Nonnegative ranking from the survey, not permission to replace a pin. */
  readonly cost: number;
}
interface Endpoint {
  readonly id: DurableId;
  /** A fixed authored station supplies exactly one member. */
  readonly choices: readonly EndpointChoice[];
}

export interface CrossingRequest
  extends Pick<
    GroundedDistrictRequest,
    | "frame"
    | "widthMm"
    | "headroomMm"
    | "gradePermille"
    | "thicknessMm"
    | "topologyLimit"
    | "placementLimit"
  > {
  /** Host-issued stable construction namespace. */
  readonly id: DurableId;
  readonly from: Endpoint;
  readonly to: Endpoint;
  readonly traffic: "forward" | "both";
  /** Full width in mm of an independently realized turning pad. */
  readonly turnSideMm: number;
}
interface Part {
  readonly id: DurableId;
  readonly kind: "Lane" | "Junction";
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  readonly widthMm: number;
}
type Grounding =
  | { readonly kind: "Bed" }
  | { readonly kind: "Bearings"; readonly minCount: number; readonly maxGapMm: number }
  | { readonly kind: "Excluded" }
  | { readonly kind: "Unknown"; readonly reason: "IncompleteContext" | "BudgetExceeded" };

export interface CrossingSurvey extends GroundedDistrictSurvey {
  /** Names the authorized footing family for a proposed stock part. Bed or Bearings
   * means that part's bounded inventory has been established and can be measured by
   * the inherited hooks. Empty inventory is final only in such a complete scope.
   * Return Unknown when its absence or suitability could change the choice, or
   * Excluded for independently prohibited space. This does not supply geometry. */
  ground(part: Part): Grounding;
}

interface Option {
  readonly from: EndpointChoice;
  readonly to: EndpointChoice;
  readonly parts: readonly Part[];
  readonly corridors: readonly Lane[];
  readonly junction?: Junction;
  readonly run: number;
}

export type CrossingChoice =
  | { readonly kind: "Rejected"; readonly reason: "Profile" }
  | {
      readonly kind: "Unknown";
      readonly reason: "IncompleteContext" | "BudgetExceeded" | "SearchExhausted";
      readonly topologies: number;
      readonly attempts: number;
    }
  | {
      readonly kind: "Proposed";
      /** Fixed reviewed layout for the existing exact choice seal and readback. */
      readonly request: GroundedDistrictRequest;
      readonly choice: Chosen;
      readonly topologies: number;
      readonly attempts: number;
    };

const aligned = (n: number) => Number.isSafeInteger(n) && Math.abs(n) <= 64_000 && n % 125 === 0;
const xyz = (v: readonly number[]) => v.length === 3 && v.every(aligned);
const budget = (n: number, max: number) => Number.isSafeInteger(n) && n > 0 && n <= max;
const validTraffic = (value: unknown) => value === "forward" || value === "both";
const keys = ["entry-lane", "exit-lane", "turn", "turn-in", "turn-out"] as const;

/** @param root - Host-reserved construction ID. @returns Stable candidate IDs
 * independent of measured geometry, search order and mirrored approach choice.
 * An authorization must still be limited to the admitted complete assignment. */
export function crossingPartIds(root: DurableId) {
  const [entryLane, exitLane, turn, turnIn, turnOut] = keys.map((k) =>
    parseDurableId(root + ":" + k, ""),
  );
  if (!entryLane || !exitLane || !turn || !turnIn || !turnOut)
    throw Error("Missing crossing roles");
  return { entryLane, exitLane, turn, turnIn, turnOut };
}

/** @param a - Exact start. @param b - Exact end. @returns Cardinal direction
 * if the two stations can be joined by stock in the horizontal projection. */
function heading(a: Vec3, b: Vec3): Direction | undefined {
  if (a[2] === b[2] && a[0] !== b[0]) return b[0] > a[0] ? "east" : "west";
  if (a[0] === b[0] && a[2] !== b[2]) return b[2] > a[2] ? "south" : "north";
  return undefined;
}

/** @param a - Point in the shared frame. @param dir - Cardinal port edge.
 * @param distance - Integer mm offset. @returns Exact port station. */
function move([x, y, z]: Vec3, dir: Direction, distance: number): Vec3 {
  const [dx, dz] = directions[dir];
  return [x + distance * dx, y, z + distance * dz];
}

/** @param a - First stock station. @param b - Second stock station.
 * @param width - Full deck width. @param r - Physical profile, including complete deck thickness.
 * @returns Supported cardinal run, or zero for a missing member or impossible stock geometry. */
function stockRun(a: Vec3, b: Vec3, width: number, r: CrossingRequest) {
  if (!heading(a, b)) return 0;
  const run = Math.abs(b[0] - a[0]) + Math.abs(b[2] - a[2]);
  const across = a[0] === b[0] ? 0 : 2;
  const half = width / 2;
  return run <= 100_000 &&
    Math.abs(b[1] - a[1]) * 1000 <= run * r.gradePermille &&
    aligned(a[across] - half) &&
    aligned(a[across] + half) &&
    aligned(a[1] - r.thicknessMm) &&
    aligned(b[1] - r.thicknessMm)
    ? run
    : 0;
}

/** @param r - Fixed input profile plus unchosen endpoint domains.
 * @param from - One permitted start. @param to - One permitted destination.
 * @param ids - Stable role names for any measured orientation.
 * @returns One direct grade or the two possible cardinal elbows. Each elbow can
 * borrow either endpoint's elevation for its turn, never a sloped junction. */
function options(
  r: CrossingRequest,
  from: EndpointChoice,
  to: EndpointChoice,
  ids: ReturnType<typeof crossingPartIds>,
): Option[] {
  const a = from.atMm,
    b = to.atMm;
  const results: Option[] = [];
  const aims = (end: EndpointChoice, neighbour: Vec3) =>
    end.outward === undefined || end.outward === heading(end.atMm, neighbour);
  const lane = (
    id: DurableId,
    first: DurableId,
    last: DurableId,
    start: Vec3,
    end: Vec3,
  ): Lane => ({
    lane: {
      id,
      from: first,
      to: last,
      mode: start[1] === end[1] ? "level" : "ramp",
      traffic: r.traffic,
    },
    required: true,
    cost: 0,
  });
  const part = (id: DurableId, fromMm: Vec3, toMm: Vec3): Part => ({
    id,
    kind: "Lane",
    fromMm,
    toMm,
    widthMm: r.widthMm,
  });
  if (a[0] === b[0] || a[2] === b[2]) {
    const run = stockRun(a, b, r.widthMm, r);
    if (run && aims(from, b) && aims(to, a))
      results.push({
        from,
        to,
        run,
        parts: [part(ids.entryLane, a, b)],
        corridors: [lane(ids.entryLane, r.from.id, r.to.id, a, b)],
      });
    return results;
  }
  for (const [x, z] of [
    [b[0], a[2]],
    [a[0], b[2]],
  ] as const) {
    for (const y of new Set([a[1], b[1]])) {
      const centre: Vec3 = [x, y, z];
      const first = heading(centre, a),
        last = heading(centre, b);
      if (!first || !last) continue;
      const half = r.turnSideMm / 2;
      const start = move(centre, first, half),
        end = move(centre, last, half);
      const west = move(centre, "west", half),
        east = move(centre, "east", half);
      // A port beyond its approach reverses direction, so a too-short arm may
      // not be resurrected as a valid deck that runs back under its own pad.
      if (
        heading(start, a) !== first ||
        heading(end, b) !== last ||
        !aims(from, start) ||
        !aims(to, end) ||
        !xyz(west) ||
        !xyz(east) ||
        !stockRun(west, east, r.turnSideMm, r)
      )
        continue;
      const entry = stockRun(a, start, r.widthMm, r),
        exit = stockRun(end, b, r.widthMm, r);
      if (!entry || !exit) continue;
      results.push({
        from,
        to,
        run: entry + exit + r.turnSideMm,
        parts: [
          part(ids.entryLane, a, start),
          { kind: "Junction", id: ids.turn, fromMm: west, toMm: east, widthMm: r.turnSideMm },
          part(ids.exitLane, end, b),
        ],
        corridors: [
          lane(ids.entryLane, r.from.id, ids.turnIn, a, start),
          lane(ids.exitLane, ids.turnOut, r.to.id, end, b),
        ],
        junction: {
          id: ids.turn,
          sideMm: r.turnSideMm,
          candidates: [{ atMm: centre, cost: 0 }],
          ports: [
            { id: ids.turnIn, edge: first, traffic: r.traffic === "both" ? "both" : "in" },
            { id: ids.turnOut, edge: last, traffic: r.traffic === "both" ? "both" : "out" },
          ],
          movements: [
            { from: ids.turnIn, to: ids.turnOut },
            ...(r.traffic === "both" ? [{ from: ids.turnOut, to: ids.turnIn }] : []),
          ],
        },
      });
    }
  }
  return results;
}

/** @param o - Derived layout. @returns Stable numeric tie-break so an
 * independently sorted survey or provider list chooses the same form. */
function measure(o: Option): readonly number[] {
  return [
    o.from.cost + o.to.cost,
    o.run,
    ...o.from.atMm,
    ...o.to.atMm,
    ...(o.junction?.candidates[0]?.atMm ?? []),
  ];
}

/** Synthesize a bounded family from permitted anchors instead of requiring a topology from
 * the consumer. Use existing registered deck, pad and support verification for every leaf.
 * @param r - Exact named terminals, measured domains and host work/physical limits.
 * @param survey - Trusted physical surveys and independent support-kind admission.
 * @param signal - Operation lifetime. @returns A verified proposal, or a scoped refusal.
 * This cardinal one-turn subset is not a proof about curves, multi-level turning pads,
 * longer routes, unsupported sources, or authority to write. */
export function proposeMeasuredCrossing(
  r: CrossingRequest,
  survey: CrossingSurvey,
  signal?: AbortSignal,
): CrossingChoice {
  signal?.throwIfAborted();
  let topologies = 0,
    attempts = 0;
  const unknown = (
    reason: Extract<CrossingChoice, { kind: "Unknown" }>["reason"],
  ): CrossingChoice => ({ kind: "Unknown", reason, topologies, attempts });
  if (
    !r.id ||
    r.id.length > 176 ||
    !r.frame ||
    !r.from.id ||
    !r.to.id ||
    r.from.id === r.to.id ||
    !validTraffic(r.traffic) ||
    !aligned(r.widthMm / 2) ||
    r.widthMm < 250 ||
    r.widthMm > 16_000 ||
    !aligned(r.turnSideMm / 2) ||
    r.turnSideMm <= r.widthMm ||
    r.turnSideMm > 16_000 ||
    !aligned(r.thicknessMm) ||
    r.thicknessMm <= 0 ||
    r.thicknessMm > 4_000 ||
    !Number.isSafeInteger(2 * r.headroomMm) ||
    r.headroomMm <= 0 ||
    r.headroomMm > 64_000 ||
    !budget(r.gradePermille, 1000) ||
    !budget(r.topologyLimit, 256) ||
    !budget(r.placementLimit, 4096)
  )
    return { kind: "Rejected", reason: "Profile" };
  if (r.from.choices.length > 8 || r.to.choices.length > 8) return unknown("BudgetExceeded");
  if (!r.from.choices.length || !r.to.choices.length) return unknown("IncompleteContext");
  if (
    [...r.from.choices, ...r.to.choices].some(
      (c) =>
        !xyz(c.atMm) ||
        !Number.isSafeInteger(c.cost) ||
        c.cost < 0 ||
        c.cost > 1_000_000 ||
        (c.outward !== undefined && !Object.hasOwn(directions, c.outward)),
    )
  )
    return { kind: "Rejected", reason: "Profile" };
  const ids = crossingPartIds(r.id);
  if (Object.values(ids).some((id) => id === r.from.id || id === r.to.id))
    return { kind: "Rejected", reason: "Profile" };

  // ≤8×8 endpoint pairs, ≤4 exact geometries each. Preparation is separate
  // from this cheap finite ranking; no caller-supplied mesh or corridor is admitted.
  const ranked = r.from.choices
    .flatMap((a) => r.to.choices.flatMap((b) => options(r, a, b, ids)))
    .map((option) => ({ option, rank: measure(option) }))
    .sort(({ rank: a }, { rank: b }) => {
      for (const [i, v] of a.entries()) {
        const d = v - (b[i] ?? 0);
        if (d) return d;
      }
      return a.length - b.length;
    });
  const seen = new Set<string>();
  for (const { option, rank } of ranked) {
    signal?.throwIfAborted();
    // Equivalent anchors with differently scoped direction preferences can
    // produce the same admitted geometry. Measure that exact candidate once.
    const key = rank.slice(2).join(",");
    if (seen.has(key)) continue;
    if (topologies === r.topologyLimit || attempts === r.placementLimit)
      return unknown("BudgetExceeded");
    seen.add(key);
    topologies++;
    let missing: "IncompleteContext" | "BudgetExceeded" | undefined,
      excluded = false;
    const bearings = new Map<DurableId, Extract<Grounding, { kind: "Bearings" }>>();
    for (const part of option.parts) {
      signal?.throwIfAborted();
      const ground = survey.ground(part);
      if (ground.kind === "Excluded") {
        excluded = true;
        break;
      }
      if (ground.kind === "Unknown") {
        if (!missing || ground.reason === "BudgetExceeded") missing = ground.reason;
      } else if (ground.kind === "Bearings") {
        if (!budget(ground.minCount, 64) || !budget(ground.maxGapMm, 128_000))
          return { kind: "Rejected", reason: "Profile" };
        bearings.set(part.id, ground);
      }
    }
    if (excluded) continue;
    // An unobserved cheaper candidate might have worked. It cannot be silently treated
    // as an obstruction just to give the caller an answer from a lower-ranked form.
    if (missing) return unknown(missing);
    const { frame, widthMm, headroomMm, gradePermille, thicknessMm } = r;
    const turn = option.junction && bearings.get(option.junction.id);
    const request = freezeData<GroundedDistrictRequest>({
      frame,
      widthMm,
      headroomMm,
      gradePermille,
      thicknessMm,
      placementLimit: r.placementLimit - attempts,
      topologyLimit: 1,
      stations: [
        { id: r.from.id, candidates: [{ atMm: [...option.from.atMm], cost: 0 }] },
        { id: r.to.id, candidates: [{ atMm: [...option.to.atMm], cost: 0 }] },
      ],
      junctions: option.junction ? [option.junction] : [],
      ...(turn && {
        junctionGrounding: [
          { junction: ids.turn, minCount: turn.minCount, maxGapMm: turn.maxGapMm },
        ],
      }),
      corridors: option.corridors.map((c) => {
        const ground = bearings.get(c.lane.id);
        return ground
          ? { ...c, grounding: { minCount: ground.minCount, maxGapMm: ground.maxGapMm } }
          : c;
      }),
      required: [
        { from: r.from.id, to: r.to.id },
        ...(r.traffic === "both" ? [{ from: r.to.id, to: r.from.id }] : []),
      ],
      ...(r.traffic === "forward" ? { forbidden: [{ from: r.to.id, to: r.from.id }] } : {}),
    });
    const choice = proposeGroundedDistrictRoads(request, survey, signal);
    if (choice.kind === "Rejected") return { kind: "Rejected", reason: "Profile" };
    attempts += choice.attempts;
    if (choice.kind === "Proposed")
      return { kind: "Proposed", choice, request, topologies, attempts };
    if (choice.reason === "BudgetExceeded") return unknown(choice.reason);
    // This singleton layout had complete supplier inventories and failed physical checks.
    // Try a different legal form without touching any already committed geometry.
  }
  return unknown("SearchExhausted");
}
