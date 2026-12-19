import type { Pane } from "@scenurgy/asset-runtime";

/** Contact in absolute metres. The unit normal belongs to the actual
 * triangle under the tyre, not a smoothed shading normal. */
export interface GroundPoint {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly nx: number;
  readonly ny: number;
  readonly nz: number;
  readonly kind: "terrain" | "road" | "walk";
  /** Optional authored scalar; absent means the vehicle's normal stock response. */
  readonly grip?: number;
  /** A surveyed deck can disappear while the pedestrian stands still. */
  readonly structural?: true;
}

/** Source-aligned static proxy; yaw rotates +Z towards +X. The horizontal
 * centre is not necessarily the asset's origin (a pivot can lie outside). */
export interface GroundBlock {
  readonly id: string;
  readonly x: number;
  readonly z: number;
  readonly yMin: number;
  readonly yMax: number;
  /** Half the span on local X. */
  readonly halfWidth: number;
  /** Half the span on local Z. */
  readonly halfLength: number;
  readonly yaw: number;
  /** Native closed stair solid. It remains a normal blocker for cars and
   * cameras; only grounded City locomotion can step to its real top. */
  readonly walkTread?: true;
  /** Projectile-only curtain. The enclosing grid box is never a solid. */
  readonly pane?: Pane;
  /** Game-only opt-in on an individual installed occurrence, in m/s. */
  readonly breakSpeed?: number;
}

/** No dependency on Babylon, active camera, chunk-relative floats or DOM. */
export interface DriveGround {
  /** @param x - Global centre X. @param z - Global centre Z.
   * @param radius - Swept hull and next-step margin, metres.
   * @returns Whether this query stays inside the committed frame.
   * Unbounded procedural test fixtures may omit this check. */
  covers?(x: number, z: number, radius: number): boolean;
  /** @param x - Signed global X. @param z - Signed global Z.
   * @param referenceY - Previous support height, to distinguish bridge decks.
   * @returns Highest reachable dry surface, or undefined outside safe data. */
  sample(x: number, z: number, referenceY?: number): GroundPoint | undefined;
  /** @param x - Global X. @param z - Global Z. @param radius - Search radius in metres.
   * @param visit - Receives each overlapping horizontal proxy at most once.
   * The caller filters by height and resolves exact contact.
   * @param includeSheets - Also report thin pane candidates to exact segment queries. */
  nearby(
    x: number,
    z: number,
    radius: number,
    visit: (body: GroundBlock) => void,
    includeSheets?: boolean,
  ): void;
}
