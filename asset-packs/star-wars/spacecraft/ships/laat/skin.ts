import { Plating } from "../cruiser/mesh";
import type { Paint as CommonPaint } from "../cruiser/materials";
import type { LaatParameters } from "./parameters";
import type { Paint, Part } from "./materials";
export type { Paint } from "./materials";
export { sample } from "../../shared/paint";
/** The span adjustment is local to the lifting surfaces. The fuselage and circular
 * glazing scale uniformly, so the same section drawing serves every hull length.
 */
export class Skin extends Plating<LaatParameters & { beam: number }, Paint, Part> {
  /** @param part - Physical owner. @param p - Full pin. @param level - Detail.
   * @param sign - Reflect local X for the opposite wing.
   */
  public constructor(part: Part, p: LaatParameters, level: number, sign = 1) {
    super(part, { ...p, beam: 100 }, level, sign, 17.69);
  }
  /** Only the independently pinned Models writer opens the cockpit tub.
   * Historical Worlds continue to draw the uninterrupted dorsal shell. */
  public get furnished(): boolean {
    return false;
  }
  /** @param name - Stable surface owner inside the current material batch.
   * Omit the owner to return to the physical assembly. */
  public select(name?: string): void {
    this.owner = name ?? this.part;
  }
  /** @param coat - Authored role. @returns Shared swatch at this LOD, preserving glass transmission. */
  protected override finish(coat: Paint | CommonPaint) {
    if (this.level === 0) return coat;
    if (coat === "pale" || coat === "ceramic" || (this.level === 2 && coat === "ash"))
      return "shell";
    if (coat === "faded") return "stripe";
    if (coat === "seam") return "steel";
    if (coat === "carbon") return "trench";
    if (this.level === 2 && coat === "signal") return "window";
    return coat;
  }
}
