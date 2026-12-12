import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type BuildRequest,
  type BuiltAsset,
  type PreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin } from "@scenurgy/contracts";
import { settings, type ConsoleControls } from "./controls";
import { design } from "./design";
import { consoleProvider, consoleType } from "./identity";

/** Exact, fully specified design retained alongside the physical construction. */
interface Recipe extends PreparedAsset {
  readonly settings: ConsoleControls;
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;
const unsupported = { kind: "Unknown", reason: "Unsupported" } as const;
/** @param phase - Fixed telemetry operation name. @param control - Worker hooks.
 * @param execute - Isolated phase. @returns Outcome after both cancellation fences.
 * Disabled or faulty diagnostics must not alter the provider's result. */
async function traced<T>(
  phase: string,
  control: ProviderControl,
  execute: () => Promise<ProviderResult<T>>,
) {
  let span;
  try {
    span = control.observe?.(phase);
  } catch {
    /* Diagnostic failure only. */
  }
  let result: ProviderResult<T> | undefined;
  try {
    control.signal.throwIfAborted();
    result = await execute();
    control.signal.throwIfAborted();
    return result;
  } finally {
    try {
      span?.finish(
        control.signal.aborted ? "cancelled" : result ? "ok" : "error",
        result?.kind === "Unknown" ? result.reason : result?.kind,
      );
    } catch {
      /* Preserve the cancellation or original failure. */
    }
  }
}
/** Stateless operation, no dependency on the host level, actor or route. */
export class ConsoleBuilder implements Provider<ConsoleControls, Recipe, BuiltAsset> {
  /** @param pin - Exact edition selected by the catalog, never by editor values. */
  constructor(private readonly pin: PackPin) {}
  /** @param input - Bounded controls and catalog bindings. @param control - Worker fence.
   * @returns Sealed bill of material with no resident geometry. */
  prepare(input: ProviderInput<ConsoleControls>, control: ProviderControl) {
    return traced<Recipe>("star-wars.console.prepare", control, async () => {
      if (input.outputType !== undefined && input.outputType !== consoleType) return unsupported;
      if (input.budget.work < 1 || input.budget.bytes < 1024) return exhausted;
      const p = settings(input.params);
      const value = await sealAssetRecipe({
        provider: consoleProvider,
        outputType: consoleType,
        recipeVersion: 1,
        settings: p,
        packageDigest: this.pin.digest,
        catalog: input.catalog,
        dependencyFingerprint: input.dependencyFingerprint,
        construction: design(p).describe(),
      });
      if (new TextEncoder().encode(canonicalAssetRecipe(value)).length > input.budget.bytes)
        return exhausted;
      return { kind: "Witness", value };
    });
  }
  /** @param input - Exact prepared record and demand. @param control - Cancellation/trace hooks.
   * @returns One transferable representation; forged construction is never trusted,
   * even if the caller recomputed a self-consistent hash over the altered slots. */
  build(input: BuildRequest<Recipe>, control: ProviderControl) {
    return traced<BuiltAsset>("star-wars.console.build", control, async () => {
      const { level, budget, prepared } = input;
      if (level !== 0 && level !== 1 && level !== 2) return unsupported;
      const { digest, ...payload } = prepared;
      const cap = payload.construction.lods[level];
      if (
        !cap ||
        budget.work < 1 ||
        cap.maxTriangles > budget.triangles ||
        cap.maxBytes > budget.bytes
      )
        return exhausted;
      const stock = design(settings(payload.settings));
      if (
        payload.provider !== consoleProvider ||
        payload.outputType !== consoleType ||
        payload.packageDigest !== this.pin.digest ||
        payload.recipeVersion !== 1 ||
        (await hashAssetRecipe(payload)) !== digest ||
        canonicalAssetRecipe(payload.construction) !== canonicalAssetRecipe(stock.describe())
      )
        throw new ContractFault(
          "InvalidAsset",
          "/console/recipe",
          "Console recipe or construction mismatch",
        );
      return {
        kind: "Witness",
        value: {
          schemaVersion: 1,
          recipe: digest,
          level,
          geometry: stock.mesh(level, control.signal),
        },
      };
    });
  }
}
/** @param pin - Verified installed metadata. @returns Isolated typed codecs and class factory. */
export function linkConsole(pin: PackPin) {
  return linkAssetProvider({
    id: consoleProvider,
    pin,
    params: (raw) => settings(raw, true),
    prepared: (raw): Recipe => {
      const value = validatePreparedAsset(raw);
      if (!("settings" in value))
        throw new ContractFault("InvalidAsset", "/console/recipe", "Missing console controls");
      return { ...value, settings: settings(value.settings) };
    },
    create: () => new ConsoleBuilder(pin),
  });
}
