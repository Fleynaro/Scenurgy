import type { QualifiedSymbol, Vec3 } from "@scenurgy/contracts";
import type { GalleryEmissionControl, GalleryMotionParent } from "./gallery-overlays";
import type { GalleryWater } from "./gallery-water";
import type { GalleryLightControl } from "./gallery-light-controls";
import type { FractureRecipe } from "./gallery-fracture";
import type { EquipmentBody } from "./equipment/contract";
import type { AssetRig, AssetSkin } from "./rig";
import type { SurfaceRange } from "./geometry";
import type { GallerySurfaceMap } from "./gallery-surface-map";
import type { MechanismManifest } from "./mechanisms";
import type { GeometryQuality } from "./provider";
import type { GalleryCameraLocation } from "./gallery-camera";
import type { GalleryContactResponse } from "./gallery-contact";

/** Plain editor inputs. Strings are option IDs. Seeds are bounded integers. */
export type GalleryValues = Readonly<Record<string, string | number | boolean>>;
interface Field {
  /** Optional data-only visibility clauses. Any clause may match. Every key
   * within that clause must match one of its allowed values. Hidden fields
   * still participate in admission, history, preset equality and serialization. */
  readonly visibleWhen?: readonly Readonly<
    Record<string, readonly (string | number | boolean)[]>
  >[];
  readonly key: string;
  /** Marks a provider's real geometry representation when its serialized
   * key is not the standard "lod". Not material quality or an art parameter. */
  readonly geometryLod?: true;
  readonly label: string;
  readonly help?: string;
  readonly group?: string;
}
export type GalleryField = Field &
  (
    | {
        readonly kind: "range";
        readonly min: number;
        readonly max: number;
        readonly step: number;
        readonly unit?: string;
        /** Optional editor for packed sRGB8. The range must be 0 through
         * 0xffffff in unit steps. Presets and saved values remain numbers. */
        readonly display?: "color";
      }
    | {
        readonly kind: "select";
        readonly options: readonly {
          readonly value: string;
          readonly label: string;
        }[];
      }
    | { readonly kind: "toggle" }
    | { readonly kind: "json"; readonly maxBytes: number }
  );
export interface GalleryPreset {
  /** Former builder ID of this exact name within this pack. Only a bookmark
   * hint after a split: never an alias for settings, favorites or builds. */
  readonly previousModelId?: string;
  readonly name: string;
  readonly description: string;
  /** Every example is a complete reproducible set of controls. First is card default. */
  readonly values: GalleryValues;
}
/** A local inspection request, independent of authored controls and mesh LOD. */
export type GalleryTextureQuality = "eco" | "standard" | "hd" | "ultra";

/** Presentation geometry budget; independent of the builder's distance LOD and material tier. */
export type GalleryGeometryQuality = GeometryQuality;
export interface GalleryBuildContext {
  readonly geometryQuality: GalleryGeometryQuality;
}

export interface GalleryBuilder {
  /** Opt-in independent contact response for sandbox sessions, not a signed World binding. */
  readonly contact?: GalleryContactResponse;
  /** Opt in only when the builder realizes more than one useful geometry budget. */
  readonly geometryQuality?: true;
  buildGeometry?(
    values: GalleryValues,
    context: GalleryBuildContext,
  ): GalleryModel | Promise<GalleryModel>;
  /** An optional inspection projection may resample material maps; otherwise
   * the geometry, parts, UVs, interactions and authored appearance are invariant. */
  readonly inspectionMapsLod?: "near";
  buildInspection?(
    values: GalleryValues,
    quality: GalleryTextureQuality,
    context?: GalleryBuildContext,
  ): GalleryModel | Promise<GalleryModel>;
  /** Optional worker-local body adapter. Only advertise support in serialized metadata. */
  readonly equipmentBody?: (values: GalleryValues) => EquipmentBody | Promise<EquipmentBody>;
  /** Opt in only for an immutable, deterministic body depending exclusively
   * on the checked values, including LOD. No implicit clock or shared state. */
  readonly retainEquipmentBody?: true;
  /** Legacy appearance controls left dormant while composing external layers. */
  readonly equipmentOmitFields?: readonly string[];
  /** Optional installed selections offered by this body when entering the outfit editor. */
  readonly equipmentDefaults?: readonly string[];
  /** Wearable gallery tag required by this body, including imported and previewed outfits. */
  readonly equipmentWearableTag?: string;
  /** Initial views show the installed starter outfit as editable pieces instead of embedded clothing. */
  readonly equipDefaultsOnOpen?: true;
  /** Unique within a pack. Use lowercase letters, digits and hyphens. */
  readonly id: string;
  /** Former full pack/builder keys for reading bookmarks, favorites and settings.
   * These never register callable providers or create additional cards. */
  readonly previousKeys?: readonly string[];
  /** Optional complete earlier schemas for importing settings files only.
   * Each additive revision must supply defaults for exactly the controls
   * introduced since that schema. Existing values must pass both domains. */
  readonly previousSettings?: readonly {
    readonly fields: readonly GalleryField[];
    readonly additions: GalleryValues;
    /** This exact revision was also published with the optional damage
     * toggle. The fracture decorator expands both schemas during discovery;
     * it never infers arbitrary historical combinations from field counts. */
    readonly alsoDestructible?: true;
    /** Explicit keys validated in the old file but discarded on import. */
    readonly retired?: readonly string[];
  }[];
  readonly name: string;
  readonly description: string;
  readonly category: string;
  readonly tags: readonly string[];
  /** Advertise a rig in the catalog before geometry loads. Playback still checks the built rig. */
  readonly rigged?: boolean;
  /** Expensive cards require an explicit request to build a still and do not offer a turntable. */
  readonly heavy?: boolean;
  /** Highlight a representative object on a pack's first row. Does not override heavy loading. */
  readonly featured?: boolean;
  /** Superseded but still usable. Presentation only: not a disable switch or a change to saved data. */
  readonly deprecated?: boolean;
  readonly fields: readonly GalleryField[];
  readonly presets: readonly GalleryPreset[];
  /** Optional packaged render for the card, from this builder (never a reference photograph).
   * Use a bundler-resolved local asset URL. It does not enable a preview job. */
  readonly previewImage?:
    | string
    | {
        readonly url: string;
        /** Optional exact tile in a packaged atlas of related renders, not a generated preview. */
        readonly tile: {
          readonly columns: number;
          readonly rows: number;
          readonly index: number;
          readonly aspect: number;
        };
      };
  /** Optional same-size thumbnails in preset order, left-to-right, top-to-bottom.
   * Trusted module asset URLs are presentation metadata only. The final row
   * can be padded. The inspector never takes URLs from saved values or prompts. */
  readonly presetSheet?: {
    /** Bundler-resolved URL to a single local sheet. */ readonly url: string;
    /** Positive number of tiles across the image. */ readonly columns: number;
    /** Width divided by height for each individual tile. */ readonly aspect: number;
  };
  /** @param values - Complete validated controls. @returns Local geometry, never a World write. */
  build(values: GalleryValues): GalleryModel | Promise<GalleryModel>;
}
/** Opt-in close inspection detail. Scalar strength is linear in [0,1]. */
export interface GalleryDetail {
  /** Grain and weave use asset metres. Fibres follow a supplied growth chart. */
  readonly kind: "grain" | "fibres" | "weave" | "laminate" | "section";
  /** Opt a fibre chart in metres into dense surface pile. From 0 (close cropped)
   * to 1 (long and wispy). Absence keeps discrete combed locks/barbs. */
  readonly nap?: number;
  /** Zero omits relief and pigment variation. */
  readonly strength: number;
}
/** @param detail - Active sampler. @returns Width of a supplied flow stream.
 * Fibres follow a 2D growth chart. A cut reveals a point in the volume
 * of the original stock, including after a fragment moves or gets recut. */
export function galleryFlowStride(detail?: GalleryDetail): 2 | 3 | 4 {
  return detail?.kind === "section" ? 4 : detail?.kind === "laminate" ? 3 : 2;
}
/** Optional physical-scale *appearance*, not a substance, style, texture URL or
 * shader supplied by a provider. Units and treatment meanings are documented
 * in the renderer README. These wire keys, not their indices, are stable. */
const galleryStocks = [
  "brick",
  "clay",
  "ashlar",
  "stone",
  "plaster",
  "cast",
  "concrete",
  "ceramic",
  "metal",
  "enamel",
  "panel",
  "timber",
  "upright",
  "glass",
  "rubber",
  "polymer",
  "foam",
  "asphalt",
  "rolled-asphalt",
  "paving",
  "gravel",
  "marking",
] as const;
export type GalleryStock = (typeof galleryStocks)[number];

/** @param input - Value received from a presentation worker.
 * @returns True only for a supported material treatment, never an inherited object key. */
export function isGalleryStock(input: unknown): input is GalleryStock {
  return typeof input === "string" && galleryStocks.some((id) => id === input);
}

/** @param mesh - Same untrusted swatch in the Gallery or a vector transport.
 * @returns A named treatment may have a bounded contrast, never an orphan scalar. */
export function validGalleryStock(mesh: Pick<GalleryMesh, "stock" | "stockStrength">): boolean {
  const { stock, stockStrength } = mesh;
  return stock === undefined
    ? stockStrength === undefined
    : isGalleryStock(stock) &&
        (stockStrength === undefined ||
          (typeof stockStrength === "number" && stockStrength >= 0 && stockStrength <= 1));
}

/** Optional construction evidence for a surface with one exact semantic owner.
 * Direct preview-only builders can omit it without inventing a type/substance. */
interface GallerySurfaceSemantics {
  readonly partType?: QualifiedSymbol;
  readonly substance?: QualifiedSymbol;
}

/** Presentation use of a virtual room behind an unmodeled facade.
 * Codes 1–11: residential, office, retail, industrial/service, hotel,
 * civic/cultural, sacred, stair landing, dining, counter service, and residential
 * with privacy coverings. Omit for an unspecified room. */
export type WindowRoom = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

/** @param value - Untrusted gallery or streamed surface metadata.
 * @returns Whether the value denotes one supported presentation use. */
export function isWindowRoom(value: unknown): value is WindowRoom {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 11;
}

/** Display-only additive filament in a rigid, convex coverage mesh.
 * Endpoints are local metres, each inside the coverage bounds with room for
 * feather. Radius describes the optical core, not the bounding primitive. */
export interface GalleryOpticalBeam {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly radius: number;
  readonly white: number;
  readonly bloom: number;
  readonly tip: "rounded" | "needle" | "flat";
}

/** @param value - Optional structured-cloned appearance metadata. */
export function validGalleryOpticalBeam(value: unknown): value is GalleryOpticalBeam {
  const point = (v: unknown): v is Vec3 =>
    Array.isArray(v) &&
    v.length === 3 &&
    v.every((x: unknown) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 16);
  const interval = (v: unknown, lo: number, hi: number) =>
    typeof v === "number" && Number.isFinite(v) && v >= lo && v <= hi;
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const x = value as Partial<GalleryOpticalBeam>;
  return (
    point(x.start) &&
    point(x.end) &&
    Math.hypot(x.end[0] - x.start[0], x.end[1] - x.start[1], x.end[2] - x.start[2]) >= 0.005 &&
    interval(x.radius, 0.001, 0.1) &&
    interval(x.white, 0, 1) &&
    interval(x.bloom, 0, 1) &&
    (x.tip === "rounded" || x.tip === "needle" || x.tip === "flat")
  );
}

/** Opt-in planar incident radiance for an upward opaque floor draw.
 * Within one projection, tagged draws must share a plane and intensity.
 * Independent of visual LOD, part/contact/placement and world materials. */
export interface GalleryPlanarReflection {
  /** Root-local horizontal elevation in metres. Only on the receiver draw. */
  readonly y: number;
  /** Relative reflected radiance in [0,1]; zero allocates nothing. */
  readonly strength: number;
}

/** @param mesh - Authored floor draw; even direct Models callers can send malformed metadata.
 * @returns The admitted plane if every indexed corner lies on it and each face is upward.
 * Restrict to a dedicated top skin. Shared wall, underside or coplanar inverted ranges
 * cannot sample a projection intended for the visible face of the deck. */
export function galleryPlanarReflection(mesh: GalleryMesh): GalleryPlanarReflection | undefined {
  const hint = mesh.planarReflection;
  if (!hint || typeof hint !== "object" || Array.isArray(hint)
    || !Number.isFinite(hint.y) || !Number.isFinite(hint.strength)
    || hint.strength < 0 || hint.strength > 1
    || mesh.background || mesh.skin || mesh.nonSolid || mesh.unlit
    || mesh.opticalBeam || mesh.scatteringShell || mesh.surfaceMap?.alpha
    || (mesh.opacity ?? 1) !== 1
    || mesh.colors?.some((v, i) => i % 4 === 3 && v < 1)
    || !mesh.indices.length || mesh.indices.length % 3
  ) return undefined;
  const p = mesh.positions;
  for (let i=0; i<mesh.indices.length; i+=3) {
    // Every indexed vertex is checked rather than raw stored bounds: a
    // properly compacted receiver may still borrow an atlas vertex stream.
    const a=mesh.indices[i]! * 3, b=mesh.indices[i+1]! * 3, c=mesh.indices[i+2]! * 3;
    if (!(Math.abs((p[a + 1] ?? Infinity) - hint.y) <= .002 &&
      Math.abs((p[b + 1] ?? Infinity) - hint.y) <= .002 &&
      Math.abs((p[c + 1] ?? Infinity) - hint.y) <= .002)) return undefined;
    const ax=(p[b] ?? Infinity)-(p[a] ?? Infinity), az=(p[b+2] ?? Infinity)-(p[a+2] ?? Infinity);
    const bx=(p[c] ?? Infinity)-(p[a] ?? Infinity), bz=(p[c+2] ?? Infinity)-(p[a+2] ?? Infinity);
    if (!(az*bx-ax*bz > 1e-10)) return undefined;
  }
  return hint;
}

/** An admitted single plane, with at most eight dedicated receiving draws. */
export interface GalleryPlanarGroup {
  readonly plane: GalleryPlanarReflection;
  readonly receivers: ReadonlySet<GalleryMesh>;
}

/** @param model - The already mounted model, in one root coordinate system.
 * @returns One shared plane, undefined for ordinary/unsupported projections,
 * or null for a malformed rigid request. No second plane or intensity is
 * silently chosen. Animated, range and SpaceSim input retain ordinary PBR:
 * their world transform can change independently of the declared plane. */
export function galleryPlanarGroup(model: GalleryModel): GalleryPlanarGroup | null | undefined {
  if (
    model.presentation ||
    model.rig ||
    model.fracture ||
    model.mechanisms?.controls.length ||
    model.motionParents?.length
  )
    return undefined;
  let plane: GalleryPlanarReflection | undefined;
  let receivers: Set<GalleryMesh> | undefined;
  let count = 0;
  for (const mesh of model.meshes) {
    if (mesh.planarReflection === undefined) continue;
    const hint = galleryPlanarReflection(mesh);
    if (!hint || ++count > 8) return null;
    // A one-micrometre tolerance admits harmless arithmetic rounding on a
    // scene-local mount, not the next stair tread or another ship deck.
    if (plane && (Math.abs(plane.y - hint.y) > 1e-6 || plane.strength !== hint.strength))
      return null;
    plane ??= hint;
    receivers ??= new Set();
    receivers.add(mesh);
  }
  return plane && receivers ? { plane, receivers } : undefined;
}

/** Right-handed XYZ metres, Y up, CCW. One draw uses a single finish. */
export interface GalleryMesh extends GallerySurfaceSemantics {
  /** Fixed analytic pigment field; allowed only on admitted rigid opaque surfaces. */
  readonly analyticPaint?: import("./gallery-analytic-paint").GalleryAnalyticPaint;
  /** Optional local-metre stock. Authored maps and explicit detail (including
   * fracture sections) take precedence. Rigid lit geometry only. */
  readonly stock?: GalleryStock;
  /** 0..1 pigment, roughness and relief contrast for this stock. Defaults to 1. */
  readonly stockStrength?: number;
  /** Optional analytic optical finish on a closed convex shell with outward
   * normals. Thickness is (outer−inner)/outer in (0,0.25]; density is in [0,1].
   * Uses tint plus live light, not emission. No physical volume or occlusion
   * evidence is implied. Ordinary opacity is the fallback for basic clients. */
  readonly scatteringShell?: {
    readonly thickness: number;
    readonly density: number;
  };
  /** Opt out of seeing the reverse of a coverage layer. This is a raster
   * option only: it neither asserts closure nor changes any physical proxy. */
  readonly frontFacesOnly?: true;
  /** Compact optical recipe; no textures, lamps or gameplay behaviour. */
  readonly opticalBeam?: GalleryOpticalBeam;
  /** Display-only emission with linear vertex colour, independent of preview lighting. */
  readonly unlit?: boolean;
  /** Camera-relative rendering; not pickable and excluded from framing. */
  readonly background?: boolean;
  /** In-world visual only: kept at its authored transform but excluded from
   * solid contact and destruction surveys (for example a permeable field). */
  readonly nonSolid?: true;
  /** Keep attached solid geometry in world collision, but do not offer it as
   * editable stock in this host's destructive inspection. */
  readonly fractureStatic?: true;
  /** Optional fully fitted body region. Enables exact lower-layer masking by an opaque outer shell. */
  readonly fitRegion?: string;
  /** Presentation-only accent. A partner may substitute its declared sRGB colour. */
  readonly participantTint?: boolean;
  /** Optional bind weights and local deformation streams. */ readonly skin?: AssetSkin;
  /** Inspector group. A shared draw uses the nearest common ancestor or the batch ID across roots. */
  readonly part: string;
  /** Exact per-range owners when a draw combines several construction slots.
   * Offsets index this mesh's index stream. A triangle pick at face i uses
   * the range containing 3*i, even when adjacent parts have identical paint.
   * A damage projection may refine one owner into several substrate parts.
   * Only those ranges carry sourcePart, the original interaction/light owner.
   * Never infer it by parsing a fracture ID or by following a support edge.
   */
  readonly surfaces?: readonly (SurfaceRange &
    GallerySurfaceSemantics & {
      readonly part: string;
      readonly sourcePart?: string;
      /** Optional unsigned opening token (1..0xffffff), shared only by co-planar
       * panes of one unmodelled room. The LAST two triangles of this range
       * form its upright, exterior-facing quad; any preceding stock is the
       * backing and returns of that pane. Visual-only, never a physical room,
       * activation, transparency or collision claim. */
      readonly windowOpening?: number;
      /** Optional use hint shared by every pane of the same opening. */
      readonly windowRoom?: WindowRoom;
    })[];
  readonly material: string;
  /** sRGB components in [0,1]. */
  readonly color: readonly [number, number, number];
  /** Optional high-frequency base colour, independent of tessellation. */
  readonly surfaceMap?: GallerySurfaceMap;
  /** Optional PBR microstructure. */
  readonly detail?: GalleryDetail;
  /** Interleaved fibre UV or exposed-section bind XYZ, see galleryFlowStride. */
  readonly flow?: Float32Array;
  readonly positions: Float32Array;
  readonly normals?: Float32Array;
  /** Per-vertex linear RGBA, if emitted by the builder. */
  readonly colors?: Float32Array;
  readonly indices: Uint16Array | Uint32Array;
  readonly roughness?: number;
  readonly metallic?: number;
  /** Strength of local metre-scale panel wear in the PBR inspector, from 0 to 1. */
  readonly weathering?: number;
  /** Optional actual local reflection, shared by co-planar rigid upward receivers only. */
  readonly planarReflection?: GalleryPlanarReflection;
  /** Optional reflected studio light on polished surfaces from 0 to 1. */
  readonly clearFinish?: number;
  /** Positive frequency multiplier for object-space wear. One keeps the original metre pitch. */
  readonly weatheringScale?: number;
  /** Nonnegative self-light multiplier of linear base color, zero for ordinary stock. */
  readonly emission?: number;
  readonly opacity?: number;
}
/** Small presentation hints in the same right-handed metre frame as the model.
 * The host owns all lighting, stage resources, camera motion and quality budgets.
 * Never transfer a Babylon object, external URL or extra draw as a stage hint.
 * These hints do not become part of a recipe, part, pick or World placement. */
export interface GalleryStage {
  /** Four reusable treatments. Omit for the host’s category-based default. */
  readonly profile: "orbit" | "deck" | "interior" | "landscape";
  /** Initial eye XYZ, target XYZ, vertical field of view in radians. If absent,
   * fit the indexed subject. Re-evaluate from the same dimensions as the build. */
  readonly camera?: readonly [number, number, number, number, number, number, number];
  /** Initial fitted elevation in radians above the horizontal [-1.45,1.45].
   * Negative for overhead fittings. An explicit camera takes precedence. */
  readonly elevation?: number;
  /** Optional display receiver independent of the sky. A matte surface
   * suits ordinary props, panel a workshop, and earth an outdoor subject. */
  readonly floor?: "matte" | "panel" | "earth" | "none";
  /** Sky visible through real openings. The orbit profile defaults to stars. */
  readonly sky?: "stars" | "day" | "none";
  /** Multiplier of the light rig, from 0.25 to 2; one preserves the rig's scale. */
  readonly intensity?: number;
  /** Opt-in outdoor sky cycle. Phase 0 is daylight, 0.5 sunset and 1 night;
   * visibility is the metric 1/e transmittance haze distance. No wall or floor
   * pigment stores the incident light. Omit to keep the legacy sky and rig. */
  readonly atmosphere?: { readonly phase: number; readonly visibility: number };
  /** At most two live practical lights. Emissive materials do not automatically
   * add bulbs, and this presentation is not a claim about optical visibility. */
  readonly lights?: readonly {
    /** Stable ID for a declared runtime control. Unbound stage lights omit it. */
    readonly id?: string;
    /** Optical centre XYZ in local metres. */
    readonly at: readonly [number, number, number];
    /** Packed sRGB, 0xRRGGBB. */
    readonly color: number;
    /** Finite falloff cut-off in metres, strictly positive. */
    readonly range: number;
    /** Optional fixed beam in local model axes. Direction is normalized
     * by the host. Angle is the entire outer cone in radians; without a
     * beam this remains a point source. Both share the same two-light cap. */
    readonly beam?: {
      readonly direction: readonly [number, number, number];
      readonly angle: number;
    };
    /** Luminous intensity in candela, from 0 through 1,000,000. */
    readonly intensity: number;
  }[];
}
/** A visual mouth in asset-local metres. It authorizes no gameplay event or illumination. */
export type GalleryPlumeOutlet = Readonly<{
  part: string;
  origin: readonly [number, number, number];
  radius: number;
  seed: number;
  rate: number;
  /** From white water vapour (0) to darker grey smoke (1). */
  shade: number;
  drift: number;
}>;

/** Validate bounded transport data without admitting new geometry or side effects. */
export function isGalleryPlumeOutlets(value: unknown): value is readonly GalleryPlumeOutlet[] {
  if (!Array.isArray(value) || value.length > 24) return false;
  const owners = new Set<string>();
  for (const raw of value) {
    if (typeof raw !== "object" || raw === null) return false;
    const { part, origin, radius, seed, rate, shade, drift } = raw as Partial<GalleryPlumeOutlet>;
    if (
      typeof part !== "string" || !/^[A-Za-z0-9][.A-Za-z0-9_:-]{0,95}$/u.test(part) ||
      owners.has(part) ||
      !Array.isArray(origin) || origin.length !== 3 ||
      [...origin].some(v => !Number.isFinite(v) || Math.abs(v) > 2000) ||
      typeof radius !== "number" || !Number.isFinite(radius) || radius <= 0 || radius > 25 ||
      typeof seed !== "number" || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff ||
      typeof rate !== "number" || !Number.isFinite(rate) || rate < 0 || rate > 1 ||
      typeof shade !== "number" || !Number.isFinite(shade) || shade < 0 || shade > 1 ||
      typeof drift !== "number" || !Number.isFinite(drift) || Math.abs(drift) > 8
    ) return false;
    owners.add(part);
  }
  return true;
}

export interface GalleryModel {
  /** Optional continuous gas outlets owned by the authored rim or vent. */
  readonly plumeOutlets?: readonly GalleryPlumeOutlet[];
  /** Explicit local flow fields. Phase belongs to the observer, not the recipe. */
  readonly water?: readonly GalleryWater[];
  /** Optional instance-local interaction metadata for exact semantic mesh owners. */
  readonly mechanisms?: MechanismManifest;
  /** Independently authored presentation controls for practical lamps. */
  readonly lightControls?: readonly GalleryLightControl[];
  /** Continuous luminous stock; only explicit bindings drive stage lights. */
  readonly emissionControls?: readonly GalleryEmissionControl[];
  /** Rigid design-frame mounting relationships between independent joints. */
  readonly motionParents?: readonly GalleryMotionParent[];
  /** Opt-in transient fracture capability, retained only on requested builds. */
  readonly fracture?: FractureRecipe;
  /** Optional bounded backdrop, camera and illumination, independent of LOD. */
  readonly stage?: GalleryStage;
  /** Available authored views backed by the actual emitted part owners. */
  readonly cameraLocations?: readonly GalleryCameraLocation[];
  /** Opt in to the dark, ungrounded environment. Default previews are unchanged. */
  readonly presentation?: "space";
  /** Optional instance capabilities shared across all draws. */ readonly rig?: AssetRig;
  readonly meshes: readonly GalleryMesh[];
  /** Additional measured or declared information, e.g. ports, collision counts and LOD. */
  readonly facts?: Readonly<Record<string, string | number>>;
}
