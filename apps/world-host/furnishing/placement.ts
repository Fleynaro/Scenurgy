import { validatePreparedAsset } from "@scenurgy/asset-sdk";
import type {
  AssetRecipeRecord,
  LocalPose,
  ProviderInput,
  ProviderData,
} from "@scenurgy/asset-sdk";
import { canonicalHash, canonicalJson, deriveSeedDigest, parseLocalId } from "@scenurgy/contracts";
import type { GenerationIR, LocalId, QualifiedSymbol } from "@scenurgy/contracts";
import type {
  FloorEvidence,
  PlacementEvidence,
  GenerationUnresolved,
  SurfaceSample,
} from "@scenurgy/generation";
import {
  floorPolicy as p,
  floorUsePorts,
  seatedUseSamples,
  verifyFloorLayout,
} from "@scenurgy/interior-pack";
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
  /** Exact committed preparation for cold reference measurement. Never re-solve its parameters. */
  readonly retained?: AssetRecipeRecord;
  readonly placement: {
    readonly floor: FloorEvidence;
    readonly pose: LocalPose;
    readonly samples?: readonly SurfaceSample[];
  };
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
 * @param station - At least one directed user needs this station’s work interface.
 * @returns Planning envelope for the exact bound object, not a size guessed from its type. */
function itemFor(role: Furnishing, recipe: AssetRecipeRecord, station: boolean): FloorItem {
  const { construction } = validatePreparedAsset(recipe);
  return {
    key: role.role,
    bounds: construction.bounds,
    ...(role.station || station
      ? { ports: floorUsePorts(construction, role.station ? "seat" : "work") }
      : {}),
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
 * @param scope - Requested subvolume of the trusted support frame.
 * @param bindings - Exact retained constructions. @returns Complete use graph and scoped floor survey. */
async function layout(
  head: WorldHead,
  roles: readonly Furnishing[],
  bindings: ReadonlyMap<LocalId, AssetBinding>,
  scope: GenerationIR["scope"],
): Promise<FloorLayout> {
  const draw = await deriveSeedDigest(head.seed, {
    feature: support.frame,
    providerVersion: "layout:floor@1",
    purpose: "orientation",
    candidate: "first",
  });
  const stations = new Set(roles.map((role) => role.station));
  return {
    floor: floorRect(scope),
    height: support.height,
    protected: [],
    turn: parseInt(draw.slice(0, 2), 16) % 4,
    items: roles.map((role) => {
      const binding = bindings.get(role.role);
      if (!binding) throw Error("Missing retained construction");
      return itemFor(role, binding.recipe, stations.has(role.role));
    }),
  };
}

/** @param bounds - Real mesh extrema. @param scope - Admitted 3D request bounds.
 * @returns Full containment. Invalid numbers never certify an axis. */
function withinBounds(bounds: FloorMeasurement["measured"], scope: GenerationIR["scope"]) {
  return ([0, 1, 2] as const).every(
    (i) => bounds.min[i] >= scope.min[i] && bounds.max[i] <= scope.max[i],
  );
}

/** The full surveyed floor has already passed its collision and membership checks.
 * A smaller scope still needs the entire local service group including approach strips.
 * Isolated items are singleton groups. Never hide a sibling to manufacture clearance.
 * @param data - Independently remeasured original poses and construction envelopes.
 * @param scope - Existing-only request in the same frame.
 * @returns Bound identities whose complete use group fits this request. */
export function scopedStock(data: Installation, scope: GenerationIR["scope"]) {
  const groups = new Map<LocalId, FloorItem[]>();
  for (const item of data.plan.items) {
    const root = item.use?.station ?? item.key;
    const group = groups.get(root) ?? [];
    group.push(item);
    groups.set(root, group);
  }
  const eligible = new Set<LocalId>();
  for (const items of groups.values()) {
    const observations = new Map<LocalId, FloorMeasurement>();
    for (const item of items) {
      const fact = data.observed.get(item.key);
      if (fact && withinBounds(fact.measured, scope)) observations.set(item.key, fact);
    }
    if (verifyFloorLayout({ ...data.plan, items, floor: floorRect(scope) }, observations))
      for (const item of items) eligible.add(item.key);
  }
  return eligible;
}

/** @param scope - Axis-aligned volume in the published Y-up frame. @returns Its XZ footprint. */
function floorRect(scope: GenerationIR["scope"]): FloorLayout["floor"] {
  return { min: [scope.min[0], scope.min[2]], max: [scope.max[0], scope.max[2]] };
}

/**
 * Resolve actual dimensions at the origin, then independently rebuild only the chosen
 * trial at its final pose. Replay skips both the origin pass and placement search.
 * @param head - Whole-World publication or recovery fence.
 * @param roles - Fully bound functional graph. No World lookup by proximity.
 * @param operations - Independently installed probe and planning services.
 * @param signal - Compute lifetime including the gap between operations.
 * @param scope - Admitted placement bounds, possibly offset from the survey origin.
 * @param retained - Exact poses and recipes to remeasure without generating new choices.
 * @returns Detached physical evidence or a bounded refusal without changing the World.
 */
export async function measureFloor(
  head: WorldHead,
  roles: readonly Furnishing[],
  operations: FloorOperations,
  signal: AbortSignal,
  retained?: ReadonlyMap<LocalId, AssetBinding>,
  scope: GenerationIR["scope"] = roomScope,
): Promise<Installation | GenerationUnresolved> {
  if (
    scope.min[1] > support.height ||
    scope.max[1] <= support.height ||
    scope.min[0] >= scope.max[0] ||
    scope.min[2] >= scope.max[2]
  )
    return refuse("RejectedAssignment");
  // Stock is a local construction independent of the target subset. Prepare
  // it in the full survey at the origin so retained recipes can be remeasured
  // without inventing the original placement request from a save file.
  const fingerprint = await canonicalHash([
    head.catalog,
    head.seed,
    support,
    roles.map((r) => [r.owner, r.station ?? null, r.reversed]),
  ]);
  /** @param role - Pinned type and exact operation. @param pose - Pose in the authorized floor frame.
   * @returns Prepared recipe and actual transformed triangle evidence, or classified lack of support. */
  const run = async (role: Furnishing, pose: LocalPose, samples?: readonly SurfaceSample[]) => {
    signal.throwIfAborted();
    const saved = retained?.get(role.role);
    const job: StockJob = {
      ...(saved && { retained: saved.recipe }),
      type: role.type,
      provider: role.provider,
      placement: { pose, floor: support, ...(samples && { samples }) },
      operation: {
        frame: support.frame,
        scope: { min: roomScope.min, max: roomScope.max },
        catalog: head.catalog,
        seed: head.seed,
        feature: role.owner,
        params: saved ? {} : role.params,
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
      (samples && result.placement.sampled?.length !== samples.length) ||
      !ports.length ||
      contacts.size !== ports.length ||
      ports.some((s) => !contacts.has(s.id)) ||
      recipe.dependencyFingerprint !== fingerprint ||
      recipe.catalog !== head.catalog ||
      recipe.provider !== role.provider ||
      (role.packageDigest !== undefined && recipe.packageDigest !== role.packageDigest)
    )
      return refuse("IncompleteContext");
    const binding: AssetBinding = {
      schemaVersion: 1,
      owner: role.owner,
      frame: support.frame,
      pose,
      recipe,
    };
    return {
      kind: "Measured" as const,
      binding,
      measured: result.placement.bounds,
      sampled: result.placement.sampled,
    };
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
  const plan = await layout(head, roles, originals, scope);
  const items = new Map(plan.items.map((item) => [item.key, item]));
  // Cardinal placement never changes port elevation. Refuse a height conflict before
  // asking the lattice to spend thousands of horizontal trials on an impossible fit.
  const level = (item: FloorItem) => ({
    ports: item.ports ?? [],
    pose: { position: [0, plan.height - item.bounds.min[1], 0], rotation: [0, 0, 0, 1] } as const,
  });
  for (const item of plan.items) {
    if (!item.use) continue;
    const station = items.get(item.use.station);
    if (!station) return refuse("IncompleteContext");
    const fit = seatedUseSamples(level(station), level(item), false);
    if (typeof fit === "string") return refuse(fit);
  }
  const result: FloorResult = retained
    ? { kind: "Proposed", poses: new Map([...retained].map(([id, b]) => [id, b.pose])) }
    : await operations.propose(structuredClone(plan), signal);
  if (result.kind !== "Proposed") return refuse(result.reason);
  if (result.poses.size !== roles.length) return refuse("IncompleteContext");
  const placed = (id: LocalId) => {
    const ports = items.get(id)?.ports,
      pose = result.poses.get(id);
    return ports && pose ? { ports, pose } : undefined;
  };
  const requests = new Map<LocalId, SurfaceSample[]>();
  const uses: {
    seat: LocalId;
    station: LocalId;
    incomplete: boolean;
    alternatives: readonly (readonly [number, number])[];
  }[] = [];
  const sample = (key: LocalId, point: SurfaceSample) => {
    const rows = requests.get(key) ?? [];
    requests.set(key, rows);
    return rows.push(point) - 1;
  };
  for (const role of roles) {
    const target = role.station;
    if (!target) continue;
    const member = placed(role.role),
      station = placed(target);
    if (!member || !station) return refuse("IncompleteContext");
    const possible = seatedUseSamples(station, member);
    if (typeof possible === "string") return refuse(possible);
    uses.push({
      seat: role.role,
      station: target,
      incomplete: possible.incomplete,
      alternatives: possible.candidates.map(
        ({ seat, top }) => [sample(role.role, seat), sample(target, top)] as const,
      ),
    });
  }
  if ([...requests.values()].some((rows) => rows.length > 128)) return refuse("BudgetExceeded");
  const observations = new Map<LocalId, readonly boolean[]>();
  const observed = new Map<LocalId, FloorMeasurement>(),
    bindings = new Map<LocalId, AssetBinding>();
  for (const role of roles) {
    const pose = result.poses.get(role.role),
      original = originals.get(role.role);
    if (!pose || !original) return refuse("IncompleteContext");
    const checked = await run(role, pose, requests.get(role.role));
    if (checked.kind === "Unresolved") return checked;
    if (canonicalJson({ ...original, pose }) !== canonicalJson(checked.binding))
      return refuse("RejectedAssignment");
    // A fit of the planning rectangle still needs a real vertical and
    // horizontal witness. A probe at the stock origin is never this witness.
    if (!withinBounds(checked.measured, scope)) return refuse("RejectedAssignment");
    if (checked.sampled) observations.set(role.role, checked.sampled);
    observed.set(role.role, { pose, measured: checked.measured });
    bindings.set(role.role, checked.binding);
  }
  const failed = uses.filter(
    ({ seat, station, alternatives }) =>
      !alternatives.some(([s, t]) => observations.get(seat)?.[s] && observations.get(station)?.[t]),
  );
  if (failed.length)
    return refuse(
      failed.every((use) => use.incomplete) ? "IncompleteContext" : "RejectedAssignment",
    );
  return verifyFloorLayout(plan, observed)
    ? { kind: "Measured", plan, observed, bindings }
    : refuse("RejectedAssignment");
}
