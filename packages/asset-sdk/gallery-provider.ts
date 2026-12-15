import { galleryArticulation, type GalleryJoint } from "./gallery-articulation";
import { canonicalHash, parseDurableId, parseLocalId, parseWorldSeed } from "@scenurgy/contracts";
import type { PackPin } from "@scenurgy/contracts";
import type { GalleryDetail, GalleryMesh, GalleryModel, GalleryStock } from "./gallery";
import type { AssetBounds, AssetConstruction, SurfaceSlot } from "./construction";
import type { BuiltAsset, GeometryBatch, SurfaceRange } from "./geometry";
import type { InstalledProvider } from "./link";
import type { GeometryQuality, PreparedAsset, ProviderData } from "./provider";
import type { AssetValidationOptions } from "./validation";
import { validateBuiltAsset, validateStaticSurvey } from "./validation";

/** Worker-side swatch for a prepared appearance. RGB is packed sRGB8. */
export interface GalleryFinish {
  /** Opt a rigid swatch into procedural metre-scale PBR, independent of mesh LOD. */
  readonly stock?: GalleryStock;
  /** 0..1 pigment, roughness and relief contrast for this stock. Defaults to 1. */
  readonly stockStrength?: number;
  /** Optional small-scale texture. A fibre finish requires a UV0 chart. */
  readonly detail?: GalleryDetail;
  /** Packed hexadecimal sRGB8, for example 0xbb8844. */ readonly rgb: number;
  /** Microfacet roughness from zero through one. */ readonly roughness: number;
  /** Metalness from zero through one, defaulting to zero. */ readonly metallic?: number;
  /** Strength of local metre-scale panel wear in the PBR inspector, from 0 to 1. */
  readonly weathering?: number;
  /** Optional reflected studio light on polished surfaces from 0 to 1. */
  readonly clearFinish?: number;
  /** Raster coverage from zero to one, independent of semantic light transmission. */
  readonly opacity?: number;
  /** Positive frequency multiplier for object-space wear. One keeps the original metre pitch. */
  readonly weatheringScale?: number;
  /** Nonnegative self-light multiplier of linear base color, zero for ordinary stock. */
  readonly emission?: number;
}

/**
 * Find the most specific inspector group shared by all triangles in a draw.
 * Part names and batch names are opaque IDs. Only the validated hierarchy
 * defines ancestry, and parents need not precede their children in the recipe.
 *
 * @param ranges - Ordered, nonempty index partition with exact construction owners.
 * @param parents - Validated acyclic child-to-parent relations for this recipe.
 * @returns The nearest shared part, or undefined for components in separate trees.
 */
function commonPart(
  ranges: NonNullable<GalleryMesh["surfaces"]>,
  parents: ReadonlyMap<string, string | undefined>,
): string | undefined {
  const first = ranges[0]?.part;
  if (first === undefined || ranges.every((range) => range.part === first)) return first;

  // Every possible common ancestor lies on the first owner's path to its root.
  // Index zero is the owner itself. The highest index reached by any other
  // branch is the lowest ancestor that contains all the requested parts.
  const path: string[] = [];
  const joins = new Map<string, number>();
  for (let id: string | undefined = first; id !== undefined; id = parents.get(id)) {
    joins.set(id, path.length);
    path.push(id);
  }
  let shared = 0;
  const branch: string[] = [];
  for (const { part } of ranges) {
    let current = part;
    let index = joins.get(current);
    while (index === undefined) {
      branch.push(current);
      const parent = parents.get(current);
      if (parent === undefined) return undefined;
      current = parent;
      index = joins.get(current);
    }
    // Repeated features often occupy many nonadjacent runs. Remember where
    // their branch joins the first path so each ancestor is visited once.
    for (const id of branch) joins.set(id, index);
    branch.length = 0;
    shared = Math.max(shared, index);
  }
  return path[shared];
}

/** Open a real provider for an isolated display request. No World, semantic registration or activation.
 * @param manifest - Owner's versioned pack metadata, hashed exactly as the installed manifest.
 * @param link - Construct the pack's existing codec-checked provider entry for the calculated pin.
 * @param params - Actual provider assignments, separate from editor detail and seed controls.
 * @param level - Selected production LOD.
 * @param seed - Deterministic variation seed.
 * @param finishes - Pack-declared inspection colors keyed by the prepared slot appearance.
 * @param scope - Job bounds in local metres. Small standalone previews fit the default workshop.
 * @param capacity - Explicit opt-in for multipart models. Both profiles stay within
 * the SDK validation ceiling. Editor values cannot select their own lease.
 * @param onConstruction - Optional same-job observer of the checked part hierarchy, never serialized.
 * @param geometryQuality - Optional curve/detail profile at fixed LOD. Forward
 * only to build: prepare produces the same sealed recipe at every quality.
 * @returns Validated buffers and measured construction metadata with stable part identities.
 */
export async function buildGalleryProvider(
  manifest: { readonly namespace: string; readonly version: string },
  link: (pin: PackPin) => InstalledProvider,
  params: ProviderData,
  level: number,
  seed: number,
  finishes: Readonly<Record<string, GalleryFinish>>,
  scope: AssetBounds = { min: [-16, -16, -16], max: [16, 16, 16] },
  capacity: "standard" | "assembly" = "standard",
  onConstruction?: (construction: AssetConstruction) => void,
  geometryQuality?: GeometryQuality,
): Promise<GalleryModel> {
  const digest = await canonicalHash(manifest);
  const provider = link({ namespace: manifest.namespace, version: manifest.version, digest });
  const operation = provider.open();
  const frame = parseDurableId("gallery:preview", "");
  const token = {
    world: frame,
    timeline: frame,
    session: frame,
    branch: parseLocalId("preview", ""),
    job: parseLocalId("geometry", ""),
    revision: 0,
    writerEpoch: 1,
  };
  const budget =
    capacity === "assembly"
      ? { work: 128, bytes: 16 * 1024 * 1024, triangles: 250000 }
      : { work: 128, bytes: 8 * 1024 * 1024, triangles: 50000 };
  const control = { signal: new AbortController().signal };
  const prepared = await operation.prepare(
    {
      params,
      frame,
      seed: parseWorldSeed(seed),
      scope,
      reads: [],
      dependencyFingerprint: await canonicalHash([]),
      catalog: await canonicalHash(["gallery", digest]),
      feature: provider.id,
      token,
      budget,
    },
    control,
  );
  if (prepared.kind !== "Witness") throw new Error(`Gallery preparation returned ${prepared.kind}`);
  const built = await operation.build(
    {
      prepared: prepared.value,
      level,
      token,
      budget,
      ...(geometryQuality === undefined ? {} : { geometryQuality }),
    },
    control,
  );
  if (built.kind !== "Witness") throw new Error(`Gallery build returned ${built.kind}`);
  return projectBuiltAsset(
    prepared.value,
    built.value,
    finishes,
    {
      maxBytes: budget.bytes,
      maxTriangles: budget.triangles,
    },
    onConstruction,
  );
}

/** Project actual admitted buffers without another build, a preview pin, or a
 * fallback to Gallery defaults. Both off-line cards and World projections
 * need the same complete index partition and semantic ownership.
 * @param prepared - Retained, independently pinned provider construction.
 * @param built - Provider result; dimensions, digest and LOD rechecked here.
 * @param finishes - Appearance data of this exact materialization.
 * @param limits - Host's measured validation budget.
 * @param onConstruction - Optional observer after validation, as in the gallery.
 * @returns Material draws which still identify the owner of every range. */
export function projectBuiltAsset(
  prepared: PreparedAsset,
  built: BuiltAsset,
  finishes: Readonly<Record<string, GalleryFinish>>,
  limits: AssetValidationOptions = {},
  onConstruction?: (construction: AssetConstruction) => void,
): GalleryModel {
  validateBuiltAsset(prepared, built, limits);
  const construction = prepared.construction;
  onConstruction?.(construction);
  return projectCheckedGeometry(construction, built, finishes, prepared.provider);
}

/** @param survey - One worker-local construction, its actual emitted meshes and finishes.
 * @param level - Requested static LOD. @param provider - Physical component id.
 * @returns The same checked draw partition as a Gallery projection. No recipe,
 * rig or preview-only interaction metadata is needed by a static layout. */
export function projectStaticFixture(
  survey: {
    readonly construction: AssetConstruction;
    readonly geometry: readonly GeometryBatch[];
    readonly palette: Readonly<Record<string, GalleryFinish>>;
  },
  level: 1 | 2,
  provider: string,
): readonly GalleryMesh[] {
  const built = { geometry: survey.geometry, level };
  validateStaticSurvey(survey.construction, built);
  return projectCheckedGeometry(survey.construction, built, survey.palette, provider).meshes;
}

/** Only called after survey, bounds, typed buffers and ownership were checked. */
function projectCheckedGeometry(
  construction: AssetConstruction,
  built: Pick<BuiltAsset, "geometry" | "level" | "rig">,
  finishes: Readonly<Record<string, GalleryFinish>>,
  provider: string,
): GalleryModel {
  const slots = new Map(construction.slots.map((slot) => [slot.id, slot]));
  const parts = new Map(construction.parts.map((part) => [part.id, part]));
  let parents: ReadonlyMap<string, string | undefined> | undefined;

  /** @param slot - Construction-owned binding. @returns Optional display facts,
   * never interpreted as new geometry or as the material recipe itself. */
  function semantics(slot: SurfaceSlot) {
    const partType = parts.get(slot.part)?.type;
    return { ...(partType && { partType }), substance: slot.substance };
  }

  /** @param range - Validated index partition. @returns Its exact part and finish binding. */
  function binding(range: SurfaceRange): SurfaceSlot {
    const slot = slots.get(range.slot);
    if (!slot) throw new Error(`Missing gallery slot ${range.slot}`);
    return slot;
  }

  /**
   * @param batch - Original validated buffers in asset coordinates.
   * @param slot - Source of the shared finish or the one selected range's finish.
   * @param indices - Whole buffer or a zero-copy view of one differently painted interval.
   * @returns One drawable mesh. The caller retains the individual owners for merged draws.
   */
  function draw(
    batch: GeometryBatch,
    slot: SurfaceSlot,
    indices: GeometryBatch["indices"],
  ): GalleryMesh {
    const finish = finishes[slot.appearance];
    if (!finish) throw new Error(`Missing gallery finish for slot ${slot.id}`);
    const { rgb, roughness, metallic } = finish;
    return {
      part: slot.part,
      material: slot.appearance,
      color: [((rgb >>> 16) & 255) / 255, ((rgb >>> 8) & 255) / 255, (rgb & 255) / 255],
      roughness,
      metallic: metallic ?? 0,
      ...(finish.stock === undefined ? {} : { stock: finish.stock }),
      ...(finish.stockStrength === undefined ? {} : { stockStrength: finish.stockStrength }),
      ...(finish.detail ? { detail: finish.detail } : {}),
      ...(finish.detail?.kind === "fibres" && batch.mapping.kind === "uv0"
        ? { flow: batch.mapping.uv }
        : {}),
      ...(finish.opacity === undefined ? {} : { opacity: finish.opacity }),
      ...(finish.clearFinish === undefined ? {} : { clearFinish: finish.clearFinish }),
      ...(finish.weathering === undefined ? {} : { weathering: finish.weathering }),
      ...(finish.weatheringScale === undefined ? {} : { weatheringScale: finish.weatheringScale }),
      ...(finish.emission === undefined ? {} : { emission: finish.emission }),
      ...(batch.skin ? { skin: batch.skin } : {}),
      ...(batch.colors ? { colors: batch.colors } : {}),
      positions: batch.positions,
      normals: batch.normals,
      indices,
    };
  }

  return {
    ...(built.rig ? { rig: built.rig } : {}),
    meshes: built.geometry.flatMap<GalleryMesh>((batch) => {
      const first = batch.surfaces[0];
      if (first && batch.surfaces.length > 1) {
        const head = binding(first);
        // Geometry validation proved these ranges cover every index exactly once.
        // When all slots share an appearance we can upload the batch verbatim,
        // avoiding one copy of its entire vertex buffer per semantic feature.
        if (batch.surfaces.every((range) => binding(range).appearance === head.appearance)) {
          parents ??= new Map(construction.parts.map((part) => [part.id, part.parent]));
          const surfaces = batch.surfaces.map((range) => {
            const slot = binding(range);
            return { ...range, part: slot.part, ...semantics(slot) };
          });
          return [
            {
              ...draw(batch, head, batch.indices),
              part: commonPart(surfaces, parents) ?? batch.id,
              surfaces,
            },
          ];
        }
      }
      // Preserve the original view for single-slot batches and the exact
      // boundaries of mixed appearances, even if their current RGBs coincide.
      return batch.surfaces.map((range) => {
        const slot = binding(range);
        return {
          ...draw(
            batch,
            slot,
            batch.indices.subarray(range.firstIndex, range.firstIndex + range.indexCount),
          ),
          ...semantics(slot),
        };
      });
    }),
    facts: {
      Provider: provider,
      LOD: built.level,
      Parts: construction.parts.length,
      Attachments: construction.attachments.length,
      Supports: construction.supports.length,
      Colliders: construction.colliders.length,
    },
  };
}

export { galleryArticulation, type GalleryJoint };

/** Worker-local opt-in. Builders, rather than a card-name lookup, declare
 * exact member roots and practical emitters. The SDK checks the same geometry
 * once whether or not the card has movable members. */
export interface GalleryFixture<T> {
  /** @param settings - Already admitted pack inputs, never free-form edits.
   * @param stock - Same-build measured hierarchy. @param level - Emitted LOD.
   * @returns Runtime supplements only; this cannot replace geometry or its facts. */
  preview?(
    settings: T,
    stock: AssetConstruction,
    level: number,
  ): Pick<GalleryModel, "stage" | "lightControls" | "emissionControls" | "water"> & {
    readonly joints?: readonly GalleryJoint[];
  };
}

/** @param manifest - Installed signed manifest. @param link - Checked provider link.
 * @param params - Typed provider settings. @param level - Actual representation.
 * @param seed - Deterministic replay seed. @param finishes - Builder swatches.
 * @param fixture - Optional motion and emitter policies on the same builder.
 * @returns A single static-SDK projection plus Models-only controls. No second
 * survey, persisted mutable state, extra World grant, or renderer dependency. */
export async function buildGalleryFixture<T extends ProviderData>(
  manifest: Parameters<typeof buildGalleryProvider>[0],
  link: Parameters<typeof buildGalleryProvider>[1],
  params: T,
  level: number,
  seed: number,
  finishes: Readonly<Record<string, GalleryFinish>>,
  fixture: GalleryFixture<T>,
): Promise<GalleryModel> {
  if (!fixture.preview) return buildGalleryProvider(manifest, link, params, level, seed, finishes);
  let stock: AssetConstruction | undefined;
  const model = await buildGalleryProvider(
    manifest,
    link,
    params,
    level,
    seed,
    finishes,
    undefined,
    undefined,
    (verified) => {
      stock = verified;
    },
  );
  if (!stock) throw Error("Missing checked fixture survey");
  const { joints, stage, lightControls, emissionControls, water } = fixture.preview(
    params,
    stock,
    level,
  );
  const projected =
    stage || lightControls || emissionControls?.length || water?.length
      ? {
          ...model,
          ...(stage && { stage }),
          ...(lightControls && { lightControls }),
          ...(emissionControls?.length && { emissionControls }),
          ...(water?.length && { water }),
        }
      : model;
  if (!joints?.length) return projected;
  const motion = galleryArticulation(joints);
  motion.capture(stock);
  return motion.publish(projected);
}
