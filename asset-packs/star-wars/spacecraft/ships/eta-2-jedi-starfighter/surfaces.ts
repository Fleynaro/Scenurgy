import type { Vec3 } from "@scenurgy/contracts";
import { PanelWriter } from "../../shared/panel-writer";
export {
  across,
  add,
  cross,
  front,
  mid,
  mul,
  radians,
  sub,
  tau,
  up,
} from "../../shared/panel-writer";
import type { Finish, Role } from "./identity";
import type { Eta2Controls } from "./parameters";

export type Detail = 0 | 1 | 2;
/** A physical occurrence and its delayed fabrication. The fact that the canopy
 * is raised belongs to the recipe, not the current camera or render level. */
export interface Piece {
  /** Persistent local owner. */ readonly name: string;
  /** Semantic class, independent of which paint the director selects. */ readonly role: Role;
  /** Parent reference; the lower cockpit is the sole root. */ readonly parent: string | undefined;
  /** Unscaled drawing origin, in common assembly coordinates. */ readonly centre: Vec3;
  /** Facets groups by paint but preserves an independent range per piece. */ readonly coat: Finish;
  /** Last represented level. Logical identity survives when the draw drops out. */ readonly through: Detail;
  /** Construction does not allocate a single vertex. */ readonly draw: (s: Metal) => void;
}
export type Put = (
  name: string,
  role: Role,
  parent: string | undefined,
  centre: Vec3,
  coat: Finish,
  draw: Piece["draw"],
  through?: Detail,
) => void;
/** Common fabrication vocabulary. All curved parts are sampled at the requested
 * detail level, never obtained by constructing the dense representation first. */
export class Metal extends PanelWriter<Eta2Controls, Finish> {
  protected coat: Finish = "body";
  /** @param part - Current occurrence. One draw can contain hundreds of labelled components. */
  emit(part: Piece) {
    if (this.level > part.through) return;
    this.owner = part.name;
    this.coat = part.coat;
    part.draw(this);
  }
}
/** @param p - Assignment. @param lod - Exact requested level only. @param pieces - The shared construction drawing.
 * @param signal - Optional worker cancellation fence. @returns Right-sized transferable buffers by finish. */
export function fabricate(
  p: Eta2Controls,
  lod: number,
  pieces: readonly Piece[],
  signal?: AbortSignal,
) {
  return new Metal("capsule", p, lod, p.length / 5.47).build((s) => {
    for (const part of pieces) {
      signal?.throwIfAborted();
      s.emit(part);
    }
  });
}
