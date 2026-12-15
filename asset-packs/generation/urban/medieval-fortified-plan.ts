import { fortificationStock } from "@scenurgy/buildings-pack/fortification";
import { touches } from "../core/spatial";
import { fitBelt, overlaps } from "./fortified/fit";
import { gateStation, passage, stations } from "./fortified/road";
import { corridors, FortifiedRefusal, refuse, regionExclusion } from "./fortified/survey";
import type {
  FortifiedInput,
  FortifiedIssue,
  FortifiedPiece,
  FortifiedResult,
} from "./fortified/types";
export type {
  FortifiedInput,
  FortifiedIssue,
  FortifiedPiece,
  FortifiedResult,
} from "./fortified/types";

/** @param input - Whole immutable town survey and one real public approach.
 * @returns A complete two-belt kit or an explicit refusal, never a loose
 * segment from a partially fitted enclosure. No World, editor or paging. */
export function planFortified(input: FortifiedInput): FortifiedResult {
  const diagnostics: FortifiedIssue[] = [];
  try {
    const surveyed = stations(input);
    for (const { outer, inner } of corridors(input)) {
      try {
        const o = gateStation(input, "outer", outer, surveyed),
          i = gateStation(input, "inner", inner, surveyed);
        const a = fitBelt(input, "outer", outer, o, surveyed),
          b = fitBelt(input, "inner", inner, i, surveyed);
        if (a.pieces.some((old) => b.pieces.some((next) => overlaps(old, next))))
          refuse(
            input,
            "setback",
            "The two installed belts do not leave a separate courtyard and approach",
          );
        const road = passage(input, surveyed, [a.crossing, b.crossing], outer, inner);
        const blocked = input.obstacles?.find((held) =>
          road.protectedAccess.some((box) => touches(held.bounds, box)),
        );
        if (blocked)
          refuse(
            input,
            "collision",
            "The public approach is blocked by an occupied reserve: " + blocked.id,
          );
        const pieces = [...a.pieces, ...b.pieces];
        const reservations = [
          ...pieces.map((p) => ({ id: p.id, bounds: p.claim })),
          ...road.protectedAccess.map((bounds, j) => ({
            id: JSON.stringify([input.id, "enclosure", "road", j]),
            bounds,
          })),
        ];
        return {
          ok: true,
          pieces,
          road,
          reservations,
          court: {
            outer,
            inner,
            excludesLot: regionExclusion(
              outer,
              inner,
              reservations.map((r) => r.bounds),
            ),
          },
        };
      } catch (error) {
        if (!(error instanceof FortifiedRefusal)) throw error;
        if (input.belts) throw error;
        diagnostics.push(error.issue);
      }
    }
  } catch (error) {
    if (!(error instanceof FortifiedRefusal)) throw error;
    diagnostics.push(error.issue);
  }
  return { ok: false, issues: diagnostics };
}

/** Instantiate exact native colliders for an audited piece only. Placement
 * must never feed its conservative AABB into the player contact service. */
export function fortifiedContact(piece: FortifiedPiece) {
  const { contact, collision } = fortificationStock(piece.params, 2);
  return { contact, collision, at: piece.at, yaw: piece.yaw };
}
