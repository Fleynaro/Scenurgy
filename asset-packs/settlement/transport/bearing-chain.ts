import type { DurableId, Vec3 } from "@scenurgy/contracts";
import {
  buildRoadBearing,
  verifyRoadBearing,
  type BearingContributor,
  type RoadBearing,
  type RoadBearingRequest,
  type RoadBearingSurvey,
  type RoadBearingVerification,
} from "./bearing";

export interface BearingCandidate {
  readonly request: RoadBearingRequest;
  /** Registered, authority-filtered physical source, not an elevation sample. */
  readonly foundation: RoadBearingSurvey["foundation"];
  /** A required candidate is a hard author pin, not a preference. */
  readonly pinned?: boolean;
  readonly cost: number;
}

export interface SupportedSpanDemand {
  readonly deck: BearingContributor;
  /** End station top centres of the authorized deck in its registered frame. */
  readonly fromMm: Vec3;
  readonly toMm: Vec3;
  readonly minCount: number;
  /** Whole-millimetre gap cap, including from either endpoint to its nearest support. */
  readonly maxGapMm: number;
  readonly candidates: readonly BearingCandidate[];
  readonly clearances: RoadBearingSurvey["clearances"];
}

interface MeasuredBearing {
  readonly stock: RoadBearing;
  readonly request: RoadBearingRequest;
  readonly evidence: Extract<RoadBearingVerification, { kind: "Verified" }>;
}

export type SupportedSpanSelection =
  | { readonly kind: "Verified"; readonly bearings: readonly MeasuredBearing[] }
  | {
      readonly kind: "Unresolved";
      readonly reason: "Profile" | "BudgetExceeded" | "PinnedBearing" | "NoSupportedChain";
      readonly bearing?: DurableId;
      readonly physical?: Extract<RoadBearingVerification, { kind: "Rejected" }>;
    };

interface Option extends MeasuredBearing {
  readonly first: number;
  readonly last: number;
  readonly cost: number;
  readonly pinned: boolean;
}
interface Prefix {
  readonly cost: number;
  readonly prior: number;
}

/** The candidate issuer and selector must share the same bounded cost domain. */
export const validBearingCost = (cost: number): boolean =>
  Number.isSafeInteger(cost) && cost >= 0 && cost <= 1_000_000;

const exact = (mm: number) => Number.isSafeInteger(mm * 2) && Math.abs(mm) <= 64000;
const byStation = (a: Option, b: Option) =>
  a.first - b.first || a.last - b.last || (a.request.id < b.request.id ? -1 : 1);

/** Choose a measured non-overlapping longitudinal chain. Fewer units are preferred;
 * among equal counts prefer lower survey cost, then the stable station order.
 * This is a contact and spacing policy, not a calculation of soil or span load capacity.
 * The caller authorizes the input candidates and any eventual publication. */
export function selectSupportedSpan(
  demand: SupportedSpanDemand,
  signal?: AbortSignal,
): SupportedSpanSelection {
  signal?.throwIfAborted();
  const { deck, fromMm: a, toMm: b, minCount, maxGapMm, candidates, clearances } = demand;
  if (candidates.length > 64 || clearances.length > 64)
    return { kind: "Unresolved", reason: "BudgetExceeded" };
  const axis = a[2] === b[2] && a[0] !== b[0] ? 0 : a[0] === b[0] && a[2] !== b[2] ? 2 : undefined;
  if (
    !deck.id ||
    !deck.frame ||
    axis === undefined ||
    ![...a, ...b].every(exact) ||
    !Number.isSafeInteger(minCount) ||
    minCount < 1 ||
    minCount > 64 ||
    !Number.isSafeInteger(maxGapMm) ||
    maxGapMm <= 0 ||
    new Set(candidates.map(({ request }) => request.id)).size !== candidates.length ||
    candidates.some(({ cost, request }) => !request.id || !validBearingCost(cost))
  )
    return { kind: "Unresolved", reason: "Profile" };
  const sign = Math.sign(b[axis] - a[axis]);
  const run = Math.abs(b[axis] - a[axis]);
  const options: Option[] = [];
  for (const { request, foundation, pinned, cost } of candidates) {
    signal?.throwIfAborted();
    const u = sign * (request.fromMm[axis] - a[axis]);
    const v = sign * (request.toMm[axis] - a[axis]);
    // Endpoints are *transverse* edge midpoints. A column whose own run
    // is perpendicular to this chain occupies its full cap width along the
    // chain, not a zero-width station. Keep overlapping caps and the
    // overhanging edges of endpoint bearings out of the same witness.
    const half = u === v ? request.widthMm / 2 : 0;
    const first = Math.min(u, v) - half,
      last = Math.max(u, v) + half;
    let stock: RoadBearing | undefined;
    if (request.deckId === deck.id && first >= 0 && last <= run) {
      try {
        stock = buildRoadBearing(request);
      } catch (error) {
        if (!(error instanceof RangeError) || error.message !== "Unsupported road bearing")
          throw error;
      }
    }
    const evidence = verifyRoadBearing(request, stock, { deck, foundation, clearances });
    if (evidence.kind === "Rejected" || !stock) {
      if (pinned && evidence.kind === "Rejected")
        return {
          kind: "Unresolved",
          reason: "PinnedBearing",
          bearing: request.id,
          physical: evidence,
        };
      continue;
    }
    options.push({ stock, request, evidence, first, last, cost, pinned: pinned === true });
  }
  options.sort(byStation);
  const n = options.length;
  // Prefix pin count makes every candidate transition O(1) in the number of protected pins.
  const pins = new Uint8Array(n + 1);
  for (const [i, x] of options.entries()) pins[i + 1] = (pins[i] ?? 0) + Number(x.pinned);
  const states = options.map(() => new Map<number, Prefix>());
  for (const [i, current] of options.entries()) {
    signal?.throwIfAborted();
    const at = states[i];
    if (!at) throw Error("Missing support-chain state");
    if (current.first <= maxGapMm && pins[i] === 0) at.set(1, { cost: current.cost, prior: -1 });
    for (let prior = 0; prior < i; prior++) {
      const before = options[prior];
      if (
        !before ||
        current.first < before.last ||
        current.first - before.last > maxGapMm ||
        pins[i] !== pins[prior + 1]
      )
        continue;
      for (const [count, pref] of states[prior] ?? []) {
        const nextCost = pref.cost + current.cost;
        const previous = at.get(count + 1);
        if (!previous || nextCost < previous.cost) at.set(count + 1, { cost: nextCost, prior });
      }
    }
  }
  let selected: { index: number; count: number; cost: number } | undefined;
  for (const [index, option] of options.entries()) {
    if (run - option.last > maxGapMm || pins[index + 1] !== pins[n]) continue;
    for (const [count, state] of states[index] ?? []) {
      if (count < minCount) continue;
      if (
        !selected ||
        count < selected.count ||
        (count === selected.count && state.cost < selected.cost)
      )
        selected = { index, count, cost: state.cost };
    }
  }
  if (!selected) return { kind: "Unresolved", reason: "NoSupportedChain" };
  const chosen: MeasuredBearing[] = [];
  for (let { index, count } = selected; index >= 0; count--) {
    const option = options[index],
      state = states[index]?.get(count);
    if (!option || !state) throw Error("Incomplete support-chain witness");
    const { request, stock, evidence } = option;
    chosen.push({ request, stock, evidence });
    index = state.prior;
  }
  return { kind: "Verified", bearings: chosen.reverse() };
}
