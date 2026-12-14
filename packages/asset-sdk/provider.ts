import type { DurableId, LocalId, QualifiedSymbol, WorldSeed } from "@scenurgy/contracts";
import type { OperationObservation } from "@scenurgy/telemetry";
import type { AssetBounds, AssetConstruction } from "./construction";
import type { BuiltAsset } from "./geometry";

/** Trusted worker execution rights and exact rejection fence. */
export interface ProviderJobToken {
  /** World containing the requested construction. */ readonly world: DurableId;
  /** Original timeline. A fork never inherits live execution handles. */ readonly timeline: DurableId;
  /** Whole-World base revision required at publication. */ readonly revision: number;
  /** Writer epoch captured before scheduling. */ readonly writerEpoch: number;
  /** Stable bounded attempt session ID. */ readonly session: DurableId;
  /** Branch whose assumptions allowed this job. */ readonly branch: LocalId;
  /** Scheduled operation identity unique within the attempt. */ readonly job: LocalId;
}

/** Only an active coordinator can allocate resource budgets and dependency inputs. */
export interface ProviderBudget {
  /** Maximum retained CPU bytes for the job including temporary geometry. */ readonly bytes: number;
  /** Maximum output triangles. */ readonly triangles: number;
  /** Maximum candidate work units understood by the matched provider operation. */ readonly work: number;
}

/** Validated wire data with no class instances, worker handles or arbitrary callbacks. */
export type ProviderData =
  | null
  | boolean
  | number
  | string
  | readonly ProviderData[]
  | { readonly [key: string]: ProviderData };

/** Typed result of a provider-declared scoped dependency read. */
export interface ProviderRead {
  /** Stable key of the versioned query or shared producer port. */ readonly key: string;
  /** Contract for interpreting this read's immutable value. */ readonly contract: QualifiedSymbol;
  /** Whether the projection accounts for the declared scope. */ readonly coverage:
    | "complete"
    | "incomplete";
  /** Validated value or explicit absence, interpreted with coverage. */ readonly value: ProviderData;
}

/** Ordinary input envelope from the coordinator, with job IDs separate from random draws. */
export interface ProviderInput<Params> {
  /** Exact active registered output chosen by the registry before plan/prepare. Older direct
   * single-output callers may omit it. A multi-output provider copies it into its sealed recipe. */
  readonly outputType?: QualifiedSymbol;
  /** Validated assigned parameters from the provider's public operation schema. */ readonly params: Params;
  /** Right-handed frame of the scoped job. */ readonly frame: DurableId;
  /** Bounds of the job in the scoped frame, in metres. */ readonly scope: AssetBounds;
  /** Actual bounded immutable context and dependency values read by this operation. */ readonly reads: readonly ProviderRead[];
  /** Canonical fingerprint of context, all relevant negative reads and pinned dependencies. */ readonly dependencyFingerprint: string;
  /** Exact metadata lock. */ readonly catalog: string;
  /** Stable World seed. Feature/purpose keys, rather than job identity, address draws. */ readonly seed: WorldSeed;
  /** World-relative feature path stable across realms and retries. */ readonly feature: string;
  /** Job fence retained for verification. */ readonly token: ProviderJobToken;
  /** Trusted worker resource limits. */ readonly budget: ProviderBudget;
}

/** Worker-local controls excluded when serializing the input envelope. */
export interface ProviderControl {
  /** Cooperative cancellation signal from the owning scheduler. */ readonly signal: AbortSignal;
  /** @param phase - Stable operation name. @returns An optional explicitly parented diagnostic span. */
  readonly observe?: (phase: string) => OperationObservation;
}

/**
 * Durable common envelope. The World can identify and persist this record
 * while leaving interpretation of the construction to the pinned operation.
 */
export interface AssetRecipeRecord {
  /** Versioned provider operation owning construction and materialization. */ readonly provider: QualifiedSymbol;
  /** Concrete capability output selected during preparation. Required when the pinned provider
   * has multiple declared outputs. A legacy single-output recipe is unambiguous without it. */
  readonly outputType?: QualifiedSymbol;
  /** Exact immutable provider artifact digest. */ readonly packageDigest: string;
  /** Catalog owning the recipe's semantic and material bindings. */ readonly catalog: string;
  /** Complete prepare-input dependency fingerprint. */ readonly dependencyFingerprint: string;
  /** Positive provider recipe version. */ readonly recipeVersion: number;
  /** Content-addressed digest of the prepared immutable recipe. */ readonly digest: string;
  /** Canonical construction data, validated before use at the SDK boundary. */ readonly construction: object;
}

/** Provider-owned prepared recipe joined to stable geometry and semantics. */
export interface PreparedAsset extends AssetRecipeRecord {
  /** Versioned semantic and construction capability payload shared with the engine. */ readonly construction: AssetConstruction;
}

/** Per-materialization curve and close-detail budget. This does not select
 * distance, change texture quality or become a construction parameter. */
export type GeometryQuality = "eco" | "standard" | "high" | "ultra";

/** Demand targets an already prepared immutable recipe. */
export interface BuildRequest<Prepared extends PreparedAsset> {
  /** Exact prepared descriptor selected for materialization. */ readonly prepared: Prepared;
  /** Valid prepared level requested by the residency consumer. */ readonly level: number;
  /** Optional authoring profile within this level. Absence requests standard.
   * A provider can vary samples, not semantic owners, ports, collision or budget. */
  readonly geometryQuality?: GeometryQuality;
  /** Current materialization token and worker ownership. */ readonly token: ProviderJobToken;
  /** Resource allowance for this materialization. */ readonly budget: ProviderBudget;
}

/** A provider may prove only what its explicit assumptions and evidence cover. */
export type ProviderResult<Value> =
  | { readonly kind: "Witness"; readonly value: Value }
  | { readonly kind: "NeedsDependencies"; readonly reads: readonly ProviderReadRequest[] }
  | {
      readonly kind: "ProvenCut";
      readonly assumptions: readonly LocalId[];
      readonly proof: ProviderData;
    }
  | { readonly kind: "RejectedAssignment"; readonly assignment: string; readonly reason: string }
  | {
      readonly kind: "Unknown";
      readonly reason: "BudgetExceeded" | "IncompleteContext" | "Unsupported" | "Cancelled";
    };

/** Declarative dependency: a host may bind owned data locally; new work requires yielding. */
export interface ProviderReadRequest {
  /** Stable query identity in this operation. */ readonly key: string;
  /** Versioned contract selected by the registered provider operation. */ readonly contract: QualifiedSymbol;
  /** Bounded arguments understood by the selected contract. */ readonly request: ProviderData;
}

/** Cohesive trusted provider instance. Sessions and job buffers belong to the caller. */
export interface Provider<
  Params,
  Prepared extends PreparedAsset,
  Output extends BuiltAsset,
  Plan = ProviderData,
> {
  /** @param input - Scoped provisional request. @param control - Worker-local controls. @returns Proposed plan or dependency query. */
  plan?(
    input: ProviderInput<Params>,
    control: ProviderControl,
  ): ProviderResult<Plan> | Promise<ProviderResult<Plan>>;
  /** @param input - Assigned parameters and frozen reads. @param control - Worker-local controls. @returns Checked-in-principle candidate recipe. */
  prepare(
    input: ProviderInput<Params>,
    control: ProviderControl,
  ): ProviderResult<Prepared> | Promise<ProviderResult<Prepared>>;
  /** @param input - Prepared demand. @param control - Worker-local controls. @returns Owned CPU buffers or a classified provider result. */
  build(
    input: BuildRequest<Prepared>,
    control: ProviderControl,
  ): ProviderResult<Output> | Promise<ProviderResult<Output>>;
}
