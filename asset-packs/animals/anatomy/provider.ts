import {
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type AssetConstruction,
  type BuildRequest,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryMesh,
  type GalleryValues,
  type LocalPose,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
  type SurfaceSlot,
} from "@scenurgy/asset-sdk";
import {
  canonicalJson,
  ContractFault,
  parseLocalId,
  type PackPin,
  type SymbolDefinition,
} from "@scenurgy/contracts";
import { animalRig, type Locomotion } from "@scenurgy/animations-pack/animals";
import { type Anatomy, key, finish, materials, palette, sub } from "./shape";
import { combCoat } from "./coat";
import { form, type Schema, type Values } from "./controls";
export interface Blueprint {
  /** Skeletal inventory, independent of clocks. */ readonly model: Anatomy;
  /** Animation capability, not a species name. */ readonly locomotion: Locomotion;
  /** Optional rest data decoded after admission, only for the requested LOD. */
  readonly load?: (level: 0 | 1 | 2) => Promise<void>;
  /** Portrait framing radius, metres. */ readonly portrait: number;
}
/** Peak allowances cover skin, short clips and sparse offsets. Use fixed
 * leases instead of estimating complexity from preset names. */
const limits = [
  { maxTriangles: 50000, maxBytes: 8388608, deviation: 0 },
  { maxTriangles: 26000, maxBytes: 4194304, deviation: 0.06 },
  { maxTriangles: 12500, maxBytes: 2097152, deviation: 0.14 },
] as const;
const local = (id: string) => parseLocalId(id, "/animals/id");
/** @param draft - Parent-ordered logical inventory. @returns Declaration.
 * All frames have parallel axes in neutral position, so subtract each
 * owner's absolute datum to obtain the local translation. */
export function construction(draft: Anatomy): AssetConstruction {
  const datums = new Map(draft.parts.map((p) => [p.id, p.at]));
  const relative = (p: LocalPose["position"], parent: string | null): LocalPose => {
    const anchor = parent === null ? ([0, 0, 0] as const) : datums.get(parent);
    if (!anchor) throw Error("Missing animal datum " + String(parent));
    return { position: sub(p, anchor), rotation: [0, 0, 0, 1] };
  };
  const slots: SurfaceSlot[] = [];
  const parts = draft.parts.map(({ id, at, type, parent, surface }) => {
    const part = local(id);
    if (surface) {
      const substrate = materials.find((m) => m.id === surface.paint);
      if (!substrate) throw Error("Unknown tissue " + surface.paint);
      slots.push({
        id: part,
        part,
        substance: key("stock." + substrate.substance),
        appearance: finish(surface.paint),
        optical: { kind: "opaque" },
      });
    }
    return {
      id: part,
      type: key("part." + type),
      pose: relative(at, parent),
      ...(parent ? { parent: local(parent) } : {}),
    };
  });
  const supports = Array.from(draft.soles, ([id, p]) => ({
    id: local(id + ".sole"),
    part: local(id),
    pose: relative(p, id),
    tolerance: 0.002,
    version: 1,
    contract: key("ground"),
    required: true,
    mode: "requiresSupport" as const,
    loadNewtons: (9.81 * draft.mass) / draft.soles.size,
  }));
  const attachments = Array.from(draft.mounts, ([id, p]) => ({
    id: local(id + ".mount"),
    part: local(id),
    pose: relative(p, id),
    tolerance: 0.002,
    version: 1,
    contract: key("mount"),
    required: false,
  }));
  const ports = [...attachments, ...supports].map((a) => a.id);
  return {
    schemaVersion: 1,
    accuracy: "conservative",
    bounds: draft.bounds,
    parts,
    slots,
    attachments,
    supports,
    body: { kind: "kinematic" },
    colliders: [
      {
        id: local("trunk"),
        part: local("body"),
        response: "solid",
        pose: relative(draft.trunk, "body"),
        shape: { kind: "box", size: draft.hull },
      },
    ],
    fracture: { kind: "none", reason: key("articulated") },
    lods: limits.map((limit, level) => ({
      ...limit,
      deviation: limit.deviation * draft.stature,
      level,
      ports,
      exactParts: draft.parts
        .filter((p) => p.surface && p.surface.last >= level)
        .map((p) => local(p.id)),
    })),
  };
}
/** @param detail - Family-owned immutable metadata and schema. */
export function family<S extends Schema>(detail: {
  id: string;
  name: string;
  description: string;
  tags: readonly string[];
  schema: S;
  examples: readonly { name: string; description: string; values: Partial<Values<S>> }[];
}) {
  const { id, name, description, tags, examples, schema } = detail;
  const { fields, parse } = form(schema);
  const operation = key(id),
    outputType = key("kind." + id);
  const symbols: SymbolDefinition[] = [
    { id: outputType, kind: "type", label: name },
    { id: operation, kind: "provider", label: "Generate " + name, outputs: [outputType] },
  ];
  return { id, name, description, tags, examples, parse, fields, operation, outputType, symbols };
}
type Family<P extends GalleryValues> = Pick<
  ReturnType<typeof family>,
  "operation" | "outputType"
> & { parse: (input: unknown, complete?: boolean) => P };
type Recipe<P> = PreparedAsset & { readonly parameters: P };
/** @param family - Linked codec. @param record - Untrusted restore payload.
 * @returns Complete pin-specific recipe; no sparse completion on replay. */
function decode<P extends GalleryValues>(family: Family<P>, record: PreparedAsset): Recipe<P> {
  if (
    record.provider !== family.operation ||
    record.outputType !== family.outputType ||
    record.recipeVersion !== 1 ||
    !("parameters" in record)
  )
    throw new ContractFault("InvalidAsset", "/animals", "Incompatible animal recipe");
  return { ...record, parameters: family.parse(record.parameters, true) };
}
/** The installed operation selects anatomy, never a preset label or seed. */
export abstract class AnimalBuilder<P extends GalleryValues>
  implements Provider<P, Recipe<P>, BuiltAsset>
{
  /** @param digest - Installed pack. @param species - Family admission. */
  constructor(
    private readonly digest: string,
    private readonly species: Family<P>,
  ) {}
  /** @param p - Typed complete controls. @returns Neutral bind inventory. */
  abstract anatomy(p: P): Blueprint;
  /** @param input - Sparse request. @param control - Worker lease. */
  async prepare(
    input: ProviderInput<P>,
    control: ProviderControl,
  ): Promise<ProviderResult<Recipe<P>>> {
    control.signal.throwIfAborted();
    const { operation, outputType, parse } = this.species;
    if (input.outputType !== undefined && input.outputType !== outputType)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      input.budget.work < 3 ||
      input.budget.bytes < limits[2].maxBytes ||
      input.budget.triangles < limits[2].maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const parameters = parse(input.params),
      d = this.anatomy(parameters);
    const value = await sealAssetRecipe({
      provider: operation,
      outputType,
      recipeVersion: 1,
      packageDigest: this.digest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      parameters,
      construction: construction(d.model),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param request - Explicit LOD. @param control - Worker lease.
   * Re-derive the complete inventory before allocating render buffers. */
  async build(
    request: BuildRequest<Recipe<P>>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = request;
    if (level !== 0 && level !== 1 && level !== 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (
      budget.work < 4 ||
      budget.bytes < limits[level].maxBytes ||
      budget.triangles < limits[level].maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const { digest, ...record } = decode(this.species, validatePreparedAsset(request.prepared));
    const { model, locomotion, portrait, load } = this.anatomy(record.parameters);
    if (
      record.packageDigest !== this.digest ||
      (await hashAssetRecipe(record)) !== digest ||
      canonicalJson(record.construction) !== canonicalJson(construction(model))
    )
      throw new ContractFault("InvalidAsset", "/animals", "Mismatched animal inventory");
    if (load) {
      await load(level);
      control.signal.throwIfAborted();
    }
    const geometry = model.render(level, control.signal),
      rig = animalRig(model.joints, model.stature, portrait, locomotion);
    control.signal.throwIfAborted();
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry, rig } };
  }
}
/** @param schema - Typed catalogue. @param create - Constructor.
 * @param groom - Metric coordinate chart for the near coat.
 * @returns The same verification gateway for jobs and Gallery. */
export function registration<S extends Schema>(
  schema: ReturnType<typeof family<S>>,
  create: (digest: string) => AnimalBuilder<Values<S>>,
  groom: (mesh: GalleryMesh) => GalleryMesh = combCoat,
) {
  const link = (pin: PackPin) =>
    linkAssetProvider({
      pin,
      id: schema.operation,
      params: schema.parse,
      prepared: (r) => decode(schema, r),
      create: () => create(pin.digest),
    });
  const { id, name, description, fields, examples, tags, symbols } = schema;
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    return {
      id,
      name,
      description,
      tags,
      category: "Animals",
      rigged: true,
      heavy: true,
      fields: [
        {
          key: "lod",
          label: "Geometry detail",
          group: "Representation",
          kind: "select",
          options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
        },
        ...fields,
      ],
      presets: examples.map(({ name, description, values }) => ({
        name,
        description,
        values: { lod: "near", ...schema.parse(values) },
      })),
      async build({ lod, ...input }) {
        const level = ["near", "mid", "far"].indexOf(String(lod));
        if (level < 0) throw Error("Unknown animal detail");
        const p = schema.parse(input, true);
        const model = await (
          await import("@scenurgy/asset-sdk/gallery-provider")
        ).buildGalleryProvider(manifest, link, p, level, Number(p.seed), palette(level, p));
        return level === 0 ? { ...model, meshes: model.meshes.map(groom) } : model;
      },
    };
  }
  return { link, card, symbols };
}
