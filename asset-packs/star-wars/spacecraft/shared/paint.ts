import type { Paint as Stock } from "../ships/cruiser/materials";
import { Plating } from "../ships/cruiser/mesh";
/** Additional finishes for the worn hull paint and inset trim. */
type Tint = "gold" | "pale" | "dusk" | "faded" | "slate";
export type Paint = Stock | Tint;
/** Merge similar swatches before counting and allocating buffers. Keep the
 * original seven owners so a coarse inspection can still isolate each part.
 */
export class PaintedHull<P extends { length: number; beam: number }> extends Plating<P, Tint> {
  /** @param paint - Authored finish. @returns Detail-dependent draw identity. */
  protected override finish(paint: Paint): Paint {
    if (this.level === 0) return paint;
    if (paint === "pale" || paint === "dusk" || paint === "ceramic") return "shell";
    if (paint === "faded") return "stripe";
    if (paint === "slate" || paint === "trench") return "steel";
    if (paint === "signal") return "window";
    if (paint === "carbon" && this.level === 1) return "trench";
    return super.finish(paint);
  }
}

/** @param seed - Prepared variation. @param address - Independent panel site.
 * @returns Normalized hash stable under omissions and changes to assembly order.
 */
export function sample(seed: number, address: number): number {
  let v = Math.imul(seed ^ address, 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
