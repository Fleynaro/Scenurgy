import { PaintedHull } from "../paint";
import type { Paint } from "../paint";
import type { HandParameters } from "./parameters";
export { sample } from "../paint";
export type { Paint } from "../paint";

/** Keep the through-deck and recessed belt distinct from the drives at fleet scale. */
export class Skin extends PaintedHull<HandParameters> {
  /** @param paint - Local alloy or lens. @returns Role batched for the requested detail. */
  protected override finish(paint: Paint): Paint {
    if (paint === "ceramic") return paint; // Preserve the white centre of the bow marking.
    if (this.level && (paint === "carbon" || paint === "trench")) return "carbon";
    return super.finish(paint);
  }
}
