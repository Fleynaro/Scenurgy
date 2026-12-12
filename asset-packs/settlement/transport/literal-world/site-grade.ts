import { freezeData, parseDurableId, parseLocalId, type Vec3 } from "@scenurgy/contracts";
import type { UnfixedBearingSeat } from "../bearing";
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
const regularUpperRunMm = 8000;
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
    !grid(upperRunMm, 5000, 12000) ||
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
  const upperFoot = (fraction: number) =>
    rampRunMm + Math.round((upperRunMm * fraction) / quantum) * quantum;

  const feet: UnfixedBearingSeat[] = [];
  const spans = [
    ["incline-a", incline.owner, first, first + cap],
    ["incline-b", incline.owner, second, second + cap],
    ["upper-a", upper.owner, upperFoot(0.25), upperFoot(0.25) + capLengthMm],
    ["upper-b", upper.owner, upperFoot(0.7), upperFoot(0.7) + capLengthMm],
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
