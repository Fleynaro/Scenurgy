import { frontierLane } from "../frontier";
import type { Cell } from "../model";
import { bankCorners, type TributaryDomain } from "./tributary-domain";
import type { TributaryRun } from "./tributary-grant";

/** A local terrain label in an oriented lattice. */
type Label = { readonly at: Cell; readonly score: number; readonly prior?: Label };

/** @param d - Independent raw boundary and work account.
 * @param at - Candidate, not a preselected wet station.
 * @param first - Immediate connection may touch only its own unchanged parent.
 * @returns Free substrate or no permission to cut here. */
function freeSide(d: TributaryDomain, at: Cell, first: boolean) {
  const soil = d.read(at);
  if (
    !d.withinBank(at) ||
    !soil ||
    soil.water ||
    soil.port ||
    soil.road ||
    soil.bridge ||
    soil.excluded
  )
    return;
  d.work.spend(8);
  if (
    !bankCorners(at, (p) => {
      const t = d.read(p);
      if (!t || t.road || t.excluded || t.bridge) return false;
      return t.water ? first && t.port === d.port.id && t.y === d.port.y : !t.port;
    })
  )
    return;
  return soil;
}

/** @param d - Authenticated metric frame. @param origin - Candidate
 * confluence. @param sign - Right (+1) or left (-1), looking downstream.
 * @param steps - Total span including the level joining lip.
 * @returns Least earthwork compatible source in the outward quadrant.
 * Both possible incoming edges lead from the preceding Manhattan shell;
 * two rolling rows suffice. No backtracking or unbounded walk to a spring.
 * Keeping the first two stations transverse leaves an actual T connection,
 * not a corner touch or a second wet edge running alongside the parent. */
function path(d: TributaryDomain, origin: Cell, sign: number, steps: number) {
  const depth = d.depth(origin),
    lateral = d.lateral(origin);
  let row: Array<Label | undefined> = [{ at: origin, score: 0 }];
  for (let i = 1; i <= steps; i++) {
    const next: Array<Label | undefined> = [];
    const head = d.port.y + d.rise * ((i - 1) / (steps - 1));
    const cap = Math.min(Math.max(0, i - 2), steps - d.reach, d.bound - 1 - depth);
    for (let k = 0; k <= cap; k++) {
      d.work.spend();
      const a = row[k],
        b = row[k - 1];
      const from = a && (!b || a.score <= b.score) ? a : b;
      if (!from) continue;
      const at = d.point(depth + k, lateral + sign * (i - k));
      const soil = freeSide(d, at, i === 1);
      if (!soil) continue;
      // Prefer depressions and moderate curvature without forcing a
      // canonical path. A footprint or wet bank is never a soft penalty.
      const offset = i - k - 0.65 * i;
      const score =
        from.score +
        Math.abs(soil.y - head) +
        1.2 * soil.rock +
        0.54 * soil.vegetation +
        0.035 * d.pitch * offset * offset;
      next[k] = { at, score, prior: from };
    }
    row = next;
    if (!row.length) return;
  }
  let best: Label | undefined;
  for (const candidate of row.slice(3))
    if (candidate && (!best || candidate.score < best.score)) best = candidate;
  return best;
}

/** @param d - Original measured edge and true physical grade limits.
 * @returns One finite new arm, or no licensed assignment. Existing
 * signed lanes are never redirected, even when the assignment fails.
 * The first join lies beyond the untouched transition halo; use every
 * compatible straight parent section on either permitted bank. */
export function springProposal(d: TributaryDomain): Omit<TributaryRun, "catalog"> | undefined {
  const steps = Math.max(d.reach + 3, 2 * d.reach, Math.ceil(d.rise / (d.pitch * d.slope)) + 1);
  if (steps > d.bound - 1) return;
  const { port: p } = d,
    cross = p.out[0] === 0 ? 0 : 1;
  let winner: Label | undefined;
  for (let depth = 8; depth + 4 <= d.bound; depth++) {
    d.work.spend(3);
    const [lo, hi] = frontierLane(p, depth, d.plan.seed);
    if (lo !== hi) continue;
    const rel = (lo - p.at[cross]) * (p.out[1] - p.out[0]);
    const origin = d.point(depth, rel);
    if (![-1, 0, 1].every((i) => d.read(d.point(depth + i, rel))?.port === p.id)) continue;
    for (const side of [-1, 1]) {
      if (d.grant.bank !== "either" && side !== (d.grant.bank === "right" ? 1 : -1)) continue;
      const candidate = path(d, origin, side, steps);
      if (candidate && (!winner || candidate.score < winner.score)) winner = candidate;
    }
  }
  if (!winner) return;
  const cells: Cell[] = [];
  for (let p: Label | undefined = winner; p; p = p.prior) cells.push(p.at);
  return { port: p.id, cells: cells.reverse() };
}
