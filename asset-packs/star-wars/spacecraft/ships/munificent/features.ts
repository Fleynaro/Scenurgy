import type { Vec3 } from "@scenurgy/contracts";
import type { Paint } from "./skin";

/**
 * A component declaration is cheap enough to collect during preparation.
 * No near-detail geometry is constructed to discover far-detail identities.
 *
 * @param id - Stable path such as engines.upper.nozzle, with the parent before the last dot.
 * @param type - Existing or newly registered pack-local semantic type.
 * @param centre - Absolute drawing datum, converted to parent space once in construction.
 * @param paints - Only the finishes the feature can use before LOD consolidation.
 * @param lastLOD - Last representation with a guaranteed physical surface. Use
 * negative one for a group whose children own all of its visible geometry.
 */
export type AddPart = (
  id: string,
  type: string,
  centre: Vec3,
  paints: readonly Paint[],
  lastLOD?: number,
) => void;

/** One named component, independent of buffer order, draw count and renderer. */
export interface Feature {
  /** Fully qualified local name including the assembly. */ readonly id: string;
  /** Pack-local semantic vocabulary entry. */ readonly type: string;
  /** Drawing position in unscaled, absolute XYZ coordinates. */ readonly centre: Vec3;
  /** Roles before merging the less visible tones at distance. */ readonly paints: readonly Paint[];
  /** Last level with guaranteed hit geometry on this component. */ readonly lastLOD: number;
}
