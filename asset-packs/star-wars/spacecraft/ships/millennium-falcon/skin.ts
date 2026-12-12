import { Plating } from "../cruiser/mesh";
import type { Paint as Stock } from "../../shared/paint";
import type { Part } from "./materials";
import type { FalconParameters } from "./parameters";
export { sample } from "../../shared/paint";
export type Paint = Stock | "glass";

/** Batch compatible paint roles per owner. Deep wells, illuminated cells,
 * blue canopy panes and the primary markings survive all reductions.
 */
export class Skin extends Plating<FalconParameters, Paint, Part> {
  /** @param paint - Full finish. @returns The draw identity at this detail level. */
  protected override finish(paint: Paint): Paint {
    if (!this.level) return paint;
    if (paint === "dusk" || paint === "pale" || paint === "ceramic") return "shell";
    if (paint === "faded") return "stripe";
    if (paint === "slate") return "steel";
    if (paint === "trench") return "carbon";
    if (paint === "signal") return "window";
    if (this.level === 2) {
      if (paint === "ash") return "shell";
      if (paint === "ion") return "core";
      if (paint === "gold") return "stripe";
    }
    return paint;
  }
}
