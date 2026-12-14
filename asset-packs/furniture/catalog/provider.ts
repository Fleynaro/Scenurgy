import {
  checkedGalleryValues,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuildRequest,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryGeometryQuality as Tier,
  type GalleryField,
  type GalleryMotionParent,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { defineRigidFixtureProvider } from "@scenurgy/asset-sdk/rigid-fixture";
import type { MechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
import {
  canonicalJson,
  ContractFault,
  type PackPin,
  type SymbolDefinition,
} from "@scenurgy/contracts";
import { key, palette, type Dials, type Inputs, type Studio, type Lod } from "./stock";
import { Workshop } from "./workshop";

/** Every item has a typed, discoverable physical domain, never a style selector. */
export abstract class FurnitureBuilder<S extends Dials> {
  /** @param controls - Shared and item-specific physical controls. */
  constructor(readonly controls: S) {}
  /** @param work - Blank workshop. @param p - Admitted physical controls.
   * @returns The part inventory indirectly via the supplied workshop. */
  abstract compose(work: Workshop, p: Inputs<S>): void;
}
/** Complete parameters, not a preset name, travel with the authenticated recipe. */
type Recipe = PreparedAsset & { readonly parameters: GalleryValues };
interface Piece {
  readonly operation: ReturnType<typeof key>;
  readonly output: ReturnType<typeof key>;
  readonly parse: (input: unknown, complete?: boolean) => GalleryValues;
  readonly plan: (params: GalleryValues, preview?: boolean, layered?: boolean) => Workshop;
  readonly wall: boolean;
  readonly mass: number;
}
/** @param item - Registry metadata. @param record - Externally restored recipe.
 * @returns Exact admitted parameters without supplying defaults to replay. */
function unpack(item: Piece, record: PreparedAsset): Recipe {
  if (
    record.provider !== item.operation ||
    record.outputType !== item.output ||
    record.recipeVersion !== 1 ||
    !("parameters" in record)
  ) {
    throw new ContractFault("InvalidAsset", "/furniture", "Wrong furniture operation");
  }
  return { ...record, parameters: item.parse(record.parameters, true) };
}
/** Preparation stays analytical and cheap. Every build checks the pins and
 * recomputes the logical inventory before allocating a single vertex buffer. */
/** Private-only trace of this successful transient Gallery construction. */
type GalleryMotion = (
  manifest: MechanismManifest | undefined,
  links: readonly GalleryMotionParent[],
) => void;

class FurnitureOperation implements Provider<GalleryValues, Recipe, BuiltAsset> {
  /** @param item - Admitted blueprint. @param pin - Installed immutable pack. */
  constructor(
    private readonly item: Piece,
    private readonly pin: PackPin,
    private readonly captureMotion?: GalleryMotion,
    private readonly captureTier?: (tier: Tier) => void,
  ) {}
  /** @param input - Sparse request. @param control - Host lease and cancellation. */
  async prepare(
    input: ProviderInput<GalleryValues>,
    control: ProviderControl,
  ): Promise<ProviderResult<Recipe>> {
    control.signal.throwIfAborted();
    const { operation, output, parse, plan, wall, mass } = this.item;
    if (input.outputType !== undefined && input.outputType !== output)
      return { kind: "Unknown", reason: "Unsupported" };
    if (input.budget.work < 2 || input.budget.bytes < 1200000 || input.budget.triangles < 9000)
      return { kind: "Unknown", reason: "BudgetExceeded" };
    const parameters = parse(input.params);
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: output,
      parameters,
      recipeVersion: 1,
      packageDigest: this.pin.digest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      construction: plan(
        parameters,
        this.captureMotion !== undefined,
        this.captureMotion !== undefined,
      ).declare(wall, mass),
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param request - Pinned prepared state, LOD and budget. @param control - Cancellation.
   * @returns Transferable geometry, or an explicit refusal instead of a silent downgrade. */
  async build(
    request: BuildRequest<Recipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { level, budget } = request;
    if (level !== 0 && level !== 1 && level !== 2)
      return { kind: "Unknown", reason: "Unsupported" };
    const { digest, ...record } = unpack(this.item, validatePreparedAsset(request.prepared));
    const work = this.item.plan(
        record.parameters,
        this.captureMotion !== undefined,
        this.captureMotion !== undefined,
      ),
      inventory = work.declare(this.item.wall, this.item.mass);
    if (
      record.packageDigest !== this.pin.digest ||
      (await hashAssetRecipe(record)) !== digest ||
      canonicalJson(record.construction) !== canonicalJson(inventory)
    )
      throw new ContractFault("InvalidAsset", "/furniture", "Wrong furniture inventory");
    const lease = inventory.lods[level];
    if (
      !lease ||
      budget.work < 3 ||
      budget.bytes < lease.maxBytes ||
      budget.triangles < lease.maxTriangles
    )
      return { kind: "Unknown", reason: "BudgetExceeded" };
    this.captureMotion?.(work.mechanisms(level), work.parents(level));
    // Do not infer an editor request from LOD or a material. Native links
    // have no observer, so even an unsolicited tier cannot alter signed stock.
    const tier =
      this.captureTier && level === 0 && request.geometryQuality
        ? work.inspectionTier(request.geometryQuality, lease.maxTriangles)
        : "standard";
    this.captureTier?.(tier);
    return {
      kind: "Witness",
      value: {
        schemaVersion: 1,
        recipe: digest,
        level,
        geometry: work.render(level, control.signal, tier),
      },
    };
  }
}
/** @param builder - One item-specific class. @param descriptor - Gallery metadata
 * and sparse demonstrations. @returns Versioned SDK installation and a Gallery
 * card; the two paths share recipe validation, geometry and optical semantics. */
export function register<S extends Dials>(
  builder: FurnitureBuilder<S>,
  descriptor: {
    id: string;
    name: string;
    category: string;
    description: string;
    mass: number;
    wall?: boolean;
    /** Preview checked motion for item classes with certified real joinery. */
    galleryMotion?: boolean;
    examples: readonly (readonly [string, string, Partial<Inputs<S>>])[];
  },
) {
  const { id, name, category, description, examples, mass, wall = false } = descriptor;
  const operation = key("make." + id),
    output = key("kind." + id);
  const entries = Object.entries(builder.controls);
  const fields = entries.map(([k, v]) => v.field(k));
  const defaults = Object.fromEntries(entries.map(([k, v]) => [k, v.initial]));
  function parse(input: unknown, complete = false): Inputs<S> {
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).some((k) => !Object.hasOwn(builder.controls, k))
    ) {
      throw new ContractFault("InvalidAsset", "/furniture", "Unknown furniture control");
    }
    try {
      return checkedGalleryValues(
        { fields },
        complete ? input : { ...defaults, ...input },
      ) as Inputs<S>;
    } catch {
      throw new ContractFault(
        "InvalidAsset",
        "/furniture/" + id,
        "Out-of-range or missing parameter",
      );
    }
  }
  const piece: Piece = {
    operation,
    output,
    parse,
    wall,
    mass,
    plan(params, preview, layered) {
      const p = parse(params, true),
        work = new Workshop(p as Studio, preview, layered);
      builder.compose(work, p);
      return work;
    },
  };
  const constructLink = (
    pin: PackPin,
    captureMotion?: GalleryMotion,
    captureTier?: (tier: Tier) => void,
  ) =>
    linkAssetProvider({
      pin,
      id: operation,
      params: parse,
      prepared: (record) => unpack(piece, record),
      create: () => new FurnitureOperation(piece, pin, captureMotion, captureTier),
    });
  const link = (pin: PackPin) => constructLink(pin);
  const symbols: SymbolDefinition[] = [
    { id: output, kind: "type", label: name },
    { id: operation, kind: "provider", label: "Construct " + name, outputs: [output] },
  ];
  const detail: GalleryField = {
    key: "lod",
    label: "Geometry detail",
    kind: "select",
    group: "Representation",
    options: ["near", "mid", "far"].map((value) => ({ value, label: value })),
  };
  function card(manifest: { namespace: string; version: string }): GalleryBuilder {
    return {
      id,
      name,
      description,
      category,
      tags: ["furniture", category.toLowerCase(), ...id.split("-")],
      fields: [detail, ...fields],
      presets: examples.map(([name, description, sample]) => ({
        name,
        description,
        values: { ...parse(sample), lod: "near" },
      })),
      geometryQuality: true,
      build: (values) => inspect(values),
      buildGeometry: (values, context) => inspect(values, context.geometryQuality),
    };
    async function inspect({ lod, ...raw }: GalleryValues, requested: Tier = "standard") {
      if (lod !== "near" && lod !== "mid" && lod !== "far") throw Error("Unknown LOD");
      const level: Lod = lod === "near" ? 0 : lod === "mid" ? 1 : 2;
      const params = parse(raw, true);
      const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
      let mechanisms: MechanismManifest | undefined;
      let motionParents: readonly GalleryMotionParent[] = [];
      let effective = requested;
      const refine = level === 0 && requested !== "standard";
      const model = await buildGalleryProvider(
        manifest,
        (pin) =>
          constructLink(
            pin,
            descriptor.galleryMotion
              ? (built, links) => {
                  mechanisms = built;
                  motionParents = links;
                }
              : undefined,
            refine
              ? (tier) => {
                  effective = tier;
                }
              : undefined,
          ),
        params,
        level,
        0,
        palette(params as Studio, level),
        undefined,
        undefined,
        undefined,
        refine ? requested : undefined,
      );
      const result =
        mechanisms === undefined
          ? model
          : { ...model, mechanisms, ...(motionParents.length && { motionParents }) };
      return requested === effective
        ? result
        : { ...result, facts: { ...result.facts, "Geometry (budget limit)": effective } };
    }
  }
  /** @param edits - Sparse physical dials, admitted by the same strict
   * schema as the pinned Gallery provider. @param level - Resident mesh.
   * @returns A synchronous native survey for a host that owns its own
   * catalog lock. One workshop determines both the contacts and the draw;
   * never reparse Gallery labels or reconstruct a proxy from a thumbnail. */
  function buildNative(edits: GalleryValues, level: 1 | 2) {
    const params = parse(edits);
    const work = piece.plan(params);
    return {
      construction: work.declare(wall, mass),
      geometry: work.render(level, new AbortController().signal),
      palette: palette(params as Studio, level),
    };
  }
  const interaction = defineRigidFixtureProvider({
    provider: operation,
    outputType: output,
    path: "/furniture",
    parse,
    plan(parameters) {
      if (!descriptor.galleryMotion)
        throw new ContractFault("InvalidAsset", "/furniture", "No installed interactive joinery");
      const work = piece.plan(parameters, true);
      const construction = work.declare(wall, mass, true);
      const mechanisms = work.mechanisms(0);
      if (!mechanisms) throw new ContractFault("InvalidAsset", "/furniture", "No moving joinery");
      return {
        construction,
        mechanisms,
        materialize: (signal) => ({
          geometry: work.render(0, signal),
          palette: palette(parameters as Studio, 0),
        }),
      };
    },
  });

  return {
    id,
    link,
    symbols,
    card,
    /** @param edits - Admitted item parameters. @param level - Geometry detail.
     * @returns The same intrinsic swatches used by the Gallery path. */
    finishes: (edits: GalleryValues, level: Lod) => palette(parse(edits) as Studio, level),
    buildNative,
    ...interaction,
  };
}
