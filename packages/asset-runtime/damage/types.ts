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
  /** A local presentation bound refused an otherwise physical edit. */
  readonly reason?: "rigid" | "saturated" | "restricted";
}

/** The optional in-frame observer sees a prepared, unpublished revision.
 * Its short witness rays never alter the model or issue a game event. */
export interface FractureCandidate {
  readonly radius: number;
  readonly removed: number;
  pick(origin: Vec3, direction: Vec3, maxDistance?: number): FractureHit | undefined;
}

/** Opt-in local presentation guard; without it the original assembly
 * separation and ordinary Atlas/Models behavior is unchanged. */
export interface FracturePolicy {
  /** No authored whole group or newly disconnected surviving geometry may leave. */
  readonly retainAssembly?: true;
  /** Prove the first native cut contact without carving or publishing. */
  readonly contactOnly?: true;
  /** Refuse an otherwise prepared revision before stock, pages or palette are changed. */
  readonly admit?: (candidate: FractureCandidate) => boolean;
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
  /** @param hit - Current model-local native pick.
   * @param intensity - Abstract visual depth [0,1].
   * @param radiusScale - Relative drawing footprint, not gameplay strength.
   * @param policy - Optional pre-publication geometry admission and retention.
   * @returns Published draw delta, or an empty physical refusal. */
  impact(hit: FractureHit, intensity: number, radiusScale?: number, policy?: FracturePolicy): FractureDelta;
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
