import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  validateBuiltAsset,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  AssetOperation,
  BuiltAsset,
  BuildRequest,
  InstalledProvider,
  PreparedAsset,
  ProviderControl,
  ProviderData,
  ProviderInput,
  ProviderResult,
} from "@scenurgy/asset-sdk";
import { canonicalJson, ContractFault, freezeData, parseSymbol } from "@scenurgy/contracts";
import type { Catalog, CatalogScope, QualifiedSymbol, SymbolDefinition } from "@scenurgy/contracts";

/** Current availability of an authorized provider declaration. */
export interface ProviderOffer {
  /** Immutable discovery metadata, available even if the runtime is cold. */ readonly symbol: SymbolDefinition;
  /** Linked means code is installed under the exact pin in this realm. */ readonly availability:
    | "Linked"
    | "Unlinked";
}

/** Operation bound to its exact active output and the pinned manifest, not self-reported code. */
interface ResolvedAssetOperation extends AssetOperation {
  readonly provider: QualifiedSymbol;
  readonly outputType: QualifiedSymbol;
  readonly planReads: readonly string[];
}

const noPlanReads: readonly string[] = Object.freeze([]);

/** The installed catalog has no producer for the requested operation in the current setting. */
export class NoProvider extends Error {
  /** @param type - Requested semantic type as supplied to discovery. */
  public constructor(public readonly type: string) {
    super("No eligible provider for the requested type");
    this.name = "NoProvider";
  }
}

/**
 * Immutable runtime registry for a catalog lock. Resolving metadata never
 * invokes a linked class. A builder is opened only for a specific compatible
 * choice selected by the caller's coordinator.
 */
export class AssetRegistry {
  private readonly installed: ReadonlyMap<string, InstalledProvider>;

  /** @param catalog - Exact immutable lock. @param links - Trusted composition-root operations for this realm. */
  public constructor(
    private readonly catalog: Catalog,
    links: readonly InstalledProvider[],
  ) {
    if (links.length > 4096)
      throw new ContractFault(
        "BudgetExceeded",
        "/providers",
        "Provider registry capacity exceeded",
      );
    const installed = new Map<string, InstalledProvider>();
    for (const link of links) {
      const namespace = link.pin.namespace;
      const id = parseSymbol(link.id, "/providers/id");
      if (!id.startsWith(namespace + ":") || installed.has(id))
        throw new ContractFault(
          "InvalidAsset",
          "/providers",
          "Duplicate provider or package namespace mismatch",
        );
      const pinned = catalog.packPin(namespace);
      if (pinned?.digest !== link.pin.digest || pinned.version !== link.pin.version)
        throw new ContractFault(
          "PackageUnavailable",
          "/providers/pin",
          "Exact provider manifest pin unavailable",
        );
      installed.set(id, link);
    }
    this.installed = installed;
  }

  /** @param type - Requested semantic type. @param scope - Authorized setting. @returns Ordered metadata and installation status. */
  public discover(type: string, scope: CatalogScope): readonly ProviderOffer[] {
    return Object.freeze(
      this.catalog.providersForType(type, scope).map((symbol) =>
        Object.freeze({
          symbol,
          availability: this.installed.has(symbol.id) ? "Linked" : "Unlinked",
        }),
      ),
    );
  }

  /**
   * @param type - Selected concrete output. A broader type or alias is accepted when exactly
   * one output of this provider meets it in the current setting.
   * @param provider - Explicit selected provider from the coordinator's plan.
   * @param scope - Authorized setting for selection.
   * @returns Pinned validating operation ready to run on the compute side.
   */
  public open(type: string, provider: string, scope: CatalogScope): ResolvedAssetOperation {
    const selected = this.catalog.resolve(provider, "provider", scope, "/provider");
    const required = this.catalog.resolve(type, "type", scope, "/type").id;
    const outputs: string[] = [];
    for (const row of this.catalog.providerOutputsForType(required, scope))
      if (row.provider.id === selected.id) outputs.push(row.type);
    if (!outputs.length) throw new NoProvider(type);
    // An exact output pin takes precedence over any of its descendant outputs. A broad
    // requirement with several matches goes back to selection, independent of manifest order.
    const candidate = outputs.includes(required)
      ? required
      : outputs.length === 1
        ? outputs[0]
        : undefined;
    if (!candidate)
      throw new ContractFault(
        "InvalidRequirement",
        "/provider/outputType",
        "Select a concrete provider output",
      );
    const output = parseSymbol(candidate, "/provider/outputType");
    const requiresOutput = (selected.outputs?.length ?? 0) > 1;
    const linked = this.installed.get(selected.id);
    if (linked === undefined)
      throw new ContractFault(
        "PackageUnavailable",
        "/provider",
        "Provider code is unavailable at its pinned manifest",
      );
    const operation = linked.open();
    const plan = operation.plan?.bind(operation);
    const catalog = this.catalog.lock;
    return Object.freeze({
      provider: linked.id,
      outputType: output,
      planReads: selected.planReads ?? noPlanReads,
      ...(plan === undefined
        ? {}
        : {
            plan: async (input: ProviderInput<ProviderData>, control: ProviderControl) => {
              return await observeOperation("asset.provider.plan", control, async () => {
                control.signal.throwIfAborted();
                const captured = prepareInput(input, catalog, output);
                return captureData(await plan(captured, control));
              });
            },
          }),
      prepare: (input: ProviderInput<ProviderData>, control: ProviderControl) =>
        observeOperation("asset.provider.prepare", control, async () => {
          control.signal.throwIfAborted();
          const captured = prepareInput(input, catalog, output);
          const result = await operation.prepare(captured, control);
          const candidate = captureData(result, result.kind === "Witness");
          control.signal.throwIfAborted();
          if (candidate.kind === "Witness") {
            if (candidate.value.dependencyFingerprint !== captured.dependencyFingerprint)
              throw new ContractFault(
                "InvalidAsset",
                "/dependencyFingerprint",
                "Prepared recipe uses other dependencies",
              );
            await verifyRecipe(candidate.value, linked, catalog, output, requiresOutput, control);
          }
          return candidate;
        }),
      build: (
        input: BuildRequest<PreparedAsset>,
        control: ProviderControl,
      ): Promise<ProviderResult<BuiltAsset>> =>
        observeOperation("asset.provider.build", control, async () => {
          control.signal.throwIfAborted();
          const captured = captureData(input, true);
          validateBudget(captured.budget);
          await verifyRecipe(captured.prepared, linked, catalog, output, requiresOutput, control);
          const candidate = await operation.build(captured, control);
          control.signal.throwIfAborted();
          if (candidate.kind !== "Witness") return captureData(candidate);
          if (candidate.value.level !== captured.level)
            throw new ContractFault(
              "InvalidAsset",
              "/level",
              "Provider returned a different materialization level",
            );
          validateBuiltAsset(captured.prepared, candidate.value, {
            maxBytes: captured.budget.bytes,
            maxTriangles: captured.budget.triangles,
            ...(control.observe === undefined ? {} : { observe: control.observe }),
          });
          return candidate; // The buffer owner transfers these arrays without cloning.
        }),
    });
  }
}

/**
 * @param name - Stable worker operation name.
 * @param control - Explicit provider cancellation and trace context.
 * @param run - Actual trusted provider invocation wrapped by validation.
 * @returns Classified provider result, or the original validation/cancellation failure.
 */
async function observeOperation<Value>(
  name: string,
  control: ProviderControl,
  run: () => Promise<ProviderResult<Value>>,
): Promise<ProviderResult<Value>> {
  let span: ReturnType<NonNullable<ProviderControl["observe"]>> | undefined;
  try {
    span = control.observe?.(name);
  } catch {
    /* Collection failure must leave provider behavior reproducible. */
  }
  let outcome: "ok" | "error" = "error";
  let reason = "InternalError";
  try {
    const result = await run();
    control.signal.throwIfAborted();
    if (
      !["Witness", "NeedsDependencies", "ProvenCut", "RejectedAssignment", "Unknown"].includes(
        result.kind,
      )
    )
      throw new ContractFault("InvalidAsset", "/result", "Unsupported provider result");
    outcome = "ok";
    reason = result.kind;
    return result;
  } catch (error) {
    if (error instanceof ContractFault) reason = error.code;
    throw error;
  } finally {
    try {
      span?.finish(
        control.signal.aborted ? "cancelled" : outcome,
        control.signal.aborted ? "Cancelled" : reason,
      );
    } catch {
      /* Preserve the original outcome even when export fails. */
    }
  }
}

/** @param value - Data-only boundary value. @param recipe - Only a preparation witness or a build carrying an existing recipe. @returns Detached recursively immutable snapshot. */
function captureData<T>(value: T, recipe = false): T {
  if (recipe) canonicalAssetRecipe(value);
  else canonicalJson(value); // Reject functions, exotic objects and oversized values before cloning.
  return freezeData(structuredClone(value));
}

/** @param budget - Host-allocated job limits. @throws Classified budget failure for malformed controls. */
function validateBudget(budget: ProviderInput<ProviderData>["budget"]): void {
  if (
    ![budget.bytes, budget.triangles, budget.work].every(
      (value) => Number.isSafeInteger(value) && value >= 0,
    )
  )
    throw new ContractFault("BudgetExceeded", "/budget", "Invalid provider work envelope");
}

/** @param input - Proposed preparation input. @param catalog - Exact eligible lock.
 * @param output - Independently selected concrete output. @returns Immutable scoped inputs. */
function prepareInput(
  input: ProviderInput<ProviderData>,
  catalog: string,
  output: QualifiedSymbol,
): ProviderInput<ProviderData> {
  const captured = captureData(input);
  if (captured.catalog !== catalog)
    throw new ContractFault(
      "PackageUnavailable",
      "/catalog",
      "Provider input uses another catalog lock",
    );
  if (captured.outputType !== undefined && captured.outputType !== output)
    throw new ContractFault(
      "InvalidRequirement",
      "/outputType",
      "Input differs from selected provider output",
    );
  validateBudget(captured.budget);
  return Object.freeze({ ...captured, outputType: output });
}

/**
 * @param recipe - Detached prepared result or durable recipe to rematerialize.
 * @param link - Exact trusted registration that owns the recipe.
 * @param catalog - Current selected metadata lock.
 * @param output - Concrete output selected at this registry entry, also on cold build.
 * @param requiresOutput - A provider with several declared outputs must disambiguate them inside its digest.
 * @param control - Cancellation and tracing shared with the provider job.
 */
async function verifyRecipe(
  recipe: PreparedAsset,
  link: InstalledProvider,
  catalog: string,
  output: QualifiedSymbol,
  requiresOutput: boolean,
  control: ProviderControl,
): Promise<void> {
  if (
    recipe.provider !== link.id ||
    recipe.packageDigest !== link.pin.digest ||
    recipe.catalog !== catalog
  )
    throw new ContractFault(
      "PackageUnavailable",
      "/recipe",
      "Recipe does not belong to the pinned provider and catalog",
    );
  // Single-output historical recipes derive their output from the exact pinned declaration.
  // A multi-output recipe without this discriminator cannot independently identify a physical branch.
  if (recipe.outputType !== undefined ? recipe.outputType !== output : requiresOutput)
    throw new ContractFault(
      "InvalidAsset",
      "/recipe/outputType",
      "Recipe differs from selected provider output",
    );
  validatePreparedAsset(recipe, control.observe === undefined ? {} : { observe: control.observe });
  const { digest, ...complete } = recipe;
  if ((await hashAssetRecipe(complete)) !== digest)
    throw new ContractFault("InvalidAsset", "/recipe/digest", "Prepared recipe digest mismatch");
  control.signal.throwIfAborted();
}
