import type { Vec3 } from "@scenurgy/contracts";
import { PanelWriter } from "./panel-writer";
export { across, add, cross, front, mid, mul, radians, sub, tau, up } from "./panel-writer";
export type Detail = 0 | 1 | 2;
/** A physical occurrence and its delayed fabrication. The fact that the canopy
 * is raised belongs to the recipe, not the current camera or render level. */
export interface Piece<P, Role extends string, Finish extends string> {
  /** Persistent local owner. */ readonly name: string;
  /** Semantic class, independent of which paint the director selects. */ readonly role: Role;
  /** Parent reference; absent only for the sole root. */ readonly parent: string | undefined;
  /** Unscaled drawing origin, in common assembly coordinates. */ readonly centre: Vec3;
  /** Facets groups by paint but preserves an independent range per piece. */ readonly coat: Finish;
  /** Last represented level. Logical identity survives when the draw drops out. */ readonly through: Detail;
  /** Construction does not allocate a single vertex. */ readonly draw: (
    s: Metal<P, Finish>,
  ) => void;
}
export type Put<P, Role extends string, Finish extends string> = (
  name: string,
  role: Role,
  parent: string | undefined,
  centre: Vec3,
  coat: Finish,
  draw: Piece<P, Role, Finish>["draw"],
  through?: Detail,
) => void;
/** Common fabrication vocabulary. All curved parts are sampled at the requested
 * detail level, never obtained by constructing the dense representation first. */
export class Metal<P, Finish extends string> extends PanelWriter<P, Finish> {
  protected coat!: Finish;
  /** @param part - Current occurrence. One draw can contain hundreds of labelled components. */
  emit(part: Piece<P, string, Finish>) {
    if (this.level > part.through) return;
    this.owner = part.name;
    this.coat = part.coat;
    part.draw(this);
  }
}
