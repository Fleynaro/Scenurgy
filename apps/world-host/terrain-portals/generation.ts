import { canonicalJson } from "@scenurgy/contracts";
import type { Catalog, GenerationIR } from "@scenurgy/contracts";
import { buildFiniteLayoutProposal, GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationSnapshot,
} from "@scenurgy/generation";
import { known, LogicalSession, unknown } from "@scenurgy/solver";
import type { OperationEvaluator } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type {
  Attempt,
  PlanarReservation,
  Proposal,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import type { VolumeOptions } from "@scenurgy/nature-pack";
import type { OperationObservation } from "@scenurgy/telemetry";
import { installedTerrainPortals, portalContext, portalIds, portalScope } from "./catalog";
import { measurePortal } from "./materialization";
import type { MeasuredPortal, PortalMaterializer } from "./materialization";
import { readPortalIntent, readStoredDemand } from "./request";
import type { PortalIntent } from "./request";

export { installedTerrainPortals, portalContext, portalIds, portalScope } from "./catalog";
export { terrainPortalDraft } from "./request";
export type { PortalDemand } from "./request";
export type { PortalMaterializer } from "./materialization";
export interface PortalGenerationOptions {
  /** Advisory worker/build boundary. Never used for final publication or historical reconstruction. */
  readonly prepare?: PortalMaterializer;
  readonly observe?: GenerationCoordinatorOptions["observe"];
}
const entity = { id: portalIds.owner, types: [portalIds.type], design: portalIds.design };
const footprint = {
  min: [portalScope.min[0], portalScope.min[2]] as const,
  max: [portalScope.max[0], portalScope.max[2]] as const,
};
/** The existing planar claim conservatively reserves the entire materialized column. It cannot
 * authorize independent stacked World owners merely because their walking volumes do not intersect. */
function claim(head: WorldHead, witness: string): PlanarReservation {
  return {
    id: portalIds.claim,
    obligation: portalIds.claim,
    owner: entity.id,
    frame: portalScope.frame,
    bounds: footprint,
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
    witness,
  };
}
function proposal(head: WorldHead, input: PortalIntent, measured: MeasuredPortal): Proposal {
  const base = buildFiniteLayoutProposal({
    roles: [{ role: input.role, entity }],
    relations: [],
    reservations: [claim(head, measured.witness)],
  });
  return { ...base, events: [...base.events, { kind: "Asset.Bind", binding: measured.binding }] };
}
const refuse = (
  reason: "IncompleteContext" | "Unsupported" | "BudgetExceeded" | "RejectedAssignment",
) => ({ kind: "Unresolved" as const, reason });
type Observer = (phase: string) => OperationObservation | undefined;
const observeVolume = (signal: AbortSignal, observe?: Observer): VolumeOptions =>
  observe ? { signal, observe: (phase) => observe(phase) ?? { finish: () => {} } } : { signal };

/** @param ir - Normalized hard operation and role. @param input - Typed role/provenance binding.
 * @param snapshot - The attempt's authoritative view. @param metadata - This installed catalog.
 * @param m - Readback of an actual closed terrain surface and its native-contact topology.
 * @param signal - Cooperative solver abort. @returns Approval only for the exact bound role,
 * directed geometry and measured body envelope under the ordinary logical solver. */
function satisfies(
  ir: GenerationIR,
  input: PortalIntent,
  snapshot: GenerationSnapshot,
  metadata: Catalog,
  m: MeasuredPortal,
  signal: AbortSignal,
): boolean {
  const ambient = () => unknown("NoScopedPortalRead");
  const predicate: OperationEvaluator = ([subject, path, width, height]) => {
    if (
      subject?.kind !== "known" ||
      subject.value !== entity.id ||
      path?.kind !== "known" ||
      width?.kind !== "known" ||
      height?.kind !== "known"
    )
      return ambient();
    const required = (v: typeof width.value) =>
      typeof v === "object" &&
      "unit" in v &&
      v.unit === "m" &&
      "value" in v &&
      typeof v.value === "number"
        ? v.value
        : undefined;
    const w = required(width.value),
      h = required(height.value);
    if (w === undefined || h === undefined) return ambient();
    return known(
      canonicalJson(path.value) === canonicalJson(m.actualPath) &&
        m.metrics.clearWidthMm >= 1000 * w &&
        m.metrics.headroomMm >= 1000 * h,
    );
  };
  const solver = new LogicalSession(
    ir,
    snapshot.head,
    snapshot.view,
    metadata,
    [
      {
        role: input.role,
        existing: [],
        existingComplete: true,
        fresh: [entity],
        freshComplete: true,
      },
    ],
    {
      operations: new Map([[portalIds.operation, predicate]]),
      environment: (roles) => ({
        roles,
        shapes: ir.shapes,
        read: ambient,
        members: () => ({ members: [], complete: false }),
      }),
    },
    { maxNodes: 8, maxChecks: 32, maxConstraints: 4, maxVariables: 1, maxValues: 1 },
    48,
  );
  const accepted = solver.step(48, signal);
  return accepted.kind === "Witness" && accepted.assignment[input.role] === entity.id;
}

/** @param journal - Live writer with the precise installed catalog. @param options - Optional
 * provisional transport and tracing. @returns The ordinary World.Generate coordinator. Genesis is
 * deliberately restricted to fresh, complete survey scope; occupied-World excavation needs an actual
 * cross-owner read/modify authority and cannot be conjured by a compile-time geometry grant. */
export async function terrainPortalGeneration(
  journal: WorldJournal,
  options: PortalGenerationOptions = {},
) {
  const { catalog, metadata, packageDigest } = await installedTerrainPortals(),
    head = journal.head();
  if (head.catalog !== catalog) throw Error("Uninstalled terrain portal catalog");
  const protocol = new WorldProtocol(journal, metadata, {
    generation: {
      world: head.world,
      timeline: head.timeline,
      seed: head.seed,
      catalogId: catalog,
      context: portalContext,
      scope: portalScope,
      allowPartial: false,
    },
    read: {
      world: head.world,
      timeline: head.timeline,
      ...portalContext,
      entities: [entity.id],
      subjects: [],
      relations: [],
    },
    canGenerate: true,
  });
  const predicted = new WeakMap<Attempt, string>();
  const execution: GenerationExecution = {
    authorize: ({ ir }) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: portalContext.continuity,
      genesisTypes: [portalIds.type],
      subjectGenesis: [],
      destroyIds: [],
      roles: ir.entities.map((r) => r.id),
      relationWrites: [],
      planarClaims: [
        {
          owner: entity.id,
          obligation: portalIds.claim,
          frame: portalScope.frame,
          bounds: footprint,
        },
      ],
      assetBindings: [
        { owner: entity.id, frame: portalScope.frame, provider: portalIds.provider, packageDigest },
      ],
    }),
    solve: async ({ ticket, snapshot, attempt, signal, observe }) => {
      const intent = readPortalIntent(ticket.ir);
      if (!intent) return refuse("Unsupported");
      // A competing publication took this sole fresh identity: this particular assignment is
      // rejected, as distinct from an unrelated occupied scope whose contents are not surveyed.
      if (snapshot.view.entity(entity.id)) return refuse("RejectedAssignment");
      if (snapshot.head.revision !== 0 || snapshot.head.parent) return refuse("IncompleteContext");
      const candidate = await measurePortal(
        snapshot.head,
        intent.demand,
        observeVolume(signal, observe),
        options.prepare,
      );
      if (candidate.kind !== "Measured")
        return refuse(
          candidate.kind === "BudgetExceeded"
            ? "BudgetExceeded"
            : candidate.kind === "Rejected"
              ? "RejectedAssignment"
              : "IncompleteContext",
        );
      if (!satisfies(ticket.ir, intent, snapshot, metadata, candidate, signal))
        return refuse("RejectedAssignment");
      predicted.set(attempt, candidate.witness);
      return { kind: "Candidate", proposal: proposal(snapshot.head, intent, candidate) };
    },
    verify: async (check, { ticket, snapshot, attempt, signal, observe }) => {
      const input = readPortalIntent(ticket.ir),
        hash = predicted.get(attempt);
      if (!input || !hash || check.before !== snapshot.view || check.resultingCatalog !== catalog)
        return false;
      // No worker, cached mesh or submitted facts here. Reconstruct *current* ground/protections,
      // read both fresh triangle streams and reevaluate the same exact directed hard constraint.
      const actual = await measurePortal(
        snapshot.head,
        input.demand,
        observeVolume(signal, observe),
      );
      if (
        actual.kind !== "Measured" ||
        actual.witness !== hash ||
        !satisfies(ticket.ir, input, snapshot, metadata, actual, signal)
      )
        return false;
      signal.throwIfAborted();
      const held = check.after.reservation(portalIds.claim),
        bound = check.after.asset(entity.id),
        owner = check.after.entity(entity.id);
      return (
        !!held &&
        !!bound &&
        !!owner &&
        canonicalJson(check.proposal) === canonicalJson(proposal(snapshot.head, input, actual)) &&
        canonicalJson(bound) === canonicalJson(actual.binding) &&
        canonicalJson(held) === canonicalJson(claim(snapshot.head, hash)) &&
        canonicalJson(owner) === canonicalJson({ ...entity, status: "live" })
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 2,
    ...(options.observe ? { observe: options.observe } : {}),
  });
}

/** @param journal - Independently recovered or live World. @param signal - Cancellation fence.
 * @returns Only the exact reconstructed placement, actual transient mesh and measured aperture.
 * No client draft or deterministic search for a 'similar' opening is used. Both Asset.Bind and
 * the complete original reservation must match. Recovery does not write events or rerun commands. */
export async function restoreTerrainPortal(journal: WorldJournal, signal: AbortSignal) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot(),
    { catalog } = await installedTerrainPortals(),
    binding = view.asset(entity.id),
    saved = view.reservation(portalIds.claim),
    owner = view.entity(entity.id);
  if (
    head.parent ||
    head.catalog !== catalog ||
    !binding ||
    !saved ||
    !owner ||
    binding.frame !== portalScope.frame ||
    saved.verifiedRevision !== 1 ||
    canonicalJson(owner) !== canonicalJson({ ...entity, status: "live" })
  )
    return;
  const data = binding.recipe;
  if (!("placement" in data)) return;
  const placement = readStoredDemand(data.placement);
  if (!placement) return;
  const base = { ...head, revision: 0 },
    actual = await measurePortal(base, placement, { signal });
  if (
    actual.kind !== "Measured" ||
    canonicalJson(binding) !== canonicalJson(actual.binding) ||
    canonicalJson(saved) !== canonicalJson(claim(base, actual.witness))
  )
    return;
  signal.throwIfAborted();
  return {
    revision: saved.verifiedRevision,
    owner: entity.id,
    frame: portalScope.frame,
    witness: actual.witness,
    placement: actual.placement,
    actualPath: actual.actualPath,
    metrics: actual.metrics,
    passage: actual.passage,
    mesh: actual.mesh,
  };
}
