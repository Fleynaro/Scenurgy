import type {
  CharacterAppearanceTarget,
  WearableDefinition,
  WearableFitProfile,
  WearableSlotDefinition,
} from "../wearable";
import { checkedGalleryValues } from "../gallery-values";
import type {
  GalleryField,
  GalleryMesh,
  GalleryModel,
  GalleryPreset,
  GalleryValues,
} from "../gallery";
import type { AssetRig, RigJoint } from "../rig";

/** An attachment datum, not a second skeleton. */
export interface EquipmentAnchor {
  /** Stable joint ID in this particular body's rig. */
  readonly joint: string;
  /** Absolute XYZ metres in that rig's bind pose, not a joint-relative offset. */
  readonly at: RigJoint["at"];
}

/** A materialised body and its provider-owned fitting vocabulary. No species
 * enum: unrelated wearers can implement exactly the regions they support. */
export interface EquipmentBody {
  /** Optional provider-owned, structured-cloneable reference chart. Not part
   * of a replay recipe or a render packet. A source ID is stable across
   * LODs. Unrendered points after visibleCount are construction witnesses.
   * entries are keyed by semantic surface owner, in its drawn corner order. */
  readonly sourceChart?: {
    readonly id:string;
    readonly points:Float32Array|Float64Array;
    readonly scale:number;
    readonly visibleCount:number;
    readonly entries:Readonly<Record<string, readonly number[] | Uint16Array>>;
  };
  /** Actual fitting target admitted by planWearableComposition. */
  readonly target: CharacterAppearanceTarget;
  /** Installed slot vocabulary for this body, or the canonical SDK catalog. */
  readonly slotDefinitions?: readonly WearableSlotDefinition[];
  /** Existing SDK draw streams, including original construction owners and animation. */
  readonly model: GalleryModel & { readonly rig: AssetRig };
  /** Actual provider detail level, zero for finest. */
  readonly level: number;
  /** Available semantic occupancy channels. A multi-part item can require several. */
  readonly slots: readonly string[];
  /** Region to exact part IDs of the selected LOD, not material names or parent draw IDs. */
  readonly regions: Readonly<Record<string, readonly string[]>>;
  /** Anchor ID to a binding on this body. An absent anchor is not an origin. */
  readonly anchors: Readonly<Record<string, EquipmentAnchor>>;
  /** Optional morphology measurements or authored controls not encoded by the skeleton. */
  readonly traits?: GalleryValues;
}

/** Borrowed for one synchronous build on the owning worker. */
export interface WearableFitContext {
  /** Current LOD and rig. Do not modify or retain any borrowed buffers. */
  readonly body: EquipmentBody;
  /** Complete admitted controls, including defaults for unspecified values. */
  readonly values: GalleryValues;
  /** Only for a declared rigid mount: outermost bind coordinate on the
   * chosen axis, including reserved anatomy. A supporting hard shell also
   * supplies its actual extremal vertex, never an invented box corner. */
  readonly mount?: {
    readonly plane: number;
    readonly support?: RigJoint["at"];
  };
  /** @param region - Declared coverage. @returns Nominal outer offset from
   * the original skin, including prior layers, own clearance and thickness, in metres. */
  offset(region: string): number;
  /** @param id - Rig joint, not an index copied from another wearer.
   * @returns Validated palette index; throws when missing. */
  joint(id: string): number;
  /** @param id - Declared required attachment. @returns Its verified binding. */
  anchor(id: string): EquipmentAnchor;
  /** @param region - Region on this body. @returns Exactly its indexed skin,
   * compacted with matching sparse morphs and weight palette. Missing data throws. */
  meshes(region: string): readonly GalleryMesh[];
  /** @param slot - Canonical channel on this wearer. @returns Borrowed
   * visible draws from strictly earlier admitted physical layers only.
   * Use for local underlap adaptation, never mutate or retain them. */
  worn?(slot: string): readonly GalleryMesh[];
  /** @param slot - Declared channel to query before a later draw can exist.
   * @returns Borrowed, immutable hard surfaces only. No materials or contacts
   * derived from other garments. Do not mutate, render or persist the views. */
  rigidSupport?(slot: string): readonly Pick<GalleryMesh, "positions" | "indices">[];
  /** @param mesh - One of this job's compact cuts.
   * @returns Shared seam factors within the provider's allowed compression, or no correction. */
  shellScale?(mesh: GalleryMesh): Float32Array | undefined;
}

/** Local physical protection of the skin at two modular outfit edges.
 * Not a whole-body replace/hide switch, and never runs during animation. */
export interface WearableOcclusionJoin {
  /** Real body landmark that anchors the seam, e.g. hips. */
  readonly anchor: string;
  /** Other occupied slot with independent cloth coverage. */
  readonly neighborSlot: string;
  /** Optional capability the adjoining cut must explicitly advertise. The
   * slot alone does not distinguish different rise or waist profiles. */
  readonly neighborTag?: string;
  /** Native anatomical owner keys permitted to recover originals. */
  readonly regions: readonly string[];
  /** Signed local height interval relative to a 1.74 m wearer. */
  readonly verticalBand: readonly [number, number];
}

/** Trusted provider installed locally. Only data descriptors and item values
 * cross the worker boundary; provider code never becomes a save format. */
export interface WearableBuilder
  extends Pick<
    WearableDefinition,
    | "id"
    | "category"
    | "slots"
    | "layer"
    | "coverage"
    | "exclusiveSlots"
    | "hiddenRegions"
    | "incompatibleRegions"
  > {
  /** Optional, data-only rigid contact contract. One region names the
   * physical owners shared with independent mounts. All indexed ranges
   * default to solid. Required local part IDs must provide solid evidence.
   * Detail has no physical extent; webbing may conform to bare anatomy,
   * but must also clear a hard support. Only a seat may compress into it.
   * Omit mount to supply a load-bearing barrier instead of attaching to it. */
  readonly occupied?: {
    readonly region: string;
    readonly required: readonly string[];
    readonly roles?: Readonly<Record<string, "seat" | "webbing" | "detail">>;
    readonly mount?: {
      /** Bind axis 0/1/2 = X/Y/Z; sign points outwards from the body. */
      readonly axis: 0 | 1 | 2;
      readonly sign: -1 | 1;
      /** Additional measured anatomy when present, such as a crest. */
      readonly reserve?: readonly string[];
      /** Maximum normal embedment of explicitly named seats in metres. */
      readonly seating?: number;
    };
  };
  /** Geometry algorithm used for this cut. */
  readonly strategy?: WearableFitProfile["strategy"];
  /** Fraction of nominal radial depth that may be lost to avoid a local
   * fold, from zero (default, strict) to strictly less than one. */
  readonly maxCompression?: number;
  /** Inspector title. */
  readonly name: string;
  /** Optional summary and discoverable terms. */
  readonly description?: string;
  readonly tags?: readonly string[];
  /** Required body-local anchor IDs. */
  readonly anchors: readonly string[];
  /** Gap above the preceding occupied surface in metres, nonnegative. */
  readonly clearance: number;
  /** Reserved material depth in metres, nonnegative. Not a collision proof. */
  readonly thickness: number;
  /** Existing SDK schema; display visibility does not weaken validation. */
  readonly fields: readonly GalleryField[];
  /** One value per field. */
  readonly defaults: GalleryValues;
  /** Optional complete editor examples. */
  readonly presets?: readonly GalleryPreset[];
  /** @param body - Admitted local binding; read-only.
   * @param values - Validated controls for this individual article.
   * @returns Final visible-source IDs occluded at all incident triangles.
   * Resolve edge protection in the article's authoring chart first. These
   * IDs augment (and never stand in for) explicit whole-region masks. */
  occlusion?(body: EquipmentBody, values: GalleryValues): readonly number[] | Uint16Array;
  /** Verify this local seam against the actual fitted pair before applying
   * their source masks. Without a matching admitted neighbor, use the mask. */
  readonly occlusionJoin?: WearableOcclusionJoin;
  /** @returns Optional pre-fit hard envelope in this body's bind frame.
   * Must exactly match the indexed rigid portion of the final draw.
   * No context, recursive fit, soft socks, render material or skin palette. */
  rigidSupport?(body: EquipmentBody, values: GalleryValues): Pick<GalleryMesh, "positions" | "indices">;
  /** Optional subscriber tag for this rigid proxy only. A later hard
   * envelope must not silently change the fit of any existing garment. */
  readonly rigidSupportForTag?: string;
  /** @param context - Admitted inputs and exact wearer surface.
   * @returns Nonempty bound PBR draws in body space with local semantic IDs.
   * Throw on unsupported fit; do not substitute a static mannequin. */
  build(context: WearableFitContext): readonly GalleryMesh[];
}

/** Data-only explicit selection; order does not confer priority. */
export interface OutfitItem {
  /** Stable installed provider key. */
  readonly provider: string;
  /** Stable occurrence key; defaults to provider when omitted. */
  readonly id?: string;
  /** Sparse edits over this provider's defaults. */
  readonly values?: GalleryValues;
}

/** Complete selection shortcut, not a dependency on the owning pack's code. */
export interface OutfitPreset {
  /** Human-readable description of the combination. */
  readonly name: string;
  /** Installed provider keys using their individual defaults. */
  readonly providers: readonly string[];
}

/** A callable installed wearable is the actual SDK declaration plus its builder. */
export type WearableProvider = WearableBuilder & WearableDefinition;

/** Bind a trusted builder to the existing provider-neutral declaration.
 * @param builder - Stateless geometry implementation and control schema.
 * @param supportedRigFamilies - Rig families the pack explicitly supports.
 * @param version - Installed builder edition for diagnostics and replay checks.
 * @returns One linked declaration; callers send only its metadata to editors. */
export function defineWearable(
  builder: WearableBuilder,
  supportedRigFamilies: readonly string[],
  version = "1.0.0",
): WearableProvider {
  const {
    id,
    name,
    category,
    slots,
    layer,
    anchors,
    coverage,
    clearance,
    thickness,
    fields,
    defaults,
    presets,
    description,
    strategy,
    hiddenRegions,
    incompatibleRegions,
    exclusiveSlots,
  } = builder;
  if (
    !id ||
    !name ||
    !supportedRigFamilies.length ||
    !slots.length ||
    (!coverage.length && !anchors.length) ||
    !Number.isFinite(builder.maxCompression ?? 0) ||
    (builder.maxCompression ?? 0) < 0 ||
    (builder.maxCompression ?? 0) >= 1 ||
    !Number.isFinite(clearance) ||
    clearance < 0 ||
    !Number.isFinite(thickness) ||
    thickness < 0
  )
    throw Error("Invalid wearable declaration " + id);
  checkedGalleryValues(builder, defaults);
  for (const preset of presets ?? []) checkedGalleryValues(builder, preset.values);
  const fit: WearableFitProfile = {
    strategy:
      strategy ?? (anchors.length ? (coverage.length ? "hybrid" : "rigid-socket") : "skinned"),
    supportedRigFamilies,
    supportedSpecies: [],
    excludedMorphologies: [],
    requiredCapabilities: anchors.length ? ["skinning", "socket-attachments"] : ["skinning"],
    ease: 0,
    compression: builder.maxCompression ?? 0,
    oversize: 0,
    morphResponses: {},
    clearance: Object.fromEntries(coverage.map((region) => [region, clearance])),
  };
  return {
    id,
    name,
    category,
    slots,
    layer,
    anchors,
    coverage,
    clearance,
    thickness,
    fields,
    defaults,
    provider: id,
    providerVersion: version,
    fit,
    parameterSchema: id + ".parameters",
    tags: builder.tags ?? [],
    priority: 0,
    exclusiveGroups: [],
    hiddenRegions: hiddenRegions ?? [],
    incompatibleRegions: incompatibleRegions ?? [],
    replacesRegions: [],
    exclusiveSlots: exclusiveSlots ?? [],
    ...(description !== undefined ? { description } : {}),
    ...(builder.occupied ? { occupied: builder.occupied } : {}),
    ...(presets ? { presets } : {}),
    ...(builder.rigidSupport ? {
      rigidSupport: builder.rigidSupport,
      ...(builder.rigidSupportForTag ? { rigidSupportForTag: builder.rigidSupportForTag } : {}),
    } : {}),
    ...(builder.occlusion ? { occlusion: builder.occlusion } : {}),
    ...(builder.occlusionJoin ? { occlusionJoin: builder.occlusionJoin } : {}),
    build: (context) => builder.build(context),
  };
}
