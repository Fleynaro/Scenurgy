import { canonicalJson, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { rotateVector } from "@scenurgy/asset-sdk";
import { GenerationCoordinator } from "@scenurgy/generation";
import type { GenerationCoordinatorOptions, GenerationExecution } from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { WorldFault, WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, Attempt, WorldJournal } from "@scenurgy/world";
import {
  capacity,
  floorAuthority,
  floorContext,
  floorPrograms,
  installedFurnishing,
  roomScope,
  support,
} from "./catalog";
import { resolveFurnishing } from "./demand";
import type { Furnishing } from "./demand";
import { measureFloor, refuse } from "./placement";
import type { FloorOperations, Installation } from "./placement";
import { certifyUses, useScope, verifyUses, visibleFloor } from "./membership";
import { assignments, bindFloor } from "./semantics";
export {
  emptyFloorDraft,
  installedFurnishing,
  floorAuthority,
  floorContext,
  capacity,
} from "./catalog";
export type { StockJob, FloorOperations } from "./placement";
export { publishedFloorOwners, useScope } from "./membership";

/**
 * @param journal - Exact target writer. Only an empty root has a surveyed floor here.
 * @param operations - Trusted reference probe plus disposable worker proposals.
 * @param options - Host tracing and execution limits.
 * @returns Ordinary generation protocol. All roles, relations and assets publish as one batch.
 */
export async function furnishingGeneration(
  journal: WorldJournal,
  operations: FloorOperations,
  options: GenerationCoordinatorOptions = {},
) {
  const { metadata, pin } = await installedFurnishing(),
    head = journal.head();
  if (metadata.lock !== head.catalog) throw Error("Wrong installed floor catalog");
  const programs = await floorPrograms(head);
  const protocol = new WorldProtocol(
    journal,
    metadata,
    {
      generation: floorAuthority(head),
      canGenerate: !head.parent,
      read: {
        world: head.world,
        timeline: head.timeline,
        ...floorContext,
        entities: [],
        subjects: [],
        relations: [],
      },
    },
    undefined,
    { readVisibility: visibleFloor },
  );
  const trials = new WeakMap<
    Attempt,
    {
      readonly roles: readonly Furnishing[];
      readonly data: Installation;
      readonly existing: boolean;
    }
  >();
  const execution: GenerationExecution = {
    authorize: ({ ir }) => {
      const resolved = resolveFurnishing(ir, metadata);
      // Invalid or uncertain work cannot acquire relation/asset write grants.
      const roles = typeof resolved === "string" ? [] : (resolved ?? []);
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: floorContext.continuity,
        genesisTypes: roles.length ? Object.keys(p.parameters) : [],
        subjectGenesis: [],
        destroyIds: [],
        roles: ir.entities.map((r) => r.id),
        relationWrites: assignments(roles),
        closeScopes: roles.map(useScope),
        assetBindings: roles.map((r) => ({
          owner: r.owner,
          frame: support.frame,
          provider: r.provider,
          packageDigest: pin.digest,
        })),
      };
    },
    solve: async ({ ticket, attempt, snapshot, signal, observe }) => {
      const { ir } = ticket;
      if (ir.entities.length > capacity) return refuse("BudgetExceeded");
      const existing =
        ir.entities.length > 0 && ir.entities.every((r) => r.reuse === "existing-only");
      const fresh = existing ? undefined : resolveFurnishing(ir, metadata);
      if (typeof fresh === "string") return refuse(fresh);
      if (!existing && !fresh) return refuse("Unsupported");
      if (snapshot.head.parent || snapshot.head.revision !== (existing ? 1 : 0))
        return refuse("IncompleteContext");
      if (
        existing &&
        (canonicalJson(ir.scope) !== canonicalJson(roomScope) ||
          ir.rules.length ||
          ir.overrides.length ||
          ir.commit.groups?.length ||
          ir.commit.allowPartial ||
          Object.keys(ir.shapes).length ||
          ir.entities.some((r) => r.subject || r.design || !Object.hasOwn(p.parameters, r.type)))
      )
        return refuse("Unsupported");
      const span = observe?.(existing ? "generation.floor.reuse" : "generation.floor.measure");
      let count = 0;
      let outcome: string | undefined;
      try {
        // A repeat request never gets planner or genesis authority. Check the
        // retained geometry, including users absent from the new request.
        const installation = fresh
          ? { roles: fresh, data: await measureFloor(snapshot.head, fresh, operations, signal) }
          : await readFloor(journal, operations, signal);
        const { roles, data } = installation;
        count = roles.length;
        if (data.kind !== "Measured") {
          outcome = data.reason;
          return data;
        }
        if (existing && !(await verifyUses(roles, snapshot.view, metadata.lock))) {
          outcome = "IncompleteContext";
          return refuse("IncompleteContext");
        }
        const result = bindFloor(ir, metadata, programs, snapshot, roles, data, signal, existing);
        if (result.kind !== "Bound") {
          outcome = result.reason;
          return result;
        }
        outcome = "Measured";
        trials.set(attempt, { roles, data, existing });
        if (existing)
          return { kind: "Candidate", proposal: { bindings: result.bindings, events: [] } };
        const uses = await certifyUses(roles, metadata.lock);
        signal.throwIfAborted();
        return {
          kind: "Candidate",
          proposal: {
            bindings: result.bindings,
            events: [
              ...roles.map((r) => ({
                kind: "Entity.Genesis" as const,
                entity: { id: r.owner, types: [r.type] },
              })),
              ...assignments(roles).map((edge) => ({ kind: "Relation.Add" as const, edge })),
              ...[...data.bindings.values()].map((binding) => ({
                kind: "Asset.Bind" as const,
                binding,
              })),
              // Closing before the edge writes would immediately invalidate the scope.
              ...uses.map((evidence) => ({ kind: "Scope.Close" as const, evidence })),
            ],
          },
        };
      } finally {
        span?.finish(signal.aborted ? "cancelled" : outcome ? "ok" : "error", outcome, {
          "scenurgy.floor.roles": count,
          "scenurgy.floor.local_rules": ir.rules.length,
        });
      }
    },
    verify: async (
      { before, after, proposal, resultingCatalog },
      { snapshot, attempt, ticket, signal },
    ) => {
      const trial = trials.get(attempt);
      if (!trial || before !== snapshot.view || resultingCatalog !== metadata.lock) return false;
      const { roles, data, existing } = trial;
      const result = bindFloor(
        ticket.ir,
        metadata,
        programs,
        snapshot,
        roles,
        data,
        signal,
        existing,
      );
      if (
        result.kind !== "Bound" ||
        canonicalJson(result.bindings) !== canonicalJson(proposal.bindings)
      )
        return false;
      // Reuse is receipt-only, including when repeated with completely different
      // local variable names. A forged event must never slip through this path.
      if (existing)
        return (
          proposal.events.length === 0 &&
          before === after &&
          verifyUses(roles, after, metadata.lock)
        );
      // Consult the writer's joined post-state. A successful worker or an unchanged
      // binding count cannot justify a new edge between a different pair.
      const edges = assignments(roles);
      if (proposal.events.length !== roles.length * 3 + edges.length) return false;
      for (const r of roles) {
        const entity = after.entity(r.owner),
          bound = after.asset(r.owner);
        if (
          before.entity(r.owner) ||
          entity?.status !== "live" ||
          entity.types[0] !== r.type ||
          proposal.bindings[r.role] !== r.owner ||
          !bound ||
          canonicalJson(bound) !== canonicalJson(data.bindings.get(r.role))
        )
          return false;
      }
      if (!(await verifyUses(roles, after, metadata.lock))) return false;
      signal.throwIfAborted();
      return true;
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, options);
}

/**
 * @param journal - Recovered immutable root or child with exact prior publication.
 * @param operations - Same pinned reference measurement port. The planner is never called.
 * @param signal - Recovery lifetime. @returns Exact installed types and bindings after physical recheck.
 */
async function readFloor(journal: WorldJournal, operations: FloorOperations, signal: AbortSignal) {
  const { metadata } = await installedFurnishing(),
    { view, head } = journal.snapshot();
  if (head.catalog !== metadata.lock || head.revision !== 1)
    throw Error("Missing surveyed floor revision");
  const objects = Object.keys(p.parameters)
    .flatMap((type) => view.byType(type, undefined, capacity + 1))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  if (!objects.length || objects.length > capacity) throw Error("Invalid retained floor size");
  const bindings = new Map<Furnishing["role"], AssetBinding>();
  const roles = objects.map((entity): Furnishing => {
    const binding = view.asset(entity.id),
      type = parseSymbol(entity.types[0], "");
    if (
      !binding ||
      binding.frame !== support.frame ||
      entity.status !== "live" ||
      !entity.id.startsWith("layout:") ||
      !("parameters" in binding.recipe)
    )
      throw Error("Invalid retained object");
    const role = parseLocalId(entity.id.slice("layout:".length), "");
    const rows = view.relations(entity.id, p.assigned, "in", undefined, 2);
    const target = rows[0]?.from,
      station = target && view.asset(target);
    if (
      rows.length > 1 ||
      (target && (!station || type !== p.member || view.entity(target)?.types[0] !== p.station))
    )
      throw Error("Invalid retained station");
    const params = binding.recipe.parameters;
    if (
      !params ||
      typeof params !== "object" ||
      !("wood" in params) ||
      !("style" in params) ||
      typeof params.wood !== "string" ||
      typeof params.style !== "string"
    )
      throw Error("Unknown retained finish");
    const [x, , z] = rotateVector([0, 0, 1], binding.pose.rotation);
    const reversed = station
      ? x * (station.pose.position[0] - binding.pose.position[0]) +
          z * (station.pose.position[2] - binding.pose.position[2]) <
        0
      : false;
    bindings.set(role, binding);
    return {
      role,
      type,
      owner: entity.id,
      provider: binding.recipe.provider,
      params: { wood: params.wood, style: params.style },
      ...(target && { station: parseLocalId(target.slice("layout:".length), "") }),
      reversed,
    };
  });
  const data = await measureFloor(head, roles, operations, signal, bindings);
  signal.throwIfAborted();
  // A receipt-only command may advance the command cursor without changing
  // the evidence. Only a different writer or actual revision invalidates it.
  const current = journal.head();
  if (current.timeline !== head.timeline || current.writerEpoch !== head.writerEpoch)
    throw new WorldFault("StaleWriter", "Floor readback lost its writer");
  if (
    current.revision !== head.revision ||
    current.catalog !== head.catalog ||
    journal.read() !== view
  )
    throw new WorldFault("StaleRevision", "Floor readback lost its revision");
  return { roles, data };
}

/** @param journal - Recovered World. @param operations - Trusted static measurements.
 * @param signal - Current view lifetime. @returns Displayable owners after a full safety check. */
export async function restoreFurnishing(
  journal: WorldJournal,
  operations: FloorOperations,
  signal: AbortSignal,
) {
  const { roles, data } = await readFloor(journal, operations, signal);
  if (data.kind !== "Measured") throw Error("Floor readback incomplete: " + data.reason);
  return roles;
}
