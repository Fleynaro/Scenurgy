import { freezeData, parseDurableId, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { BearingClearance, UnfixedBearingSeat } from "../bearing";
import { frame } from "./catalog";
import type { LiftRead } from "./elevation";
import type { LiteralLiftRole, LiteralLiftSelection, literalLiftMembers } from "./lift-catalog";
import type { FixedGradePlan } from "./replay-plan";

/** Local goal relative to a verified landing, not an authored lane graph. */
export interface LiteralGradeRequirement {
  /** Desired finish elevation above the landing, in lattice millimetres. */
  readonly riseMm: number;
  /** Maximum whole approach gradient, in parts per thousand. */
  readonly gradePermille: number;
  /** Optional exact horizontal ramp length. Omission delegates the run to stock. */
  readonly rampRunMm?: number;
  /** Optional exact length of the upper level lane. */
  readonly upperRunMm?: number;
  /** Explicitly allow a separately measured lower street to remain in use
   * beneath the new stock, without creating a route into it. */
  readonly protectRetainedCrossing?: true;
}

const quantum = 125;
// Geometry is existing column stock; this is only the supported layout
// envelope for these four pieces, not a generic structure design rating.
const capWidthMm = 750;
const capLengthMm = 1000;
const minimumSeatHeightMm = 1625; // Current stock's actual minimum cap height.
const maxGapMm = 14000; // Bounded approach policy checked by the shared verifier.
const minimumRampMm = 12000;
const maximumRampMm = 36000;
const minUpperRunMm = 5000;
const regularUpperRunMm = 8000;
const maxUpperRunMm = 12000;
const grid = (n: number, low: number, high: number) =>
  Number.isSafeInteger(n) && n % quantum === 0 && n >= low && n <= high;

/** The existing append batch still mints all owner IDs from the admitted command. */
export const indexedGradeRoles = freezeData<readonly LiteralLiftRole[]>([
  { role: parseLocalId("incline", ""), kind: "lane" },
  { role: parseLocalId("upper", ""), kind: "lane" },
  ...["incline-a", "incline-b", "upper-a", "upper-b"].map((role) => ({
    role: parseLocalId(role, ""),
    kind: "bearing" as const,
  })),
]);

/** @param goal - Relative author intent. @returns The exact bounded run/rise
 * request to review. Defaults use a whole run/rise ratio so the ramp's cap
 * elevations can recur on the existing lattice. It does not certify fit. */
export function normalizeIndexedSiteGrade(goal: LiteralGradeRequirement) {
  const { riseMm, gradePermille } = goal;
  if (
    !grid(riseMm, 2500, 8000) ||
    !Number.isSafeInteger(gradePermille) ||
    gradePermille < 1 ||
    gradePermille > 1000
  )
    return;
  const rampRunMm =
    goal.rampRunMm ??
    riseMm * Math.max(Math.ceil(1000 / gradePermille), Math.ceil(minimumRampMm / riseMm));
  const upperRunMm = goal.upperRunMm ?? regularUpperRunMm;
  // The ceiling is a hard constraint for both the projected ramp and the
  // original literal incline. Exact author pins are never silently extended.
  if (
    !grid(rampRunMm, minimumRampMm, maximumRampMm) ||
    !grid(upperRunMm, minUpperRunMm, maxUpperRunMm) ||
    riseMm * 1000 > gradePermille * rampRunMm
  )
    return;
  const protect = goal.protectRetainedCrossing === true;
  const key = [
    protect ? "site-grade-crossing/1" : "site-grade/1",
    riseMm,
    rampRunMm,
    upperRunMm,
  ].join(":");
  return { key, riseMm, gradePermille, rampRunMm, upperRunMm, protect } as const;
}
/** A historical opaque label never activates the variant by itself. It
 * must match the actual submitted goal as well as its explicit fixed proof
 * policy. The latter is absent in every archived original-grade receipt. */
export function indexedCrossingSelection(selection: LiteralLiftSelection): boolean {
  const match = /^site-grade-crossing\/1:(\d{4}):(\d{5}):(\d{4,5})$/u.exec(selection.review);
  if (!match) return false;
  const goal = normalizeIndexedSiteGrade({
    riseMm: Number(match[1]),
    rampRunMm: Number(match[2]),
    upperRunMm: Number(match[3]),
    gradePermille: selection.gradePermille,
    protectRetainedCrossing: true,
  });
  return goal?.key === selection.review;
}

type Grade = NonNullable<ReturnType<typeof normalizeIndexedSiteGrade>>;
type Slot = ReturnType<typeof literalLiftMembers>[number];
export type IndexedSiteGradeNomination = Omit<FixedGradePlan, "feet"> & {
  readonly feet: readonly UnfixedBearingSeat[];
};

/** Stock-relative first edge of the two existing 1 m column caps. Both
 * the ranker and the stock projector must use the same quantization. */
function upperSeats(runMm: number) {
  const at = (fraction: number) => Math.round((runMm * fraction) / quantum) * quantum;
  return [at(0.25), at(0.7)] as const;
}

/** Original-frame apron in lattice millimetres, used only for a traffic window. */
export type MeasuredGradeApron = Pick<
  LiftRead["observation"],
  "toMm" | "landingEndMm" | "widthMm" | "headroomMm"
>;

/** @param apron - Actually re-opened apron in the original World frame.
 * @param goal - The already attempted default; rise, grade and ramp stay fixed.
 * @param halfPageMm - Certified source half-extent in the same frame.
 * @param beyondMm - One observed cell beyond the longest trial, where available.
 * @returns The finite approach scope and a nominal length/seat ranker. It
 * never certifies clearance, skips the independent solver or gains authority. */
export function indexedUpperGradeSearch(
  apron: MeasuredGradeApron,
  goal: Grade,
  halfPageMm: number,
  beyondMm: number,
) {
  if (
    !goal.protect ||
    !Number.isSafeInteger(halfPageMm) ||
    !Number.isSafeInteger(beyondMm) ||
    beyondMm <= 0
  )
    return;
  const { toMm, landingEndMm, widthMm } = apron;
  const axis = toMm[2] === landingEndMm[2] ? 0 : 2;
  const cross = axis === 0 ? 2 : 0;
  const sign = Math.sign(landingEndMm[axis] - toMm[axis]);
  const crest = landingEndMm[axis] + sign * goal.rampRunMm;
  const side = landingEndMm[cross];
  const shoulder = widthMm / 2;
  const extent = Math.min(64000, halfPageMm);
  const visibleRun = extent - sign * crest;
  // The measured verifier needs the same 125 mm station collar inside the
  // actual Site. The extra search read distinguishes the far roadway edge
  // from a box merely clipped at the longest possible proposed deck.
  const limit = Math.min(maxUpperRunMm, visibleRun - shoulder - quantum);
  const horizon = Math.min(visibleRun, maxUpperRunMm + beyondMm);
  if (
    !sign ||
    toMm[cross] !== side ||
    Math.abs(crest) >= extent ||
    Math.abs(side) + shoulder > extent ||
    limit < minUpperRunMm
  )
    return;
  const tail = crest + sign * horizon;
  const a = Math.min(crest, tail),
    b = Math.max(crest, tail);
  const minMm: readonly [number, number] = axis === 0 ? [a, side - shoulder] : [side - shoulder, a];
  const maxMm: readonly [number, number] = axis === 0 ? [b, side + shoulder] : [side + shoulder, b];

  /** @param traffic - Independently measured lower traffic boxes in this
   * measured window only. @returns At most 57 projected lengths in stock
   * space, preferring nominally clear seats before near-default lengths.
   * A pruned far endpoint cannot cross even the first complete measured
   * road band; any other overlap is a priority only, never a proof cut. */
  function lengths(traffic: readonly BearingClearance[]) {
    if (!traffic.length || traffic.length > 48) return [];
    const intervals = traffic
      .map((box) =>
        sign > 0
          ? ([box.minMm[axis] - crest, box.maxMm[axis] - crest] as const)
          : ([crest - box.maxMm[axis], crest - box.minMm[axis]] as const),
      )
      .sort(([a, b], [c, d]) => a - c || b - d);
    const first = intervals[0];
    if (!first) return [];
    let end = first[1];
    for (const [near, far] of intervals) {
      if (near > end) break;
      end = Math.max(end, far);
    }
    if (end >= horizon || end > limit) return [];
    const candidates: { run: number; pierRisks: number }[] = [];
    const from = Math.max(minUpperRunMm, Math.ceil(end / quantum) * quantum);
    for (let run = from; run <= limit; run += quantum) {
      if (run === goal.upperRunMm) continue;
      const pierRisks = upperSeats(run).reduce(
        (count, u) => count + Number(intervals.some(([lo, hi]) => lo < u + capLengthMm && hi > u)),
        0,
      );
      candidates.push({ run, pierRisks });
    }
    return candidates
      .sort(
        (a, b) =>
          a.pierRisks - b.pierRisks ||
          Math.abs(a.run - goal.upperRunMm) - Math.abs(b.run - goal.upperRunMm) ||
          a.run - b.run,
      )
      .map(({ run }) => run);
  }
  return { minMm, maxMm, lengths };
}

/** @returns Greatest common divisor of two positive lattice-station counts. */
function gcd(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}

/** @param prior - Actual original retained prefix, already physically proven.
 * @param goal - Normalized relative stock goal. @param slots - Roles minted by
 * the existing grade command. @returns One finite stock candidate, not a
 * height observation, placement grant or assertion that another plan fails. */
export function projectIndexedSiteGrade(
  prior: LiftRead,
  goal: Grade,
  slots: readonly Slot[],
): IndexedSiteGradeNomination | undefined {
  const { observation, source } = prior;
  const { toMm, landingEndMm, widthMm, headroomMm, landingThicknessMm } = observation;
  const { riseMm, rampRunMm, upperRunMm, gradePermille } = goal;
  const owners = new Map(slots.map(({ role, owner, kind }) => [String(role), { owner, kind }]));
  const incline = owners.get("incline");
  const upper = owners.get("upper");
  if (
    source.frame !== frame ||
    widthMm < capWidthMm ||
    slots.length !== indexedGradeRoles.length ||
    !incline ||
    incline.kind !== "lane" ||
    !upper ||
    upper.kind !== "lane"
  )
    return;
  const axis = toMm[2] === landingEndMm[2] ? 0 : 2;
  const across = axis === 0 ? 2 : 0;
  const direction = Math.sign(landingEndMm[axis] - toMm[axis]);
  if (!direction || toMm[across] !== landingEndMm[across]) return;
  const exit = parseDurableId(incline.owner + ":departure", "");
  const peak = parseDurableId(incline.owner + ":crest", "");
  const destination = parseDurableId(upper.owner + ":arrival", "");
  const station = (offsetMm: number, deltaMm: number): Vec3 => {
    const point: [number, number, number] = [...landingEndMm];
    point[axis] += direction * offsetMm;
    point[1] += deltaMm;
    return point;
  };
  const end = station(rampRunMm + upperRunMm, riseMm);
  if (end.some((n) => !grid(n, -64000, 64000))) return;

  // With integer coordinates on both axes, a cap edge can lie exactly on the
  // inclined deck only at multiples of run/gcd(run ticks, rise ticks).
  // Never round the cap height or seed a temporary synthetic foundation.
  const step = rampRunMm / gcd(rampRunMm / quantum, riseMm / quantum);
  const cap = Math.ceil(capLengthMm / step) * step;
  const first =
    Math.ceil(Math.max(rampRunMm / 2, (minimumSeatHeightMm * rampRunMm) / riseMm) / step) * step;
  // Bias the uphill cap toward the last fifth, leaving room for stock
  // contact on both sides. Actual separation and cover still require proof.
  const second = Math.max(first + cap + step, Math.round((0.8 * rampRunMm) / step) * step);
  if (first > maxGapMm || second + cap >= rampRunMm) return;
  // Stagger the two level seats inside the span; neither cap covers its
  // terminal face. Their support comes from actual independent ground reads.
  const [firstUpperSeat, secondUpperSeat] = upperSeats(upperRunMm);
  const upperA = rampRunMm + firstUpperSeat;
  const upperB = rampRunMm + secondUpperSeat;

  const feet: UnfixedBearingSeat[] = [];
  const spans = [
    ["incline-a", incline.owner, first, first + cap],
    ["incline-b", incline.owner, second, second + cap],
    ["upper-a", upper.owner, upperA, upperA + capLengthMm],
    ["upper-b", upper.owner, upperB, upperB + capLengthMm],
  ] as const;
  // The first cap is nominated by the nominal stock's minimum height above
  // the landing bed; only independently measuring each actual soil footprint
  // can determine whether its supporting column is buildable.
  const underside = (offset: number) =>
    (Math.min(offset, rampRunMm) * riseMm) / rampRunMm - landingThicknessMm;
  for (const [role, deckId, a, b] of spans) {
    const slot = owners.get(role);
    if (slot?.kind !== "bearing") return;
    feet.push({
      id: slot.owner,
      kind: "column",
      frame,
      deckId,
      foundationId: source.owner,
      fromMm: station(a, underside(a)),
      toMm: station(b, underside(b)),
      widthMm: capWidthMm,
    });
  }
  const grounding = { minCount: 2, maxGapMm };
  const { fromM, bedM } = observation;
  return {
    source: source.owner,
    literal: { fromM, toMm, landingEndMm, widthMm, headroomMm, landingThicknessMm, bedM },
    exit,
    destination,
    profile: { widthMm, headroomMm, thicknessMm: landingThicknessMm, gradePermille },
    stations: [
      { id: exit, atMm: landingEndMm },
      { id: peak, atMm: station(rampRunMm, riseMm) },
      { id: destination, atMm: end },
    ],
    corridors: [
      {
        lane: { id: incline.owner, from: exit, to: peak, mode: "ramp", traffic: "forward" },
        grounding,
      },
      {
        lane: { id: upper.owner, from: peak, to: destination, mode: "level", traffic: "forward" },
        grounding,
      },
    ],
    required: [],
    forbidden: [],
    feet,
    ...(goal.protect && { clearance: "retained-pavement/v1" as const }),
  };
}
