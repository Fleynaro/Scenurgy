import type { VectorMap } from "../contracts";
import { Landscape, LandSurface } from "./fields";

export { surfaceMeshes } from "./surface";

/** @returns One job's functional terrain/water sampler, including its
 * bounded feature halo. It is not durable state or a renderer object. */
export function surfaceFor(map: VectorMap): LandSurface {
  return new LandSurface(new Landscape(map));
}
