import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetRecipeRecord,
  LocalPose,
  ProviderInput,
  ProviderData,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, deriveSeedDigest, parseLocalId } from "@scenurgy/contracts";
import type { LocalId, QualifiedSymbol } from "@scenurgy/contracts";
import type { FloorEvidence, PlacementEvidence, GenerationUnresolved } from "@scenurgy/generation";
import { floorPolicy as p, verifyFloorLayout } from "@scenurgy/interior-pack";
import type {
  FloorItem,
  FloorLayout,
  FloorMeasurement,
  FloorResult,
} from "@scenurgy/interior-pack";
import type { AssetBinding, WorldHead } from "@scenurgy/world";
import { roomScope, support } from "./catalog";
import type { Furnishing } from "./demand";

/** Portable static provider request, identical for fresh and cold readback. */
export interface StockJob {
  readonly type: QualifiedSymbol;
  readonly provider: QualifiedSymbol;
  readonly operation: ProviderInput<ProviderData>;
  readonly placement: { readonly floor: FloorEvidence; readonly pose: LocalPose };
}
/** Authority grants one independent static reference probe per pose. The spatial
 * planner cannot certify its own proposals, grant identity or return a ready view. */
export interface FloorOperations {
  /** @param job - Exact checked role, context and placement.
   * @param signal - Current attempt lifetime. @returns Worker-measured contacts and retained recipe. */
  measure(
    job: StockJob,
    signal: AbortSignal,
  ): Promise<
    | {
        readonly kind: "Witness";
        readonly recipe: AssetRecipeRecord;
        readonly placement: Extract<PlacementEvidence, { kind: "Witness" }>;
      }
    | Exclude<PlacementEvidence, { kind: "Witness" }>
    | { readonly kind: "Unknown"; readonly reason: "Unsupported" }
  >;
  /** @param plan - Detached geometry constraints. @param signal - Attempt lifetime.
   * @returns Candidate poses only, never accepted evidence. */
  propose(plan: FloorLayout, signal: AbortSignal): Promise<FloorResult>;
}

/** Small evidence retained through the F11 check, without native meshes or GPU handles. */
export interface Installation {
  readonly kind: "Measured";
  readonly bindings: ReadonlyMap<LocalId, AssetBinding>;
  readonly plan: FloorLayout;
  readonly observed: ReadonlyMap<LocalId, FloorMeasurement>;
}

/** @param reason - Known failure of this trial. @returns Retryable classification for the coordinator. */
export const refuse = (reason: GenerationUnresolved["reason"]): GenerationUnresolved => ({
  kind: "Unresolved",
  reason,
});

/** @param role - Resolved semantic use. @param recipe - Independent current construction record.
 * @returns Planning envelope for the exact bound object, not a size guessed from its type. */
function itemFor(role: Furnishing, recipe: AssetRecipeRecord): FloorItem {
  const { construction } = validatePreparedAsset(recipe);
  return {
    key: role.role,
    bounds: construction.bounds,
    ...(role.station && {
      use: {
        station: role.station,
        facing: role.reversed ? "away" : "toward",
        gap: p.gap,
        approach: p.approach,
      },
    }),
  };
}

/** @param head - Matched World snapshot. @param roles - All resolved roles of this fresh floor.
 * @param bindings - Exact retained constructions. @returns Complete use graph and scoped floor survey. */
async function layout(
  head: WorldHead,
  roles: readonly Furnishing[],
  bindings: ReadonlyMap<LocalId, AssetBinding>,
): Promise<FloorLayout> {
  const draw = await deriveSeedDigest(head.seed, {
    feature: support.frame,
    providerVersion: "layout:floor@1",
    purpose: "orientation",
    candidate: "first",
  });
  return {
    floor: { min: support.min, max: support.max },
    height: support.height,
    protected: [],
    turn: parseInt(draw.slice(0, 2), 16) % 4,
    items: roles.map((role) => {
      const binding = bindings.get(role.role);
      if (!binding) throw Error("Missing retained construction");
      return itemFor(role, binding.recipe);
    }),
  };
}

/**
 * Resolve actual dimensions at the origin, then independently rebuild only the chosen
 * trial at its final pose. Replay skips both the origin pass and placement search.
 * @param head - Whole-World publication or recovery fence.
 * @param roles - Fully bound functional graph. No World lookup by proximity.
 * @param operations - Independently installed probe and planning services.
 * @param signal - Compute lifetime including the gap between operations.
 * @param retained - Exact poses and recipes to remeasure without generating new choices.
 * @returns Detached physical evidence or a bounded refusal without changing the World.
 */
export async function measureFloor(
  head: WorldHead,
  roles: readonly Furnishing[],
  operations: FloorOperations,
  signal: AbortSignal,
  retained?: ReadonlyMap<LocalId, AssetBinding>,
): Promise<Installation | GenerationUnresolved> {
  const fingerprint = await canonicalHash([
    head.catalog,
    head.seed,
    support,
    roles.map((r) => [r.owner, r.station ?? null, r.reversed]),
  ]);
  /** @param role - Pinned type and exact operation. @param pose - Pose in the authorized floor frame.
   * @returns Prepared recipe and actual transformed triangle evidence, or classified lack of support. */
  const run = async (role: Furnishing, pose: LocalPose) => {
    signal.throwIfAborted();
    const job: StockJob = {
      type: role.type,
      provider: role.provider,
      placement: { pose, floor: support },
      operation: {
        frame: support.frame,
        scope: { min: roomScope.min, max: roomScope.max },
        catalog: head.catalog,
        seed: head.seed,
        feature: role.owner,
        params: role.params,
        reads: [],
        dependencyFingerprint: fingerprint,
        token: {
          world: head.world,
          timeline: head.timeline,
          revision: head.revision,
          writerEpoch: head.writerEpoch,
          session: role.owner,
          branch: role.role,
          job: parseLocalId("reference", ""),
        },
        budget: { bytes: 1024 * 1024, triangles: 12000, work: 128 },
      },
    };
    const result = await operations.measure(structuredClone(job), signal);
    signal.throwIfAborted();
    if (result.kind !== "Witness")
      return refuse(result.kind === "Unknown" ? result.reason : "RejectedAssignment");
    const recipe = validatePreparedAsset(result.recipe);
    const ports = recipe.construction.supports.filter(
      (s) => s.required && s.mode === "requiresSupport",
    );
    const contacts = new Set(result.placement.contacts);
    if (
      !ports.length ||
      contacts.size !== ports.length ||
      ports.some((s) => !contacts.has(s.id)) ||
      recipe.dependencyFingerprint !== fingerprint ||
      recipe.catalog !== head.catalog ||
      recipe.provider !== role.provider
    )
      return refuse("IncompleteContext");
    const binding: AssetBinding = {
      schemaVersion: 1,
      owner: role.owner,
      frame: support.frame,
      pose,
      recipe,
    };
    return { kind: "Measured" as const, binding, measured: result.placement.bounds };
  };
  const originals = new Map(retained);
  if (!retained) {
    // An origin trial is isolated, not a simultaneous placement of all objects. No
    // provisional placement or failed partial graph can enter the event journal.
    for (const role of roles) {
      const source = await run(role, { position: [0, 0, 0], rotation: [0, 0, 0, 1] });
      if (source.kind === "Unresolved") return source;
      originals.set(role.role, source.binding);
    }
  }
  const plan = await layout(head, roles, originals);
  const result: FloorResult = retained
    ? { kind: "Proposed", poses: new Map([...retained].map(([id, b]) => [id, b.pose])) }
    : await operations.propose(structuredClone(plan), signal);
  if (result.kind !== "Proposed") return refuse(result.reason);
  if (result.poses.size !== roles.length) return refuse("IncompleteContext");
  const observed = new Map<LocalId, FloorMeasurement>(),
    bindings = new Map<LocalId, AssetBinding>();
  for (const role of roles) {
    const pose = result.poses.get(role.role),
      original = originals.get(role.role);
    if (!pose || !original) return refuse("IncompleteContext");
    const checked = await run(role, pose);
    if (checked.kind === "Unresolved") return checked;
    if (canonicalJson({ ...original, pose }) !== canonicalJson(checked.binding))
      return refuse("RejectedAssignment");
    observed.set(role.role, { pose, measured: checked.measured });
    bindings.set(role.role, checked.binding);
  }
  return verifyFloorLayout(plan, observed)
    ? { kind: "Measured", plan, observed, bindings }
    : refuse("RejectedAssignment");
}
