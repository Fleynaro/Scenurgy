import { canonicalJson, freezeData } from "@scenurgy/contracts";
import type { Catalog, GenerationIR, LocalId } from "@scenurgy/contracts";
import { buildFiniteLayoutProposal, GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  GenerationSnapshot,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { LogicalSession, known, unknown } from "@scenurgy/solver";
import type { OperationEvaluator } from "@scenurgy/solver";
import { WorldProtocol } from "@scenurgy/world";
import type { Attempt, Proposal, WorldJournal } from "@scenurgy/world";
import { bodyPose } from "./body";
import { cosmosIds, cosmosContext, cosmosScope, cosmosWorld } from "./catalog";
import { cosmosAuthority, readCosmosLayout } from "./input";
import { measureCosmos } from "./materialize";
import type { CosmosMaterializer, MeasuredCosmos } from "./materialize";

export const cosmosEntity = freezeData({
  id: cosmosIds.owner,
  types: [cosmosIds.type],
  design: cosmosIds.design,
});

/** @param role - Admitted caller role. @param measured - Checked native construction.
 * @returns A single atomic delta. Empty space is not a terrain column reservation. */
export function cosmicProposal(role: LocalId, measured: MeasuredCosmos): Proposal {
  const root = buildFiniteLayoutProposal({
    roles: [{ role, entity: cosmosEntity }],
    relations: [],
    reservations: [],
  });
  return { ...root, events: [...root.events, { kind: "Asset.Bind", binding: measured.binding }] };
}

/** Check the actual prepared part transforms and bounded child geometry against
 * the director's hard operand. Never use atlas coordinates in this predicate. */
function satisfies(
  ir: GenerationIR,
  snapshot: GenerationSnapshot,
  metadata: Catalog,
  measured: MeasuredCosmos,
  signal: AbortSignal,
) {
  const role = ir.entities[0],
    layout = readCosmosLayout(ir);
  if (!role || !layout) return false;
  const ambient = () => unknown("NoScopedCelestialRead");
  const { parts } = measured.binding.recipe.construction;
  const requested = new Map(layout.bodies.map((b) => [b.id, b]));
  const matches: OperationEvaluator = ([owner, text]) => {
    if (
      owner?.kind !== "known" ||
      owner.value !== cosmosEntity.id ||
      text?.kind !== "known" ||
      typeof text.value !== "string"
    )
      return ambient();
    return known(
      text.value === canonicalJson(layout) &&
        parts.length === requested.size &&
        parts.every((part, i) => {
          const body = requested.get(part.id),
            readback = measured.measurements[i],
            position = measured.placements[i];
          return (
            !!body &&
            !!readback &&
            !!position &&
            body.builder === position.builder &&
            position.id === part.id &&
            readback.id === part.id &&
            readback.triangles > 0 &&
            readback.outerRadiusM > 0 &&
            body.radiusM === readback.primaryRadiusM &&
            canonicalJson(part.pose) ===
              canonicalJson(bodyPose(position.relativeM, position.rotationDeg)) &&
            (!body.atM || canonicalJson(body.atM) === canonicalJson(position.offsetM))
          );
        }),
    );
  };
  const solver = new LogicalSession(
    ir,
    snapshot.head,
    snapshot.view,
    metadata,
    [
      {
        role: role.id,
        existing: [],
        existingComplete: true,
        fresh: [cosmosEntity],
        freshComplete: true,
      },
    ],
    {
      operations: new Map([[cosmosIds.operation, matches]]),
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
  const result = solver.step(48, signal);
  return result.kind === "Witness" && result.assignment[role.id] === cosmosEntity.id;
}

export interface CosmosGenerationOptions
  extends Pick<GenerationCoordinatorOptions, "observe" | "trace"> {
  /** Provisional provider execution only. Never used by F11. */
  readonly prepare?: CosmosMaterializer;
}

/** @param journal - Installed World, not a journal selected by a request.
 * @param options - Optional trace propagation and isolated advisory worker port.
 * @returns The existing coordinator with a one-shot, revision-zero generation grant. */
export async function cosmosGeneration(
  journal: WorldJournal,
  options: CosmosGenerationOptions = {},
) {
  const { metadata, catalog, packageDigest } = await cosmosWorld();
  const head = journal.head();
  if (head.catalog !== catalog) throw new Error("Uninstalled Cosmos catalog");
  const protocol = new WorldProtocol(journal, metadata, {
    generation: cosmosAuthority(head),
    canGenerate: head.parent === undefined,
    read: {
      world: head.world,
      timeline: head.timeline,
      ...cosmosContext,
      entities: [cosmosEntity.id],
      subjects: [],
      relations: [],
    },
  });
  const witnesses = new WeakMap<Attempt, string>();
  const execution: GenerationExecution = {
    specialist: "cosmos:arrangement",
    authorize: ({ ir }, snapshot) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: cosmosContext.continuity,
      genesisTypes:
        snapshot.head.revision === 0 && ir.expectedRevision === 0 ? [cosmosIds.type] : [],
      subjectGenesis: [],
      destroyIds: [],
      relationWrites: [],
      roles: ir.entities.map((r) => r.id),
      assetBindings: [
        {
          owner: cosmosEntity.id,
          frame: cosmosScope.frame,
          provider: cosmosIds.provider,
          packageDigest,
        },
      ],
    }),
    solve: async ({ ticket, snapshot, signal, attempt }) => {
      const role = ticket.ir.entities[0],
        layout = readCosmosLayout(ticket.ir);
      if (!layout || !role) return { kind: "Unresolved", reason: "Unsupported" };
      if (
        snapshot.head.revision !== 0 ||
        snapshot.view.entity(cosmosEntity.id) ||
        snapshot.view.asset(cosmosEntity.id)
      )
        return { kind: "Unresolved", reason: "RejectedAssignment" };
      try {
        const actual = await measureCosmos(
          snapshot.head,
          ticket.ir,
          layout,
          signal,
          options.prepare,
        );
        if (!satisfies(ticket.ir, snapshot, metadata, actual, signal))
          return { kind: "Unresolved", reason: "RejectedAssignment" };
        witnesses.set(attempt, actual.witness);
        return { kind: "Candidate", proposal: cosmicProposal(role.id, actual) };
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof TypeError || error instanceof RangeError)
          return {
            kind: "Unresolved",
            reason: error.message.includes("budget") ? "BudgetExceeded" : "RejectedAssignment",
          };
        throw error;
      }
    },
    verify: async (check, { ticket, snapshot, signal, attempt }) => {
      const layout = readCosmosLayout(ticket.ir),
        role = ticket.ir.entities[0],
        prior = witnesses.get(attempt);
      if (
        !prior ||
        !role ||
        !layout ||
        snapshot.head.revision !== 0 ||
        check.before !== snapshot.view ||
        check.resultingCatalog !== catalog
      )
        return false;
      // Ignore all speculative geometry and independently rebuild under the installed lock.
      const actual = await measureCosmos(snapshot.head, ticket.ir, layout, signal);
      const entity = check.after.entity(cosmosEntity.id),
        binding = check.after.asset(cosmosEntity.id);
      signal.throwIfAborted();
      return (
        actual.witness === prior &&
        !!entity &&
        !!binding &&
        canonicalJson(entity) === canonicalJson({ ...cosmosEntity, status: "live" }) &&
        canonicalJson(binding) === canonicalJson(actual.binding) &&
        canonicalJson(check.proposal) === canonicalJson(cosmicProposal(role.id, actual)) &&
        satisfies(ticket.ir, snapshot, metadata, actual, signal)
      );
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, {
    maxAttempts: 1,
    ...(options.observe ? { observe: options.observe } : {}),
    ...(options.trace ? { trace: options.trace } : {}),
  });
}

/** @param prepare - Optional detached proposal materializer, never a verifier.
 * @returns Trusted catalog link for InstalledLayoutRegistry; no eager build or World mutation. */
export async function cosmosCapability(
  prepare?: CosmosMaterializer,
): Promise<InstalledLayoutCapability> {
  return {
    catalog: (await cosmosWorld()).catalog,
    open: (journal, tracing) =>
      cosmosGeneration(journal, { ...tracing, ...(prepare ? { prepare } : {}) }),
  };
}
