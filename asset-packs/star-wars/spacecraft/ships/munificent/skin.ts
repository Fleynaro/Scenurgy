import { Plating } from "../cruiser/mesh";
import type { Paint as Stock } from "../../shared/paint";
import type { Part } from "./materials";
import type { MunificentParameters } from "./parameters";

// Every component samples an addressed site instead of advancing shared RNG
// state. Adding a rib to a wing must never change a lamp on the opposite side.
export { sample } from "../../shared/paint";

/** Glass is the unpowered lens. Mint is the cool band around the forward
 * observation deck, kept separate from the warm windows along the spine. */
export type Paint = Stock | "glass" | "mint";

/** A part-local, two-pass writer. The common plating transform handles the
 * port reflection and applies the inverse transverse scale to the normals.
 * Folding finishes here makes both passes agree on exact buffer capacities.
 */
export class Skin extends Plating<MunificentParameters, Paint, Part> {
  /** @param paint - Full-resolution semantic finish.
   * @returns Batch identity at the requested level. Neither the sealed recipe
   * nor the set of addressable parts changes when the camera moves.
   */
  protected override finish(paint: Paint): Paint {
    return finishFor(paint, this.level);
  }

  // The common Facets writer counts spans by finish and owner. A later
  // visit to the same bay extends its reserved interval even after another
  // owner has drawn. This preserves exact picking with one range per slot
  // and avoids a separate allocation for every trim strip or visor pane.
  /** @param owner - Stable component path from the prepared hierarchy. All
   * following surfaces, including faces of shared primitives, inherit it.
   */
  public pick(owner: string): void {
    // An empty path returns to the assembly. This also keeps both passes
    // consistent with the writer's initial and post-count reset state.
    this.owner = owner || this.part;
  }

  /** @param suffix - Name below this job's root, e.g. the badge on a mirrored leaf.
   * @returns Stable path without needing to expose the writer's internal mirror.
   */
  public child(suffix: string): string {
    return this.part + "." + suffix;
  }
}

/**
 * @param paint - Local role on the high-detail drawing.
 * @param level - Zero for inspection, one for formation and two for distance.
 * @returns The batch finish. Preparation also calls this function when listing
 * legal slots so reduced levels cannot acquire an unregistered material.
 */
export function finishFor(paint: Paint, level: number): Paint {
  // Keep the white emblem distinct even when similar paint tones merge.
  // At a distance its negative space and the gold wing line identify the ship.
  if (level === 0) return paint;
  if (paint === "pale" || paint === "dusk") return "shell";
  if (paint === "faded") return "stripe";
  if (paint === "slate") return "steel";
  if (paint === "trench") return "carbon";
  if (paint === "signal") return "window";
  if (level === 2) {
    // The nozzle liner falls below a pixel before the luminous centre does.
    if (paint === "ion") return "core";
    if (paint === "ash") return "shell";
  }
  return paint;
}
