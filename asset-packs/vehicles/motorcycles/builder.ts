import {
  canonicalAssetRecipe,
  hashAssetRecipe,
  sealAssetRecipe,
  validatePreparedAsset,
} from "@scenurgy/asset-sdk";
import type {
  Provider,
  ProviderInput,
  ProviderControl,
  ProviderResult,
  PreparedAsset,
  BuildRequest,
  BuiltAsset,
} from "@scenurgy/asset-sdk";
import { ContractFault, deriveSeedDigest } from "@scenurgy/contracts";
import { PanelWriter } from "../fabrication/panels";
import type { Paint } from "./materials";
import {
  defaults,
  design,
  key,
  operation,
  parameters,
  type MotorcycleParameters,
} from "./parameters";
import { Bike } from "./assembly";
import { wheel } from "./wheels";
import { chassis } from "./chassis";
import { power } from "./power";
import { body } from "./body";
import { cockpit } from "./cockpit";
import { luggage } from "./luggage";
import { inventory, triangleLimit } from "./construction";

const type = key("Motorcycle");
/** @param p - Checked vehicle controls. @param serial - Cosmetic plate draw.
 * @returns A worker-only list of construction instructions. Each module
 * joins the same axle and saddle datums; no assembly reads a preset name. */
function compose(p: MotorcycleParameters, serial: number) {
  const t = new Bike(p, serial);
  for (const w of [t.d.front, t.d.rear, t.d.third]) if (w) wheel(t, w);
  chassis(t);
  power(t);
  body(t);
  cockpit(t);
  luggage(t);
  return t;
}
/** Fully pinned shape; no rendering handles or functions cross the boundary. */
export interface MotorcycleRecipe extends PreparedAsset {
  /** Explicit settings, including inactive options. */ readonly parameters: MotorcycleParameters & {
    readonly design: typeof design;
  };
  /** Unsigned cosmetic draw, not an ID. */ readonly serial: number;
}
/** @param record - Detached SDK payload. @returns A complete v1 motorcycle.
 * Reject even one omitted property rather than applying new defaults during replay. */
export function decodeMotorcycleRecipe(record: PreparedAsset): MotorcycleRecipe {
  if (
    record.provider !== operation ||
    record.outputType !== type ||
    record.recipeVersion !== 1 ||
    !("parameters" in record) ||
    !record.parameters ||
    typeof record.parameters !== "object" ||
    !Object.hasOwn(record.parameters, "design") ||
    !("design" in record.parameters) ||
    record.parameters.design !== design ||
    Object.keys(record.parameters).length !== Object.keys(defaults).length + 1 ||
    !("serial" in record) ||
    typeof record.serial !== "number" ||
    !Number.isSafeInteger(record.serial) ||
    record.serial < 0 ||
    record.serial > 0xffffffff
  )
    throw new ContractFault("InvalidAsset", "/motorcycles/recipe", "Incomplete motorcycle recipe");
  return {
    ...record,
    parameters: { ...parameters(record.parameters), design },
    serial: record.serial,
  };
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;

/** One stateless worker provider, instantiated by the installed edition.
 * No geometry in prepare; build verifies the complete construction again
 * before it spends the host's budget on any transferable data. */
export class MotorcycleBuilder
  implements Provider<MotorcycleParameters, MotorcycleRecipe, BuiltAsset>
{
  /** @param packageDigest - Host-approved catalog address. */
  constructor(private readonly packageDigest: string) {}
  /** @param input - Immutable request and resource limits.
   * @param control - Invocation cancellation. @returns A pinned candidate,
   * or an explicit non-witness for unsupported types or an insufficient lease. */
  async prepare(
    input: ProviderInput<MotorcycleParameters>,
    control: ProviderControl,
  ): Promise<ProviderResult<MotorcycleRecipe>> {
    control.signal.throwIfAborted();
    if (input.outputType !== undefined && input.outputType !== type)
      return { kind: "Unknown", reason: "Unsupported" };
    // Charge a minimum of eight logical work units: one layout pass,
    // up to three wheel assemblies and four principal body groups.
    // The stricter byte/triangle checks below use actual counted stock.
    if (input.budget.work < 8 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return exhausted;
    const p = parameters(input.params);
    // Never round the world seed through Number. Hash the full feature
    // address and read exactly 32 bits only after domain separation.
    const hash = await deriveSeedDigest(input.seed, {
      feature: input.feature,
      providerVersion: operation + "@1",
      purpose: "registrationPlate",
      candidate: "serial",
    });
    control.signal.throwIfAborted();
    const serial = Number.parseInt(hash.slice(0, 8), 16),
      construction = inventory(compose(p, serial));
    const value = await sealAssetRecipe({
      provider: operation,
      outputType: type,
      packageDigest: this.packageDigest,
      catalog: input.catalog,
      dependencyFingerprint: input.dependencyFingerprint,
      recipeVersion: 1,
      parameters: { ...p, design },
      serial,
      construction,
    });
    control.signal.throwIfAborted();
    return { kind: "Witness", value };
  }
  /** @param input - Pinned data and a single requested level.
   * @param control - Signal checked at hash and fabrication boundaries.
   * @returns Owned typed material batches or a classified rejection. */
  async build(
    input: BuildRequest<MotorcycleRecipe>,
    control: ProviderControl,
  ): Promise<ProviderResult<BuiltAsset>> {
    control.signal.throwIfAborted();
    const { budget, level } = input;
    if (!Number.isInteger(level) || level < 0 || level > 2)
      return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 8 || budget.bytes < 1 || budget.triangles < 1) return exhausted;
    const { digest, ...record } = decodeMotorcycleRecipe(validatePreparedAsset(input.prepared));
    const t = compose(record.parameters, record.serial);
    if (
      record.packageDigest !== this.packageDigest ||
      (await hashAssetRecipe(record)) !== digest ||
      canonicalAssetRecipe(inventory(t)) !== canonicalAssetRecipe(record.construction)
    )
      throw new ContractFault(
        "InvalidAsset",
        "/motorcycles/recipe",
        "Construction differs from the installed edition",
      );
    control.signal.throwIfAborted();
    const geometry = new PanelWriter<Paint>(level, input.geometryQuality).render(
      [t],
      control.signal,
      {
        ...budget,
        bytes: Math.min(budget.bytes, 84 * triangleLimit(level)),
        triangles: Math.min(budget.triangles, triangleLimit(level)),
      },
    );
    if (!geometry) return exhausted;
    return { kind: "Witness", value: { schemaVersion: 1, recipe: digest, level, geometry } };
  }
}
