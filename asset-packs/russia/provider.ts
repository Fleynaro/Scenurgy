import {
  linkAssetProvider,
  sealAssetRecipe,
  validatePreparedAsset,
  type Provider,
  type ProviderControl,
  type ProviderInput,
  type PreparedAsset,
  type ProviderResult,
  type BuiltAsset,
  type BuildRequest,
} from "@scenurgy/asset-sdk";
import { compileBuilding, type BuildingSurvey } from "@scenurgy/buildings-pack/architecture";
import { mesh } from "@scenurgy/buildings-pack/houses/mesh";
import type { Finish } from "@scenurgy/buildings-pack/houses/draft";
import { ContractFault, deriveSeedDigest, type PackPin } from "@scenurgy/contracts";
import { key, paint } from "./architecture";

/** Family-specific access is optional and must match the measured survey. */
export interface ShellFamily<P extends object> {
  /** Stable public operation ID. */ readonly id: string;
  /** Registered root type. */ readonly type: string;
  /** Human-readable catalog name. */ readonly label: string;
  /** Exhaustive set of constructed part and assembly types. */ readonly parts: readonly string[];
  /** Validate sparse or full assignments. */ readonly decode: (input: unknown) => P;
  /** Survey one detail level, never three complete geometry buffers. */
  readonly survey: (
    p: P,
    seed: number,
    level: number,
    interactive?: boolean,
    signal?: AbortSignal,
  ) => BuildingSurvey;
  /** Installed portal dimensions in metres. Absent for closed exterior recipes. */
  readonly access?: (
    p: P,
  ) =>
    | { readonly doorWidth: number; readonly wallThickness: number; readonly doorHeight: number }
    | undefined;
  /** Physical stock for each appearance. */ readonly substances: (p: P) => Record<Finish, string>;
  /** Optional unit optical loss; never depends on the rendering tier. */ readonly abandonment?: (
    p: P,
  ) => number;
}
/** Only complete resolved recipes can cross the worker boundary. */
interface Recipe<P> extends PreparedAsset {
  readonly parameters: P;
  readonly variation: number;
}
const exhausted = { kind: "Unknown", reason: "BudgetExceeded" } as const;
/** SDK lifecycle shared by regional housing assemblies. The provider owns no
 * mutable World data. Scope, geometry and semantic budgets fail independently. */
export abstract class ShellBuilder<P extends object> implements Provider<P, Recipe<P>, BuiltAsset> {
  constructor(
    private readonly digest: string,
    private readonly family: ShellFamily<P>,
  ) {}
  /** Prepare three measured schedules, one stable contact inventory and no meshes. */
  async prepare(
    input: ProviderInput<P>,
    control: ProviderControl,
  ): Promise<ProviderResult<Recipe<P>>> {
    const { signal } = control;
    signal.throwIfAborted();
    // Three levels each charge one survey of mass, frontages, returns and crown.
    if (input.budget.work < 12 || input.budget.bytes < 1 || input.budget.triangles < 1)
      return exhausted;
    const { family } = this,
      parameters = family.decode(input.params);
    const variation = Number.parseInt(
      (
        await deriveSeedDigest(input.seed, {
          feature: input.feature,
          providerVersion: key(family.id) + "@1",
          purpose: "condition",
          candidate: "surface",
        })
      ).slice(0, 8),
      16,
    );
    const stock = family.substances(parameters);
    const access = family.access?.(parameters);
    const construction = compileBuilding(
      family.type,
      {
        interior: !!access,
        doorWidth: access?.doorWidth ?? 0,
        wallThickness: access?.wallThickness ?? 0,
        ...(access && { doorHeight: access.doorHeight }),
        abandonment: family.abandonment?.(parameters) ?? 0,
      },
      stock,
      (level) => family.survey(parameters, variation, level, false, signal),
      { key, paint, glazing: (role) => stock[role] === "glass" },
    );
    if (
      construction.bounds.min.some((v, i) => v < (input.scope.min[i] ?? 0)) ||
      construction.bounds.max.some((v, i) => v > (input.scope.max[i] ?? 0))
    )
      return {
        kind: "RejectedAssignment",
        assignment: input.feature,
        reason: "Building including projections is outside the site",
      };
    // Never bypass the SDK's signed-record limit by losing individual windows.
    const { parts, slots, colliders, attachments, supports, lods } = construction;
    if (
      parts.length +
        slots.length +
        colliders.length +
        attachments.length +
        supports.length +
        lods.length >
      8192
    )
      return exhausted;
    try {
      const value = await sealAssetRecipe({
        provider: key(family.id),
        recipeVersion: 1,
        parameters,
        variation,
        construction,
        packageDigest: this.digest,
        catalog: input.catalog,
        dependencyFingerprint: input.dependencyFingerprint,
      });
      signal.throwIfAborted();
      validatePreparedAsset(value, control.observe ? { observe: control.observe } : {});
      return { kind: "Witness", value };
    } catch (error) {
      if (error instanceof ContractFault && error.code === "BudgetExceeded") return exhausted;
      throw error;
    }
  }
  /** Materialize the selected schedule only after checking trusted leases. */
  build(
    { prepared, level, budget }: BuildRequest<Recipe<P>>,
    control: ProviderControl,
  ): ProviderResult<BuiltAsset> {
    control.signal.throwIfAborted();
    const cap = prepared.construction.lods[level];
    if (!cap || !Number.isInteger(level)) return { kind: "Unknown", reason: "Unsupported" };
    if (budget.work < 4 || budget.bytes < cap.maxBytes || budget.triangles < cap.maxTriangles)
      return exhausted;
    const { d } = this.family.survey(
      prepared.parameters,
      prepared.variation,
      level,
      false,
      control.signal,
    );
    return {
      kind: "Witness",
      value: {
        schemaVersion: 1,
        level,
        recipe: prepared.digest,
        geometry: mesh(d, control.signal),
      },
    };
  }
}

/** Register an explicit edition, validating even restored data rather than
 * accepting a partially filled historical recipe as a fresh sparse request. */
export function linkShell<P extends object>(
  pin: PackPin,
  family: ShellFamily<P>,
  create: () => ShellBuilder<P>,
) {
  if (pin.namespace !== "russia" || (pin.version !== "1.0.0" && pin.version !== "1.1.0"))
    throw RangeError("Unknown regional housing edition");
  const id = key(family.id);
  // An old pin cannot advertise a port or stock outside its signed vocabulary.
  const decode = (raw: unknown) => {
    const p = family.decode(raw);
    if (pin.version === "1.0.0" && family.access?.(p))
      throw new ContractFault("InvalidAsset", "/russia/interior", "Interiors require Russia 1.1");
    return p;
  };
  return linkAssetProvider<P, Recipe<P>, BuiltAsset, never>({
    pin,
    id,
    params: decode,
    create,
    prepared(record) {
      if (
        record.provider !== id ||
        record.recipeVersion !== 1 ||
        !("variation" in record) ||
        typeof record.variation !== "number" ||
        !Number.isInteger(record.variation) ||
        record.variation < 0 ||
        record.variation > 0xffffffff ||
        !("parameters" in record) ||
        !record.parameters ||
        typeof record.parameters !== "object"
      )
        throw new ContractFault("InvalidAsset", "/russia/recipe", "Invalid housing recipe");
      const parameters = decode(record.parameters);
      if (Object.keys(parameters).length !== Object.keys(record.parameters).length)
        throw new ContractFault("InvalidAsset", "/russia/recipe", "Missing construction fields");
      return { ...record, parameters, variation: record.variation };
    },
  });
}
