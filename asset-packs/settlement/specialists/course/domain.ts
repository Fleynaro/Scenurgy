import type { GenerationIR } from "@scenurgy/contracts";
import type { SiteRequest } from "../../site/model";
import { ensure } from "../site/survey";
import { requestedPassage } from "./demand";
import { directedSlice, type CoursePassage } from "./source";

/** The station sequence is not grant material. Reuse the exact bounded
 * projection during proposal search only, never during physical readback. */
export interface CourseDomain {
  readonly search: SiteRequest;
  readonly slice: readonly number[];
  readonly goal: CoursePassage;
}

/** @param ir - Admitted, ordered course; never reconstruct this from paint.
 * @param request - Original role assignment with its complete territory masks.
 * @returns A necessary-condition search domain only. The source, persisted
 * survey and independent post-solve checks must still use the original request.
 *
 * Two admissible decks may have exactly the same territory. If a particular
 * crossing is required on an authored course, choosing the cheapest deck first
 * and checking the course only afterwards can lose a feasible permutation. */
export function courseDomain(ir: GenerationIR, request: SiteRequest): CourseDomain | undefined {
  const goal = requestedPassage(ir);
  if (!goal?.crossing) return;
  const { crossings, size } = request;
  const target = crossings?.find((c) => c.id === goal.crossing);
  ensure(crossings && target, "RejectedAssignment");
  const slice = directedSlice(goal, ir, request);
  const possible = new Uint8Array(size * size);
  for (const i of target.allowedCells) possible[i] = 1;

  // The actual bridge walk is contiguous in either direction on this slice:
  // a dry landing, one or more wet stations and another dry landing. Every
  // station of any such straight span belongs to a collinear triple within
  // the same mask. Mark their union, not just the first plausible run. A
  // shared corner may be the dry endpoint of either run. This is linear in
  // the projected slice plus the original mask, irrespective of wet length.
  for (let k = 1; k + 1 < slice.length; k++) {
    const a = slice[k - 1],
      b = slice[k],
      c = slice[k + 1];
    ensure(a !== undefined && b !== undefined && c !== undefined);
    if (!possible[a] || !possible[b] || !possible[c]) continue;
    const stride = b - a;
    if (
      c - b !== stride ||
      !(
        Math.abs(stride) === size ||
        (Math.abs(stride) === 1 && Math.floor(a / size) === Math.floor(c / size))
      )
    )
      continue;
    possible[a] = possible[b] = possible[c] = 2;
  }
  // Preserve canonical survey order, not the potentially reversed trip order.
  // These stations alone don't prove a span: unrelated runs can be adjacent
  // in world space. Final itinerary, owner, geometry and native proofs remain.
  const allowedCells = target.allowedCells.filter((i) => possible[i] === 2);
  ensure(allowedCells.length >= 3, "RejectedAssignment");
  const search =
    allowedCells.length === target.allowedCells.length
      ? request
      : {
          ...request,
          crossings: crossings.map((c) => (c === target ? { ...c, allowedCells } : c)),
        };
  return { search, slice, goal };
}
