import type { GalleryMesh } from "@scenurgy/asset-sdk";
import type { Vec3 } from "@scenurgy/contracts";

/** Query result in local coordinates. Use it before applying any other edit. */
export interface FractureHit {
  readonly revision?: number;
  readonly point: Vec3;
  readonly normal: Vec3;
  readonly distance: number;
  readonly part: string;
  readonly mesh: number;
}

/** Local geometry around its centre. Viewer owns gravity and integration. */
export interface FractureShard {
  readonly mesh: GalleryMesh;
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly spin: Vec3;
  readonly lifetime: number;
}

/** Empty indices retire a draw. One new torn-edge draw can be appended. */
export interface FractureDelta {
  readonly changed: readonly { readonly index: number; readonly mesh: GalleryMesh }[];
  readonly debris: readonly FractureShard[];
  readonly radius: number;
  readonly removed: number;
  /** Separately moving stock, excluded from future local picks. */
  readonly detached?: readonly DetachedSection[];
  /** Non-throwing refusal if a contacted part cannot bend any further. */
  readonly reason?: "rigid" | "saturated";
}

/** No change to provider buffers or durable World state. */
export interface GalleryDamageSession {
  readonly scale: number;
  readonly meshes: readonly GalleryMesh[];
  pick(origin: Vec3, direction: Vec3, maxDistance?: number): FractureHit | undefined;
  /** @param hit - Current pick. @param intensity - Relative depth [0,1].
   * @param areaScale - Relative area [0.25,4], default 1. @returns Local
   * material-preserving edit with no debris and no deleted faces. */
  deform(hit: FractureHit, intensity: number, areaScale?: number): FractureDelta;
  impact(hit: FractureHit, intensity: number, radiusScale?: number): FractureDelta;
}

/** One rigid presentation group with real material draws around a shared
 * centre. Mesh i is a subset of session draw sources[i]. Hold atlas data
 * by reference; do not transfer a pixel buffer owned by another draw. */
export interface DetachedSection {
  /** Value witnessed at the supplying fixture's real horizontal contact.
   * Missing in free space. Only valid in the fixed assembly frame. */
  readonly supportY?: number;
  readonly meshes: readonly GalleryMesh[];
  readonly sources: readonly number[];
  readonly position: Vec3;
  readonly velocity: Vec3;
  readonly spin: Vec3;
}
