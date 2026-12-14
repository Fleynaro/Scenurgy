import { projected } from "./wall-share";
import type { FrontSpan } from "./wall-read";
import type { Cell, SitePlacement } from "../model";
import { installedUrbanSpacing } from "./connection-identity";
import { permitted } from "./avenue-reading";
import { fitsRim } from "./urban-rim";
import { promenadeBand, promenadeFrame, type PromenadeFrame } from "./promenade";
import type { FrontageZone, RegionContext, StreetPlot } from "./contracts";

interface Candidate {
  readonly plot: StreetPlot;
  /** A moved address must still permit the previously approved storeys. */
  readonly floorRange?: Cell;
  /** Existing registered affinity, measured setback and reproducible tie cost. */
  readonly score: number;
}
interface Street {
  readonly axis: PromenadeFrame;
  /** Negative and positive sides of the central tangent, stored consecutively. */
  readonly eligible: Uint8Array;
  /** Exact roster only when the caller restricts blank wall, not just share. */
  readonly count?: number;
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

/** @param available - Original compatible tangent samples on both sides.
 * @param remaining - Same strip without already assigned entrance samples.
 * @param count - Exact number of owners authorized on this street.
 * @returns A hint, not a coverage observation. With a finite roster,
 * repeatedly splitting the longest gap biases the first placements towards
 * powers of two. Prefer an entrance in each unfilled band instead. Score
 * the entire street, never delete an unbuildable interval. Every offer
 * survives, and only independently measured physical walls can pass. */
function distribute(available: Uint8Array, remaining: Uint8Array, count: number) {
  const n = remaining.length / 2;
  // Fractional distance is at most 0.5. Each higher key dominates
  // every lower tie: an empty band, then the under-served side, then
  // its centre. A finite sentinel keeps score(a)-score(b) defined
  // even for a pair of candidates outside the conservative mask.
  const costs = new Float64Array(2 * n).fill(8);
  const current = [0, 0] as [number, number],
    band = new Uint8Array(count);
  for (const side of [0, 1] as const) {
    const offset = side * Math.floor(count / 2),
      slots = side ? count - offset : Math.floor(count / 2);
    if (!slots) continue;
    for (let i = 0; i < n; i++) {
      const k = side * n + i;
      if (available[k] && !remaining[k]) {
        current[side]++;
        band[offset + Math.floor(((i + 0.5) * slots) / n)] = 1;
      }
    }
  }
  for (const side of [0, 1] as const) {
    const offset = side * Math.floor(count / 2),
      slots = side ? count - offset : Math.floor(count / 2);
    if (!slots) continue;
    for (let i = 0; i < n; i++) {
      const k = side * n + i;
      if (!remaining[k]) continue;
      const fraction = ((i + 0.5) * slots) / n;
      const j = Math.floor(fraction);
      costs[k] =
        Number(band[offset + j]) * 4 +
        (current[side] > current[side === 0 ? 1 : 0] ? 2 : 0) +
        Math.abs(fraction - j - 0.5);
    }
  }
  return costs;
}

/** @param context - Physical survey and exclusions. @param proposals - Effective,
 * disjoint or identical districts after validation.
 * @param full - Exact volumes where the optimistic physical slot limit
 * leaves no spare capacity for a change in street distribution.
 * @param debit - Optional
 * work comes out of the same finite proposal account, never native credit.
 * @returns A branch-local ordering for opted-in obligations only. The old
 * sequence is used when omitted or when no more ranking work is available.
 * Ranking never moves or synthesizes a candidate. Sorting only the unvisited
 * tail is essential: already tried combinations must not be enumerated as
 * permutations, and sibling branches must recover the original sequence.
 * The separately installed spacing pass may then test actual physical moves,
 * and only where there is no discretionary capacity left to sacrifice. */
export function continuityOrder<T extends Candidate>(
  context: RegionContext,
  proposals: readonly { readonly zone: FrontageZone; readonly offers: readonly T[] }[],
  full: ReadonlySet<string>,
  debit: (work: number) => boolean,
) {
  if (!proposals.some((q) => q.zone.continuity || q.zone.maxWallGap !== undefined)) return;
  const streets = new Map<string, Street>();
  // Proposals already follow canonical scarcity and ID order. Reversing
  // authored declarations cannot change who spends the finite hints.
  for (const { zone } of proposals) {
    if (
      streets.has(zone.id) ||
      (!zone.continuity && zone.maxWallGap === undefined) ||
      full.has([...zone.min, ...zone.end].join(":"))
    )
      continue;
    const f = promenadeFrame(zone.promenade, true);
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
    const restricted = group.some(({ zone: q }) => q.maxWallGap !== undefined);
    const street = {
      axis: f,
      eligible: eligibleSides(context, zone, f, depth),
      ...(restricted && { count: group.reduce((sum, q) => sum + q.zone.count[0], 0) }),
    };
    for (const q of group) streets.set(q.zone.id, street);
  }
  if (!streets.size) return;
  const shift =
    installedUrbanSpacing(context.kit, context.grant.catalog) &&
    proposals.every(({ zone }) => zone.count[0] === zone.count[1])
      ? (
          chosen: readonly T[],
          selected: readonly StreetPlot[],
          walls: WeakMap<SitePlacement, FrontSpan>,
          read: (offer: T) => StreetPlot | undefined,
          replace: (index: number, next: T) => boolean,
        ) => {
          closeGaps(
            context,
            new Map(proposals.map((p) => [p.zone.id, p.offers])),
            streets,
            chosen,
            selected,
            walls,
            read,
            replace,
            debit,
          );
        }
      : undefined;
  const rank = (
    id: string,
    offers: readonly T[],
    start: number,
    placed: readonly StreetPlot[],
    spread = false,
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
    const order =
      spread && street.count && debit(street.eligible.length * 4 + street.count)
        ? distribute(street.eligible, mask, street.count)
        : costs(mask);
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
  return { rank, shift, spread: proposals.some((q) => q.zone.maxWallGap !== undefined) };
}

// Each current placement gets one bounded turn. Its two adjacent blank
// lengths can change; all other gaps remain untouched. Minimize the worst
// of those two, with at least as much actual frontage. No cross-side exchanges,
// no sacrificing a protected notch and no reduction in hard owner count.
function closeGaps<T extends Candidate>(
  context: RegionContext,
  offers: ReadonlyMap<string, readonly T[]>,
  roads: ReadonlyMap<string, Street>,
  chosen: readonly T[],
  selected: readonly StreetPlot[],
  observations: WeakMap<SitePlacement, FrontSpan>,
  read: (offer: T) => StreetPlot | undefined,
  replace: (index: number, next: T) => boolean,
  debit: (work: number) => boolean,
) {
  const pitch = context.field.plan.cellSize;
  for (const [i, p] of chosen.entries()) {
    const plot = selected[i],
      street = roads.get(p.plot.zone),
      options = offers.get(p.plot.zone);
    if (
      !plot ||
      !street ||
      !options ||
      !debit(street.eligible.length + chosen.length + options.length * 2)
    )
      continue;
    const { item } = plot;
    if (item.pin || item.facing !== undefined) continue;
    const old = projected(street.axis, plot, observations, pitch);
    if (!old) continue;
    const n = street.eligible.length / 2;
    const u = slot(street, plot);
    if (!street.eligible[u]) continue;
    const edge = u < n ? 0 : n;
    let a = u,
      b = u;
    while (a > edge && street.eligible[a - 1]) --a;
    while (b < edge + n - 1 && street.eligible[b + 1]) ++b;
    const step = pitch * Math.hypot(1, street.axis.rise / street.axis.run);
    let left = a - 1,
      right = b + 1,
      start = (a - edge) * step,
      stop = (b - edge + 1) * step;
    for (const q of selected) {
      if (q === plot || roads.get(q.zone) !== street) continue;
      const j = slot(street, q);
      if (j <= left || j >= right) continue;
      const span = projected(street.axis, q, observations, pitch);
      if (!span) {
        start = Infinity;
        break;
      }
      if (j < u) {
        left = j;
        start = span.high;
      } else {
        right = j;
        stop = span.low;
      }
    }
    if (!(old.low > start && old.high < stop)) continue;
    const worst = Math.max(old.low - start, stop - old.high);
    const moveForward = stop - old.high > old.low - start;
    // Measure candidates before ordering them. A different signed address
    // can draw a different native variant even when its stock role, colour
    // and parcel dimensions agree. Never treat equal pads as equal masonry.
    const pick: { proposal: T; next: number }[] = [];
    for (const q of options) {
      const target = q.plot.item,
        s = slot(street, q.plot);
      if (
        !(s > left && s < right) ||
        s === u ||
        q.plot.port !== plot.port ||
        target.pin ||
        target.facing !== undefined ||
        item.turn !== target.turn ||
        target.form !== item.form ||
        target.width !== item.width ||
        target.depth !== item.depth ||
        target.y !== item.y ||
        target.style.hue !== item.style.hue ||
        target.style.period !== item.style.period ||
        target.style.richness !== item.style.richness ||
        (item.floors !== target.floors &&
          (!q.floorRange || item.floors < q.floorRange[0] || item.floors > q.floorRange[1]))
      )
        continue;
      if (s > u !== moveForward) continue;
      const proposal = { ...q, plot: { ...q.plot, item: { ...q.plot.item, floors: item.floors } } };
      const move = read(proposal);
      if (!move) continue;
      const span = projected(street.axis, move, observations, pitch);
      if (!span || span.width < old.width || span.low <= start || span.high >= stop) continue;
      const next = Math.max(span.low - start, stop - span.high);
      if (next + 1e-4 >= worst) continue;
      pick.push({ proposal, next });
    }
    if (!pick.length || !debit(pick.length * (1 + Math.ceil(Math.log2(pick.length))))) continue;
    pick.sort((a, b) => a.next - b.next || a.proposal.score - b.proposal.score);
    for (const { proposal } of pick) if (replace(i, proposal)) break;
  }
}
