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
}

/** No change to provider buffers or durable World state. */
export interface GalleryDamageSession {
  readonly scale: number;
  readonly meshes: readonly GalleryMesh[];
  pick(origin: Vec3, direction: Vec3, maxDistance?: number): FractureHit | undefined;
  impact(hit: FractureHit, intensity: number, radiusScale?: number): FractureDelta;
}
