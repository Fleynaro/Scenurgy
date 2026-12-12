import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type PreparedAsset,
  type ProviderControl,
  type ProviderResult,
  type BuiltAsset,
  type Provider,
  type InstalledProvider,
} from "@scenurgy/asset-sdk";
import { ContractFault, type PackPin } from "@scenurgy/contracts";
import { palaceKinds, palaceProvider, palaceType, type PalaceProp } from "./identity";
import type { Controls } from "./model";
import { models } from "./models";

/** Pack pin and complete control assignment make old saves independent of
 * later editor defaults. The object kind is the provider, not a style knob. */
interface Recipe extends PreparedAsset {
  readonly settings: Controls;
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;
const unsupported = { kind: "Unknown", reason: "Unsupported" } as const;
/** Keep instrumentation out of recipe identity. An interrupted build must
 * not pass the final fence even after a successful asynchronous hash. */
async function run<T>(
  name: string,
  control: ProviderControl,
  action: () => Promise<ProviderResult<T>>,
) {
  let outcome: ProviderResult<T> | undefined, span;
  try {
    span = control.observe?.(name);
  } catch {
    /* Observation is optional. */
  }
  try {
    control.signal.throwIfAborted();
    outcome = await action();
    control.signal.throwIfAborted();
    return outcome;
  } finally {
    try {
      span?.finish(
        control.signal.aborted ? "cancelled" : outcome ? "ok" : "error",
        outcome?.kind === "Unknown" ? outcome.reason : outcome?.kind,
      );
    } catch {
      /* A diagnostic sink must not replace the operation result. */
    }
  }
}
/** @param pin - Verified installed edition. @param kind - One installed asset operation.
 * @returns An independently callable provider with its own assignment schema. */
export function linkPalaceProp(pin: PackPin, kind: PalaceProp): InstalledProvider {
  const model = models[kind],
    provider = palaceProvider(kind),
    outputType = palaceType(kind);
  return linkAssetProvider({
    pin,
    id: provider,
    params: (raw) => model.settings(raw, true),
    prepared(raw): Recipe {
      const checked = validatePreparedAsset(raw);
      if (!("settings" in checked))
        throw new ContractFault("InvalidAsset", "/palace/settings", "Missing prop controls");
      return { ...checked, settings: model.settings(checked.settings) };
    },
    create(): Provider<Controls, Recipe, BuiltAsset> {
      return {
        prepare(input, control) {
          return run<Recipe>("star-wars.palace.prepare", control, async () => {
            if (input.outputType !== undefined && input.outputType !== outputType)
              return unsupported;
            if (input.budget.work < 1 || input.budget.bytes < 1024) return exhausted;
            const settings = input.params;
            const value = await sealAssetRecipe({
              provider,
              outputType,
              settings,
              recipeVersion: 1,
              packageDigest: pin.digest,
              catalog: input.catalog,
              dependencyFingerprint: input.dependencyFingerprint,
              construction: model.design(settings).describe(),
            });
            if (
              new TextEncoder().encode(canonicalAssetRecipe(value)).byteLength > input.budget.bytes
            )
              return exhausted;
            return { kind: "Witness", value };
          });
        },
        build(input, control) {
          return run<BuiltAsset>("star-wars.palace.build", control, async () => {
            const { budget, level, prepared } = input;
            if (level !== 0 && level !== 1 && level !== 2) return unsupported;
            const { digest, ...recipe } = prepared;
            const cap = recipe.construction.lods[level];
            if (
              !cap ||
              budget.work < 1 ||
              cap.maxBytes > budget.bytes ||
              cap.maxTriangles > budget.triangles
            )
              return exhausted;
            const stock = model.design(recipe.settings);
            if (
              recipe.provider !== provider ||
              recipe.outputType !== outputType ||
              recipe.recipeVersion !== 1 ||
              recipe.packageDigest !== pin.digest ||
              (await hashAssetRecipe(recipe)) !== digest ||
              canonicalAssetRecipe(recipe.construction) !== canonicalAssetRecipe(stock.describe())
            ) {
              throw new ContractFault(
                "InvalidAsset",
                "/palace/recipe",
                "Mismatched palace recipe or physical construction",
              );
            }
            return {
              kind: "Witness",
              value: {
                schemaVersion: 1,
                recipe: digest,
                level,
                geometry: stock.build(level, control.signal),
              },
            };
          });
        },
      };
    },
  });
}
/** @param pin - Installed pin for all six distinct operations. */
export function linkPalaceProps(pin: PackPin): InstalledProvider[] {
  return palaceKinds.map((kind) => linkPalaceProp(pin, kind));
}
