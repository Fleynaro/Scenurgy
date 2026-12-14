import { Facets } from "../../../shared/facets";
import type { Paint, StationPart } from "./materials";
import type { DeathStarParameters } from "./parameters";

/** A drawing in station radii shared by the sphere, trench, exposed decks and dish. */
export class StationMesh extends Facets<DeathStarParameters, Paint> {
  /** @param part - Surface owner. @param params - Fixed station controls.
   * @param level - Demand LOD.
   */
  public constructor(part: StationPart, params: DeathStarParameters, level: number) {
    super(part, params, level, params.diameter / 2);
  }
}
