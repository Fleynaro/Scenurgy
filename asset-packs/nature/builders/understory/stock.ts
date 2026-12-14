import {
  checkedGalleryValues,
  sealAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetConstruction,
  AssetPart,
  AssetValidationOptions,
  GalleryBuilder,
  GalleryBuildContext,
  GalleryGeometryQuality,
  GalleryModel,
  GalleryMesh,
  GalleryValues,
  LocalPose,
  PreparedAsset,
  SurfaceSlot,
} from "@scenurgy/asset-sdk";
import { canonicalHash, freezeData, parseSymbol } from "@scenurgy/contracts";
import { inspectionQuality } from "../inspection";
import { editor } from "./controls";
import type { Controls, Shape } from "./controls";
import { levels, local, Mesh, Pass, Schedule } from "./mesh";
import type { Level } from "./mesh";

/** The common frame keeps part labels meaningful without a transform per
 * blade. All lengths are metres; the ground plane is local Y = 0. */
const pose: LocalPose = { position: [0, 0, 0], rotation: [0, 0, 0, 1] };
const symbol = (name: string) => parseSymbol("nature:" + name, "/understory");

/** One cohesive morphology algorithm. Examples are data only. */
interface Family<C extends Controls> {
  /** Inspector key, also the stable local provider symbol. */ readonly id: string;
  /** Gallery heading and concise supporting text. */ readonly name: string;
  readonly description: string;
  /** Related search terms. */ readonly tags: readonly string[];
  /** Gallery-only visual contact sheet, in preset order. */ readonly sheet: string;
  /** Numeric shape grammar. */ readonly controls: C;
  /** Display name, synopsis, ordinary pins. */ readonly presets: readonly (readonly [
    string,
    string,
    Partial<Shape<C>>,
  ])[];
  /** @param p - Admitted pins. @param pass - Count or write a single tier. */
  readonly walk: (p: Shape<C>, pass: Pass) => void;
  /** @param p - Admitted pins. @returns Conservative maximum axis magnitude. */
  readonly extent: (p: Shape<C>) => number;
  /** @param p - Checked shape. @returns Optional SDK inspector microfinish, never coverage. */
  readonly finish?: (p: Shape<C>) => Pick<GalleryMesh, "detail" | "weathering" | "weatheringScale">;
}

/** Only locally prepared, sealed data belongs on the materialization path.
 * Re-prepare after deserialization and compare the original digest. */
export interface UnderstoryStock<P> extends PreparedAsset {
  /** No mutable buffers or camera data. */ readonly shape: P;
}

/** @param extent - Absolute component bound in metres. @param plans -
 * Exact tier schedules. @returns Logical surface table and validated limits. */
function construction(extent: number, plans: readonly Schedule[]): AssetConstruction {
  const reference = plans[0],
    first = reference?.features[0];
  if (!reference || !first) throw Error("No basal occurrence");
  const parts: AssetPart[] = reference.features.map(({ slot, role, parent }) => ({
    id: slot,
    type: symbol(role),
    pose,
    ...(parent ? { parent: local(parent) } : {}),
  }));
  const slots: SurfaceSlot[] = reference.features.map(({ slot, medium, look }) => ({
    id: slot,
    part: slot,
    substance: symbol(medium),
    appearance: symbol(look),
    optical: { kind: "opaque" },
  }));
  const port = local("base");
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: { min: [-extent, -extent, -extent], max: [extent, extent, extent] },
    parts,
    slots,
    attachments: [
      {
        id: port,
        part: first.slot,
        pose,
        contract: symbol("groundCentre"),
        required: true,
        tolerance: 0.001,
        version: 1,
      },
    ],
    supports: [],
    colliders: [],
    body: { kind: "static" },
    fracture: { kind: "none", reason: symbol("visualOnly") },
    lods: plans.map((s, level) => ({
      level,
      ports: [port],
      exactParts: s.features.map((f) => f.slot),
      maxTriangles: s.triangles,
      maxBytes: s.bytes,
      // Opposing corners of the conservative cube bound any two samples.
      // This is not a measured screen-space displacement or collision scale.
      deviation: level === 0 ? 0 : 2 * Math.sqrt(3) * extent,
    })),
  };
}

/** @param f - Fixed pack-local family implementation. @returns Public sparse
 * recipe API and Gallery adapter using exactly the same geometry writer. */
export function family<C extends Controls>(f: Family<C>) {
  const { shape, fields, blend } = editor(f.controls);
  const provider = symbol(f.id);
  const version = "nature:understory/" + f.id + "/v1";
  /** @param p - Checked shape. @param level - Tier.
   * @param quality - Optional inspection budget, absent on sealed SDK paths.
   * @returns Counts and slots only. */
  function plan(p: Shape<C>, level: Level, quality?: GalleryGeometryQuality) {
    if (!levels.includes(level)) throw Error("Unknown understory LOD");
    const s = new Schedule();
    f.walk(p, new Pass(level, s, quality));
    return s;
  }
  /** @param pins - Exact sparse vector. @param catalog - Parent edition digest.
   * @param options - Bounded record work plus optional host observation hooks.
   * @returns An immutable signature. No display mesh is created in this step. */
  async function prepare(
    pins: Partial<Shape<C>>,
    catalog: string,
    options: AssetValidationOptions = {},
  ): Promise<UnderstoryStock<Shape<C>>> {
    const p = shape(pins);
    const recipe = await sealAssetRecipe({
      provider,
      recipeVersion: 1,
      catalog,
      shape: p,
      packageDigest: await canonicalHash([version, fields]),
      dependencyFingerprint: await canonicalHash([version, catalog, p]),
      construction: construction(
        f.extent(p),
        levels.map((l) => plan(p, l)),
      ),
    });
    validatePreparedAsset(recipe, options);
    return freezeData(recipe);
  }
  /** @param p - Exact shape. @param level - Requested display tier.
   * @param options - Check the host's hard limits before the first allocation.
   * @param media - Optional local surface lookup for a batched landscape.
   * @param quality - Effective display budget, used by both count and write passes.
   * @returns One instancable, independent batch. */
  function geometry(
    p: Shape<C>,
    level: Level,
    options: AssetValidationOptions = {},
    media?: Map<string, string>,
    quality?: GalleryGeometryQuality,
  ) {
    const schedule = plan(p, level, quality);
    if (
      schedule.bytes > (options.maxBytes ?? 16 * 1024 * 1024) ||
      schedule.triangles > (options.maxTriangles ?? 250000) ||
      schedule.features.length > (options.maxRecords ?? 8192)
    )
      throw Error("Understory demand exceeds geometry budget");
    if (media) for (const f of schedule.features) media.set(f.slot, f.medium);
    const m = new Mesh(schedule);
    f.walk(p, new Pass(level, m, quality));
    return m.finish();
  }
  /** @param recipe - Locally prepared stock. @param level - Tier.
   * @param options - Host limits. @returns Transferable geometry and an
   * independently measured SDK report; no support or placement assertion. */
  function build(
    recipe: UnderstoryStock<Shape<C>>,
    level: Level,
    options: AssetValidationOptions = {},
  ) {
    if (recipe.provider !== provider || recipe.recipeVersion !== 1)
      throw Error("Wrong stock provider or version");
    const g = geometry(shape(recipe.shape), level, options);
    const output = { schemaVersion: 1, recipe: recipe.digest, level, geometry: [g] } as const;
    return { g, output, report: validateBuiltAsset(recipe, output, options) };
  }
  const presets = f.presets.map(([name, description, pins]) => ({
    name,
    description,
    values: shape(pins),
  }));
  const gallery: GalleryBuilder = {
    id: f.id,
    name: f.name,
    description: f.description,
    tags: f.tags,
    category: "Nature",
    presetSheet: { url: f.sheet, columns: 4, aspect: 1 },
    fields: [
      ...fields,
      {
        key: "detail",
        geometryLod: true,
        label: "LOD (0 = close)",
        kind: "range",
        min: 0,
        max: 3,
        step: 1,
        group: "06 · Display",
      },
    ],
    presets: presets.map((s) => ({ ...s, values: { ...s.values, detail: 0 } })),
    build: preview,
    buildGeometry: preview,
  };

  /** @param raw - Whole checked public input including distance.
   * @param context - Models-only quality, not part of the saved shape.
   * @returns The same semantic owners and finish at the requested sampling density. */
  function preview(raw: GalleryValues, context?: GalleryBuildContext): GalleryModel {
    const { detail, ...values } = checkedGalleryValues(gallery, raw);
    const level = levels.find((n) => n === detail);
    if (level === undefined) throw Error("Invalid understory tier");
    const quality = inspectionQuality(level, context?.geometryQuality ?? "standard");
    const pins = shape(values as Partial<Shape<C>>),
      g = geometry(pins, level, {}, undefined, quality);
    return {
      meshes: [
        {
          part: f.id,
          material: "natural",
          color: [1, 1, 1],
          roughness: pins.roughness,
          ...f.finish?.(pins),
          positions: g.positions,
          normals: g.normals,
          indices: g.indices,
          colors: g.colors,
          surfaces: g.surfaces.map((s) => ({ ...s, part: s.slot })),
        },
      ],
      facts: {
        "Visible parts": g.surfaces.length,
        LOD: level,
        ...(context && { Geometry: level === 0 ? quality : "Shared · distance cap" }),
        Draws: 1,
        Triangles: g.indices.length / 3,
        "Geometry bytes":
          g.positions.byteLength +
          g.normals.byteLength +
          g.colors.byteLength +
          g.indices.byteLength,
        Seed: pins.seed,
      },
    };
  }
  /** @param pins - Low-level controls from a trusted landscape provider.
   * @param level - Single resident tier. @param options - Hard host limits.
   * @returns The very same geometry and material assignments as the SDK
   * reader. A batched landscape has its own signed identity and retention;
   * this is a local geometry source, never an independently replayable asset. */
  function resident(pins: Partial<Shape<C>>, level: Level, options: AssetValidationOptions = {}) {
    const media = new Map<string, string>();
    const batch = geometry(shape(pins), level, options, media);
    return { batch, media };
  }
  return { shape, blend, presets, prepare, build, resident, gallery };
}
