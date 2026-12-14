import type { Paint as CommonPaint } from "../cruiser/materials";
import type { Vec3 } from "@scenurgy/contracts";
import { Plating } from "../cruiser/mesh";
import type { Paint, Part } from "./materials";
import type { drawing } from "./refit";
import type { ImperialParameters } from "./parameters";

/** One shared reference drawing, in metres. Only the final buffer writer
 * scales it, so asymmetric cuts and circular bells scale together.
 */
export class ImperialMesh extends Plating<ImperialParameters & { beam: number }, Paint, Part> {
  /** Present only in the refitted Models edition. A type-only link keeps
   * new drafting code out of the retained worker's module graph. */
  public readonly refit?: typeof drawing;
  /** @param part - Assembly whose name also scopes its batches.
   * @param p - Complete ship assignments. @param level - Requested detail.
   * The neutral 100 percent beam keeps cross sections circular.
   */
  public constructor(part: Part, p: ImperialParameters, level: number) {
    super(part, { ...p, beam: 100 }, level, 1, 1600);
  }
  /** @param part - Construction key for all subsequent triangles until the next switch.
   * Repeated visits to a key share its slot, even across disjoint plating passes.
   */
  public use(part: Part) {
    this.owner = part;
  }
  /** @param paint - Base coating. @param center - Midpoint in ship coordinates.
   * @param size - Full X, Y and Z extents in reference metres.
   * Symmetric half offsets keep the centre fixed when a fitting changes size.
   */
  public block(paint: Paint, center: Vec3, size: Vec3) {
    const [x, y, z] = center,
      [a, b, c] = size;
    super.box(paint, [x - a / 2, y - b / 2, z - c / 2], [x + a / 2, y + b / 2, z + c / 2]);
  }
  /** @param paint - Drawing pigment. @returns Coarser shared paint on distant plates.
   * Never coalesce powered and unpowered materials or change optical response.
   */
  protected override finish(paint: Paint | CommonPaint): Paint | CommonPaint {
    if (this.level > 0 && paint === "pearl") return "plate";
    if (this.level === 2) {
      if (paint === "chalk" || paint === "ash") return "plate";
      if (paint === "slate") return "steel";
    }
    return paint;
  }
}
