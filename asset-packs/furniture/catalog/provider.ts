import {
  canonicalAssetRecipe,
  checkedGalleryValues,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  validateBuiltAsset,
  type AssetRecipeRecord,
  type BuildRequest,
  type BuiltAsset,
  type GalleryBuilder,
  type GalleryField,
  type GalleryValues,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { validateMechanismManifest } from "@scenurgy/asset-sdk/mechanisms";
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
type InteractiveRecipe = Recipe & {
  readonly mechanisms: MechanismManifest;
  readonly outputType: NonNullable<PreparedAsset["outputType"]>;
};
interface InteractionPin {
  readonly catalog: string;
  readonly packageDigest: string;
}
interface Piece {
  readonly operation: ReturnType<typeof key>;
  readonly output: ReturnType<typeof key>;
  readonly parse: (input: unknown, complete?: boolean) => GalleryValues;
  readonly plan: (params: GalleryValues, preview?: boolean) => Workshop;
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
type GalleryMotion = (manifest: MechanismManifest | undefined) => void;

class FurnitureOperation implements Provider<GalleryValues, Recipe, BuiltAsset> {
  /** @param item - Admitted blueprint. @param pin - Installed immutable pack. */
  constructor(
    private readonly item: Piece,
    private readonly pin: PackPin,
    private readonly captureMotion?: GalleryMotion,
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
      construction: plan(parameters, this.captureMotion !== undefined).declare(wall, mass),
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
    const work = this.item.plan(record.parameters, this.captureMotion !== undefined),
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
    this.captureMotion?.(work.mechanisms(level));
    return {
      kind: "Witness",
      value: {
        schemaVersion: 1,
        recipe: digest,
        level,
        geometry: work.render(level, control.signal),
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
    plan(params, preview) {
      const p = parse(params, true),
        work = new Workshop(p as Studio, preview);
      builder.compose(work, p);
      return work;
    },
  };
  const constructLink = (pin: PackPin, captureMotion?: GalleryMotion) =>
    linkAssetProvider({
      pin,
      id: operation,
      params: parse,
      prepared: (record) => unpack(piece, record),
      create: () => new FurnitureOperation(piece, pin, captureMotion),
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
      async build({ lod, ...raw }) {
        const level: Lod =
          lod === "near"
            ? 0
            : lod === "mid"
              ? 1
              : lod === "far"
                ? 2
                : (() => {
                    throw Error("Unknown LOD");
                  })();
        const params = parse(raw, true);
        const { buildGalleryProvider } = await import("@scenurgy/asset-sdk/gallery-provider");
        let mechanisms: MechanismManifest | undefined;
        const model = await buildGalleryProvider(
          manifest,
          descriptor.galleryMotion
            ? (pin) =>
                constructLink(pin, (built) => {
                  mechanisms = built;
                })
            : link,
          params,
          level,
          0,
          palette(params as Studio, level),
        );
        return mechanisms === undefined ? model : { ...model, mechanisms };
      },
    };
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
  function interactionInventory(
    pin: InteractionPin,
    parameters: GalleryValues,
    dependencyFingerprint: string,
  ) {
    if (!descriptor.galleryMotion)
      throw new ContractFault("InvalidAsset", "/furniture", "No installed interactive joinery");
    const work = piece.plan(parameters, true);
    const construction = work.declare(wall, mass, true);
    const mechanisms = work.mechanisms(0);
    validateMechanismManifest(mechanisms, new Set(construction.parts.map((part) => part.id)));
    return {
      work,
      data: {
        ...pin,
        provider: operation,
        outputType: output,
        recipeVersion: 2,
        dependencyFingerprint,
        construction,
        mechanisms,
        parameters,
      },
    };
  }
  /** This explicit edition is separate from Gallery and all signed v1 links.
   * Recipe v2 reserves the post-build tray and records exact composed ownership. */
  async function prepareInteraction(
    pin: InteractionPin,
    edits: GalleryValues,
    dependencyFingerprint: string,
    signal: AbortSignal,
  ): Promise<InteractiveRecipe> {
    signal.throwIfAborted();
    const { data } = interactionInventory(pin, parse(edits), dependencyFingerprint);
    const recipe = await sealAssetRecipe(data);
    validatePreparedAsset(recipe);
    signal.throwIfAborted();
    return recipe;
  }
  function verifyInteraction(pin: InteractionPin, supplied: AssetRecipeRecord) {
    const { digest, ...recipe } = validatePreparedAsset(supplied);
    if (!("parameters" in recipe))
      throw new ContractFault("InvalidAsset", "/furniture", "Missing interactive parameters");
    const parameters = parse(recipe.parameters, true);
    const expected = interactionInventory(pin, parameters, recipe.dependencyFingerprint);
    if (canonicalAssetRecipe(expected.data) !== canonicalAssetRecipe(recipe))
      throw new ContractFault("InvalidAsset", "/furniture", "Wrong interactive recipe");
    return { ...expected, digest };
  }
  /** Replay exact admitted parameters, never a viewer slider or preset title. */
  async function buildInteraction(
    pin: InteractionPin,
    supplied: AssetRecipeRecord,
    signal: AbortSignal,
  ) {
    signal.throwIfAborted();
    const { work, data, digest } = verifyInteraction(pin, supplied);
    if ((await hashAssetRecipe(data)) !== digest)
      throw new ContractFault("InvalidAsset", "/furniture", "Interactive recipe digest mismatch");
    signal.throwIfAborted();
    const built: BuiltAsset = {
      schemaVersion: 1,
      recipe: digest,
      level: 0,
      geometry: work.render(0, signal),
    };
    const prepared = { ...data, digest };
    validateBuiltAsset(prepared, built);
    return { prepared, built, palette: palette(data.parameters as Studio, 0) };
  }
  // InstalledWorldMechanisms has already checked the recipe envelope digest.
  // Re-derive the analytical joints and inventory without allocating geometry.
  const interactionProfile = (pin: InteractionPin, record: AssetRecipeRecord) =>
    verifyInteraction(pin, record).data.mechanisms;

  return {
    id,
    link,
    symbols,
    card,
    buildNative,
    prepareInteraction,
    interactionParameters: (input: unknown) => parse(input, true),
    buildInteraction,
    interactionProfile,
  };
}
