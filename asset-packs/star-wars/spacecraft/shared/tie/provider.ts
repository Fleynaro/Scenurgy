import {
  linkAssetProvider,
  type BuildRequest,
  type BuiltAsset,
  type InstalledProvider,
  type PreparedAsset,
  type ProviderControl,
  type ProviderInput,
  type ProviderResult,
} from "@scenurgy/asset-sdk";
import type { PackPin } from "@scenurgy/contracts";
import { prepareExterior, decodeExterior, type ExteriorRecipe } from "../exterior";
import { construction, drawing, limits, instrumentLimits, type TieKit } from "./construction";
import type { TieParameters } from "./parameters";
import { fabricate } from "./drawing";

/** @param kit - A sealed module definition, never selected by a descriptive
 * preset name. @returns An SDK install function. Retain the design in every
 * detached recipe; a recipe for just a pod cannot become a whole fighter. */
export function linker<P extends TieParameters>(kit: TieKit<P>) {
  const edition = {
    provider: kit.provider,
    design: kit.design,
    path: "/tie",
    decode: kit.decode,
    construction: (p: P) => construction(kit, p),
    assemblyCount: 1,
    limits,
  };
  return (pin: PackPin): InstalledProvider =>
    linkAssetProvider({
      pin,
      id: kit.provider,
      params: kit.decode,
      prepared: (record: PreparedAsset) => decodeExterior(edition, record),
      create: () => ({
        prepare: (input: ProviderInput<P>, control: ProviderControl) =>
          prepareExterior(
            { ...edition, limits: instrumentLimits(kit, kit.decode(input.params)) },
            pin.digest,
            input,
            control,
          ),
        build: (
          { prepared, level, budget, geometryQuality }: BuildRequest<ExteriorRecipe<P>>,
          control: ProviderControl,
        ): ProviderResult<BuiltAsset> => {
          control.signal.throwIfAborted();
          const limit = instrumentLimits(kit, prepared.parameters)[level];
          if (!Number.isInteger(level) || !limit) return { kind: "Unknown", reason: "Unsupported" };
          if (
            budget.work < 2 ||
            budget.bytes < limit.maxBytes ||
            budget.triangles < limit.maxTriangles
          )
            return { kind: "Unknown", reason: "BudgetExceeded" };
          const p = prepared.parameters;
          // Preserve both cheaper cuts even when the device can afford a dense cockpit.
          const pieces = drawing(kit, p, level === 0 ? geometryQuality : undefined);
          const geometry = fabricate(p, level, pieces, control.signal);
          control.signal.throwIfAborted();
          return {
            kind: "Witness",
            value: { schemaVersion: 1, level, recipe: prepared.digest, geometry },
          };
        },
      }),
    });
}
