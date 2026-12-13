import { permitted } from "./avenue-reading";
import { fitsRim } from "./urban-rim";
import { promenadeBand, promenadeFrame, type PromenadeFrame } from "./promenade";
import type { FrontageZone, RegionContext, StreetPlot } from "./contracts";

interface Candidate {
  readonly plot: StreetPlot;
  /** Existing registered affinity, measured setback and reproducible tie cost. */
  readonly score: number;
}
interface Street {
  readonly axis: PromenadeFrame;
  /** Negative and positive sides of the central tangent, stored consecutively. */
  readonly eligible: Uint8Array;
}

/** @param context - Original authorized field, not an inferred envelope.
 * @param zone - Effective street boundaries, including shared polygon restrictions.
 * @param f - One straight measured tangent between the two short return tapers.
 * @param depth - Minimum pitch from the street to an outer rear collar.
 * @returns Land outside the exact public shoulder up to this minimum.
 * Checks here identify deliberate gaps, not a certificate of feasibility.
 * A notch, protected park or other road splits the scoring interval. The
 * solver still independently proves the entire pad, halo and native body.
 * The public strip itself already requires a one-cell halo. Testing just
 * the first sample would thus miss a protected recess behind that halo. */
function eligibleSides(
  context: RegionContext,
  zone: FrontageZone,
  f: PromenadeFrame,
  depth: number,
) {
  const n = f.last - f.first - 5;
  const mask = new Uint8Array(2 * n);
  for (let k = 0; k < n; k++) {
    const i = f.first + 3 + k;
    const band = promenadeBand(f, i, zone.walkWidth);
    if (!band) continue;
    for (const side of [0, 1]) {
      const offset = side * n + k;
      mask[offset] = 1;
      for (let d = 1; d <= depth; d++) {
        const transverse = side === 0 ? band.low - d : band.high + d;
        const x = f.axis === 0 ? i : transverse,
          z = f.axis === 0 ? transverse : i;
        if (!permitted(context, zone, x, z) || !fitsRim(zone.outline, x, z)) {
          mask[offset] = 0;
          break;
        }
        const t = context.field.sample(x, z);
        if (t.excluded || t.water || t.bridge || t.road) {
          mask[offset] = 0;
          break;
        }
      }
    }
  }
  return mask;
}

/** @param street - The receiving side masks. @param plot - One already
 * eligible signed frontage candidate. @returns Tangent station of the door
 * landing. This is not a guess at actual facade width or recognition. */
function slot({ axis: f, eligible }: Street, plot: StreetPlot) {
  const positive = plot.item.at[f.cross] > plot.front[f.cross];
  return plot.front[f.axis] - f.first - 3 + (positive ? eligible.length / 2 : 0);
}

/** @param mask - Remaining frontable land, excluding existing approaches.
 * @returns A total ordering over every station on both sides. All station
 * lengths share an exact metric multiplier pitch*hypot(1,rise/run).
 * Taking a station out of the longest open interval first, then minimizing
 * the larger remainder, lexicographically minimizes the descending list of
 * gap lengths for ONE additional entrance. A midpoint tie also ties the
 * other remainder. Ends participate. This is not a global optimum claim. */
function costs(mask: Uint8Array) {
  const n = mask.length / 2,
    cost = new Uint16Array(mask.length);
  // n <= 123, so a radix of n+1 keeps the two ordering keys independent.
  cost.fill((n + 1) * (n + 1));
  for (const first of [0, n]) {
    let k = first;
    while (k < first + n) {
      if (!mask[k]) {
        k++;
        continue;
      }
      const left = k;
      while (k < first + n && mask[k]) k++;
      const classKey = (n - (k - left)) * (n + 1);
      for (let i = left; i < k; i++) cost[i] = classKey + Math.max(i - left, k - i - 1);
    }
  }
  return cost;
}

/** @param context - Physical survey and exclusions. @param proposals - Effective,
 * disjoint or identical districts after validation.
 * @param full - Exact volumes where the optimistic physical slot limit
 * leaves no spare capacity for a change in street distribution.
 * @param debit - Optional
 * work comes out of the same finite proposal account, never native credit.
 * @returns A branch-local ordering for opted-in obligations only. The old
 * sequence is used when omitted or when no more ranking work is available.
 * Never move, remove or synthesize a candidate. Sorting only the unvisited
 * tail is essential: already tried combinations must not be enumerated as
 * permutations, and sibling branches must recover the original sequence. */
export function continuityOrder(
  context: RegionContext,
  proposals: readonly { readonly zone: FrontageZone; readonly offers: readonly Candidate[] }[],
  full: ReadonlySet<string>,
  debit: (work: number) => boolean,
) {
  if (!proposals.some((q) => q.zone.continuity)) return;
  const streets = new Map<string, Street>();
  // Proposals already follow canonical scarcity and ID order. Reversing
  // authored declarations cannot change who spends the finite hints.
  for (const { zone } of proposals) {
    if (!zone.continuity || full.has([...zone.min, ...zone.end].join(":"))) continue;
    const f = promenadeFrame(zone.promenade);
    const group = proposals.filter(
      ({ zone: g }) =>
        g.min[0] === zone.min[0] &&
        g.min[1] === zone.min[1] &&
        g.end[0] === zone.end[0] &&
        g.end[1] === zone.end[1],
    );
    if (!f || !debit(group.reduce((count, q) => count + q.offers.length, 0))) continue;
    // Project only the minimum depth for which *some* registered service
    // found an admissible lot. Never fill in parks just because the street
    // surface and its own clearance can still follow the original line.
    let depth = Infinity;
    for (const { offers } of group)
      for (const offer of offers) depth = Math.min(depth, offer.plot.item.depth + 1);
    if (!Number.isFinite(depth) || !debit(2 * depth * (f.last - f.first))) continue;
    const street = { axis: f, eligible: eligibleSides(context, zone, f, depth) };
    for (const q of group) streets.set(q.zone.id, street);
  }
  if (!streets.size) return;
  return <T extends Candidate>(
    id: string,
    offers: readonly T[],
    start: number,
    placed: readonly StreetPlot[],
  ) => {
    const street = streets.get(id),
      n = offers.length - start;
    if (
      !street ||
      n < 2 ||
      !debit(2 * street.eligible.length + placed.length + n * (1 + (32 - Math.clz32(n - 1))))
    )
      return;
    const mask = street.eligible.slice();
    for (const p of placed) if (streets.get(p.zone) === street) mask[slot(street, p)] = 0;
    const order = costs(mask);
    const score = (offer: T) => order[slot(street, offer.plot)] ?? Number.MAX_SAFE_INTEGER;
    return offers
      .slice(start)
      .sort(
        (a, b) =>
          score(a) - score(b) ||
          a.score - b.score ||
          (a.plot.item.id < b.plot.item.id ? -1 : a.plot.item.id > b.plot.item.id ? 1 : 0),
      );
  };
}
