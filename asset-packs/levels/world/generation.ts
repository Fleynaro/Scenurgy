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

import {
  levelsIds,
  levelsContext,
  levelsScope,
  levelsWorld,
  levelsWorldForCatalog,
} from "./catalog";
import type { LevelsWorldEdition } from "./catalog";
import { levelsAuthority, readLevelLayout } from "./input";
import { measureLevels } from "./materialize";
import type { LevelsMaterializer, MeasuredLevels } from "./materialize";

export const levelsEntity = freezeData({
  id: levelsIds.owner,
  types: [levelsIds.type],
  design: levelsIds.design,
});

/** @param role - Admitted caller role. @param measured - Checked native construction.
 * @returns A single atomic delta. The assembly carries its own immutable structural meshes, not a terrain reservation. */
export function levelProposal(role: LocalId, measured: MeasuredLevels): Proposal {
  const root = buildFiniteLayoutProposal({
    roles: [{ role, entity: levelsEntity }],
    relations: [],
    reservations: [],
  });
  return { ...root, events: [...root.events, { kind: "Asset.Bind", binding: measured.binding }] };
}

/** Validate hard occupancy over surveyed parts, not a preset lookup, global
 * scene name or a count asserted by a worker. F11 separately checks every byte. */
function satisfies(
  ir: GenerationIR,
  snapshot: GenerationSnapshot,
  metadata: Catalog,
  measured: MeasuredLevels,
  signal: AbortSignal,
) {
  const role = ir.entities[0],
    layout = readLevelLayout(ir);
  if (!role || !layout) return false;
  const ambient = () => unknown("MissingLevelContext");
  const { parts, colliders, attachments } = measured.binding.recipe.construction;
  const { plan, measurements } = measured;
  const matches: OperationEvaluator = ([owner, text]) => {
    if (
      owner?.kind !== "known" ||
      owner.value !== levelsEntity.id ||
      text?.kind !== "known" ||
      typeof text.value !== "string"
    )
      return ambient();
    return known(
      text.value === canonicalJson(layout) &&
        measurements.length === plan.rooms.length + plan.links.length &&
        attachments.length === 4 * plan.links.length &&
        parts.length >= measurements.length &&
        colliders.length >= measurements.length &&
        measurements.every((m, i) => {
          const part = parts[i],
            collider = colliders[i];
          return (
            part?.id === m.id &&
            m.triangles > 0 &&
            m.contactFaces > 0 &&
            canonicalJson(part.pose.position) === canonicalJson(m.origin) &&
            collider?.part === part.id &&
            collider.response === "solid" &&
            collider.shape.kind === "mesh" &&
            collider.shape.digest === m.contact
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
        fresh: [levelsEntity],
        freshComplete: true,
      },
    ],
    {
      operations: new Map([[levelsIds.operation, matches]]),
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
  return result.kind === "Witness" && result.assignment[role.id] === levelsEntity.id;
}

export interface LevelsGenerationOptions
  extends Pick<GenerationCoordinatorOptions, "observe" | "trace"> {
  /** Provisional provider execution only. Never used by F11. */
  readonly prepare?: LevelsMaterializer;
}

/** @param journal - Installed World, not a journal selected by a request.
 * @param options - Optional trace propagation and isolated advisory worker port.
 * @returns The existing coordinator with a one-shot, revision-zero generation grant. */
export async function levelsGeneration(
  journal: WorldJournal,
  options: LevelsGenerationOptions = {},
) {
  const head = journal.head();
  const installation = await levelsWorldForCatalog(head.catalog);
  if (!installation) throw new Error("Uninstalled Levels catalog");
  const { metadata, catalog, packageDigest } = installation;
  const protocol = new WorldProtocol(journal, metadata, {
    generation: levelsAuthority(head),
    canGenerate: head.parent === undefined,
    read: {
      world: head.world,
      timeline: head.timeline,
      ...levelsContext,
      entities: [levelsEntity.id],
      subjects: [],
      relations: [],
    },
  });
  const witnesses = new WeakMap<Attempt, string>();
  const execution: GenerationExecution = {
    specialist: "levels:graph",
    authorize: ({ ir }, snapshot) => ({
      world: head.world,
      timeline: head.timeline,
      continuity: levelsContext.continuity,
      genesisTypes:
        snapshot.head.revision === 0 && ir.expectedRevision === 0 ? [levelsIds.type] : [],
      subjectGenesis: [],
      destroyIds: [],
      relationWrites: [],
      roles: ir.entities.map((r) => r.id),
      assetBindings: [
        {
          owner: levelsEntity.id,
          frame: levelsScope.frame,
          provider: levelsIds.provider,
          packageDigest,
        },
      ],
    }),
    solve: async ({ ticket, snapshot, signal, attempt }) => {
      const role = ticket.ir.entities[0],
        layout = readLevelLayout(ticket.ir);
      if (!layout || !role) return { kind: "Unresolved", reason: "Unsupported" };
      if (
        snapshot.head.revision !== 0 ||
        snapshot.view.entity(levelsEntity.id) ||
        snapshot.view.asset(levelsEntity.id)
      )
        return { kind: "Unresolved", reason: "RejectedAssignment" };
      try {
        const actual = await measureLevels(
          snapshot.head,
          ticket.ir,
          layout,
          signal,
          options.prepare,
        );
        if (!satisfies(ticket.ir, snapshot, metadata, actual, signal))
          return { kind: "Unresolved", reason: "RejectedAssignment" };
        witnesses.set(attempt, actual.witness);
        return { kind: "Candidate", proposal: levelProposal(role.id, actual) };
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
      const layout = readLevelLayout(ticket.ir),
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
      const actual = await measureLevels(snapshot.head, ticket.ir, layout, signal);
      const entity = check.after.entity(levelsEntity.id),
        binding = check.after.asset(levelsEntity.id);
      signal.throwIfAborted();
      return (
        actual.witness === prior &&
        !!entity &&
        !!binding &&
        canonicalJson(entity) === canonicalJson({ ...levelsEntity, status: "live" }) &&
        canonicalJson(binding) === canonicalJson(actual.binding) &&
        canonicalJson(check.proposal) === canonicalJson(levelProposal(role.id, actual)) &&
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
export async function levelsCapability(
  prepare?: LevelsMaterializer,
  kind: LevelsWorldEdition = "static",
): Promise<InstalledLayoutCapability> {
  return {
    catalog: (await levelsWorld(kind)).catalog,
    open: (journal, tracing) =>
      levelsGeneration(journal, { ...tracing, ...(prepare ? { prepare } : {}) }),
  };
}
