import type { DurableId, Vec3 } from "@scenurgy/contracts";
import type { UnfixedBearingSeat } from "./bearing";

const tick = 125;
const inDomain = (n: number) => Number.isSafeInteger(n) && n % tick === 0 && Math.abs(n) <= 64_000;
const complete = (p: unknown): p is Vec3 =>
  Array.isArray(p) &&
  p.length === 3 &&
  [0, 1, 2].every((index) => {
    const n: unknown = p[index];
    return typeof n === "number" && inDomain(n);
  });
const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
const up = (x: number, quantum: number) => Math.ceil(x / quantum) * quantum;
const down = (x: number, quantum: number) => Math.floor(x / quantum) * quantum;

/** Longitudinal positions and bounds are measured along the directed corridor.
 * They constrain the whole footprint, not just the centre of the column. */
export interface FootprintWindow {
  readonly firstMm: number;
  readonly lastMm: number;
}

export interface BearingPositions {
  readonly frame: DurableId;
  readonly deckId: DurableId;
  readonly foundationId: DurableId;
  /** Lower edge of the deck, not the driving surface. */
  readonly start: Vec3;
  readonly end: Vec3;
  readonly widthMm: number;
  /** If set, the exact longitudinal footprint length must be honoured. */
  readonly lengthMm?: number;
  readonly windows: readonly FootprintWindow[];
  readonly cap: number;
}

export type FootprintChoices =
  | { readonly kind: "Invalid" }
  | { readonly kind: "BudgetExceeded" }
  | { readonly kind: "Empty" }
  | {
      readonly kind: "Candidates";
      /** True means a finite sampled alternative set, not an impossibility proof. */
      readonly truncated: boolean;
      readonly alternatives: readonly {
        readonly ordinal: number;
        readonly firstMm: number;
        readonly seat: Omit<UnfixedBearingSeat, "id">;
      }[];
    };

/** Enumerate exact stock placements along either cardinal axis and travel
 * direction. Compute the grade congruence in integer ticks, not floating
 * point or the list of all metre positions. Windows are disjoint by default
 * after union; a footprint is never allowed to cross an excluded gap.
 * Foundation geometry and support/clearance still have to be measured. */
export function bearingPositions(profile: BearingPositions): FootprintChoices {
  const { start, end, widthMm, lengthMm, windows, cap } = profile;
  if (windows.length > 16 || cap > 32) return { kind: "BudgetExceeded" };
  if (
    !complete(start) ||
    !complete(end) ||
    !inDomain(widthMm / 2) ||
    widthMm < 750 ||
    widthMm > 16000 ||
    !windows.length ||
    !Number.isSafeInteger(cap) ||
    cap < 1 ||
    (lengthMm !== undefined && (!inDomain(lengthMm) || lengthMm < 750 || lengthMm > 12000))
  )
    return { kind: "Invalid" };
  const x = end[0] - start[0],
    z = end[2] - start[2];
  if ((x === 0) === (z === 0)) return { kind: "Invalid" };
  const run = Math.abs(x || z),
    rise = end[1] - start[1];
  if (Math.abs(rise) > run || Math.abs(x === 0 ? start[0] : start[2]) + widthMm / 2 > 64000)
    return { kind: "Invalid" };
  // A valid roof point has integer height ticks: (rise/tick)*(offset/tick)
  // is divisible by run/tick. The minimal positive admissible offset is
  // therefore run/gcd(run/tick, |rise|/tick) millimetres.
  const spacing = run / gcd(run / tick, Math.abs(rise) / tick);
  const extent = lengthMm ?? up(Math.max(750, Math.min(2000, run)), spacing);
  if (extent % spacing || extent > 12000 || extent > run) return { kind: "Empty" };
  const holes = [...windows].sort((a, b) => a.firstMm - b.firstMm || a.lastMm - b.lastMm);
  const merged: { firstMm: number; lastMm: number }[] = [];
  for (const { firstMm, lastMm } of holes) {
    if (
      ![firstMm, lastMm].every(Number.isSafeInteger) ||
      firstMm < 0 ||
      lastMm > run ||
      firstMm >= lastMm
    )
      return { kind: "Invalid" };
    const before = merged.at(-1);
    if (before && firstMm <= before.lastMm) before.lastMm = Math.max(before.lastMm, lastMm);
    else merged.push({ firstMm, lastMm });
  }
  let counts = 0;
  const intervals = merged.flatMap(({ firstMm, lastMm }) => {
    const first = up(firstMm, spacing),
      last = down(lastMm - extent, spacing);
    if (last < first) return [];
    const count = 1 + (last - first) / spacing;
    const row = { first, start: counts, end: counts + count };
    counts += count;
    return [row];
  });
  if (!counts) return { kind: "Empty" };
  const size = Math.min(cap, counts);
  const point = (delta: number): Vec3 => [
    start[0] + Math.sign(x) * delta,
    start[1] + (((rise / tick) * (delta / tick)) / (run / tick)) * tick,
    start[2] + Math.sign(z) * delta,
  ];
  // Select a deterministic spread including both extremes. The stock solver
  // may prefer a physically verified join; we don't silently drop a whole
  // outer region just because a finer earlier window fills the cap.
  const alternatives = Array.from({ length: size }, (_, index) => {
    const ordinal =
      size === 1 ? Math.floor((counts - 1) / 2) : Math.floor((index * (counts - 1)) / (size - 1));
    const range = intervals.find((i) => ordinal >= i.start && ordinal < i.end);
    if (!range) throw Error("Invalid road interval index");
    const firstMm = range.first + (ordinal - range.start) * spacing;
    return {
      ordinal,
      firstMm,
      seat: {
        frame: profile.frame,
        deckId: profile.deckId,
        foundationId: profile.foundationId,
        kind: "column" as const,
        fromMm: point(firstMm),
        toMm: point(firstMm + extent),
        widthMm,
      },
    };
  });
  return { kind: "Candidates", truncated: counts > cap, alternatives };
}
