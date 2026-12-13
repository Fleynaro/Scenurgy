import { Metal } from "../../shared/sheet-metal";
import type { Piece } from "./frame";
import type { Arc170Controls } from "./parameters";
import type { Finish } from "./identity";

/** @param p - Complete artwork. @param lod - One represented level.
 * @param pieces - Delayed cuts from the construction. @param signal - Worker fence.
 * @returns A single fresh, indexed stream per finish, preserving every semantic range. */
export function fabricate(
  p: Arc170Controls,
  lod: number,
  pieces: readonly Piece[],
  signal?: AbortSignal,
) {
  return new Metal<Arc170Controls, Finish>("keel", p, lod, p.length / 14.5).build((m) => {
    for (const piece of pieces) {
      signal?.throwIfAborted();
      m.emit(piece);
    }
  });
}
