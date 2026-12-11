import { canonicalJson, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { rotateVector } from "@scenurgy/asset-sdk";
import { searchProviderAlternatives } from "@scenurgy/solver";
import { GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationExecution,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { WorldFault, WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, Attempt, GenerationTicket, WorldJournal } from "@scenurgy/world";
import {
  capacity,
  floorAuthority,
  floorContext,
  floorPrograms,
  forFloorLock,
  support,
} from "./catalog";
import type { FloorCatalog } from "./catalog";
import { planFloorGoals } from "./planning";
import type { FloorLimits } from "./planning";
import type { Furnishing } from "./demand";
import { measureFloor, refuse } from "./placement";
import type { FloorOperations, Installation } from "./placement";
import { certifyUses, useScope, verifyUses, visibleFloor } from "./membership";
import { assignments, bindFloor } from "./semantics";
export {
  emptyFloorDraft,
  installedFurnishing,
  extendFurnishing,
  forFloorLock,
  floorAuthority,
  floorContext,
  capacity,
} from "./catalog";
export type { FloorCatalog, FloorManifest } from "./catalog";
export type { FloorLimits } from "./planning";
export type { StockJob, FloorOperations } from "./placement";
export { publishedFloorOwners, useScope } from "./membership";

/** @param edition - Verified catalog including any independent provider contributions.
 * @param operations - Independently linked measurement and proposal ports.
 * @param limits - Host-only genesis and joint search bounds.
 * @returns A trusted entry for the shared installed World.Generate gateway. */
export function furnishingCapability(
  edition: FloorCatalog,
  operations: FloorOperations,
  limits: FloorLimits = {},
): InstalledLayoutCapability {
  return {
    catalog: edition.metadata.lock,
    open: (journal, tracing) =>
      furnishingGeneration(journal, operations, { ...tracing, ...limits, edition }),
  };
}

/**
 * @param journal - Exact target writer. Only an empty root has a surveyed floor here.
 * @param operations - Trusted reference probe plus disposable worker proposals.
 * @param options - Host tracing and execution limits.
 * @returns Ordinary generation protocol. All roles, relations and assets publish as one batch.
 */
export async function furnishingGeneration(
  journal: WorldJournal,
  operations: FloorOperations,
  options: GenerationCoordinatorOptions & FloorLimits & { readonly edition?: FloorCatalog } = {},
) {
  const head = journal.head();
  const edition = await forFloorLock(head.catalog, options.edition);
  const { metadata } = edition;
  const allowed = edition.stock
    .map((row) => row.type)
    .filter((type) => options.genesisTypes?.includes(type) ?? true);
  const maxBranches = options.maxBranches ?? 16;
  if (!Number.isSafeInteger(maxBranches) || maxBranches < 0 || maxBranches > 64)
    throw new RangeError("Invalid floor trial allowance");
  const programs = await floorPrograms(head, edition);
  const plans = new WeakMap<GenerationTicket, ReturnType<typeof planFloorGoals>>();
  const spent = new WeakMap<object, number>();
  const closureRemaining = new WeakMap<object, number>();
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
    { readVisibility: (snapshot) => visibleFloor(snapshot, edition) },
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
    authorize: (ticket, _snapshot, delivery) => {
      // Rebuild against the new read root after a stale attempt. A new revision
      // must never replenish either the logical work or the physical trial limit.
      const remaining = closureRemaining.get(delivery) ?? 4096;
      const plan = planFloorGoals(
        ticket.ir,
        edition,
        allowed,
        ticket.head.revision !== 0,
        remaining,
      );
      if (plan.kind !== "Unresolved")
        closureRemaining.set(delivery, remaining - plan.constructive.work);
      plans.set(ticket, plan);
      const domains = plan.kind === "Fresh" ? plan.domains : [];
      // Edges and role identities are shared across providers. All grants are
      // narrowed to eligible concrete rows and verified again on the joined state.
      const roles = domains.flatMap((rows) => rows.slice(0, 1));
      const offers = domains.flat();
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: floorContext.continuity,
        genesisTypes: [...new Set(offers.map((r) => r.type))],
        subjectGenesis: [],
        destroyIds: [],
        roles: (plan.kind === "Unresolved" ? ticket.ir : plan.constructive.ir).entities.map(
          (r) => r.id,
        ),
        relationWrites: assignments(roles),
        closeScopes: offers.map((r) => useScope(r, edition)),
        assetBindings: offers.map((r) => {
          if (!r.packageDigest) throw Error("Missing provider package authority");
          return {
            owner: r.owner,
            frame: support.frame,
            provider: r.provider,
            packageDigest: r.packageDigest,
          };
        }),
      };
    },
    solve: async ({ ticket, delivery, attempt, snapshot, signal, observe }) => {
      const plan = plans.get(ticket);
      if (!plan) return refuse("IncompleteContext");
      if (plan.kind === "Unresolved") return plan;
      const { constructive } = plan;
      const { ir } = constructive;
      const existing = plan.kind === "Reuse";
      if (snapshot.head.parent || snapshot.head.revision !== (existing ? 1 : 0))
        return refuse("IncompleteContext");
      const span = observe?.(existing ? "generation.floor.reuse" : "generation.floor.measure");
      let count = 0;
      let outcome: string | undefined;
      const key = delivery ?? attempt;
      try {
        // A reuse-only command has no genesis/placement authority. Remeasure
        // all previously installed owners and check the certified closed edges.
        const retained = existing
          ? await readFloor(journal, operations, signal, edition)
          : undefined;
        const check = async (roles: readonly Furnishing[]) => {
          count++;
          if (!existing) spent.set(key, (spent.get(key) ?? 0) + 1);
          const data =
            retained?.data ??
            (await measureFloor(snapshot.head, roles, operations, signal, undefined, ir.scope));
          if (data.kind !== "Measured") return data;
          if (existing && !(await verifyUses(roles, snapshot.view, edition)))
            return refuse("IncompleteContext");
          const result = bindFloor(
            ir,
            metadata,
            { ...programs, constructive },
            snapshot,
            roles,
            data,
            signal,
            existing,
          );
          if (result.kind !== "Bound") return result;
          return { kind: "Witness" as const, value: { roles, data, result } };
        };
        const selected =
          plan.kind === "Fresh"
            ? await searchProviderAlternatives(
                plan.domains,
                maxBranches - (spent.get(key) ?? 0),
                signal,
                check,
              )
            : await check(retained?.roles ?? []);
        if (selected.kind === "Unresolved") {
          outcome = selected.reason;
          return selected;
        }
        const { roles, data, result } = selected.value;
        outcome = "Measured";
        trials.set(attempt, { roles, data, existing });
        if (existing)
          return { kind: "Candidate", proposal: { bindings: result.bindings, events: [] } };
        const uses = await certifyUses(roles, edition);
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
          "scenurgy.floor.roles": ir.entities.length,
          "scenurgy.floor.trials": count,
          "scenurgy.floor.derived_roles": ir.entities.length - ticket.ir.entities.length,
          "scenurgy.floor.closure_work": constructive.work,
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
      const plan = plans.get(ticket);
      if (!plan || plan.kind === "Unresolved") return false;
      const { constructive } = plan;
      const { roles, data, existing } = trial;
      const result = bindFloor(
        constructive.ir,
        metadata,
        { ...programs, constructive },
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
          proposal.events.length === 0 && before === after && verifyUses(roles, after, edition)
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
          entity.types.length !== 1 ||
          entity.types[0] !== r.type ||
          proposal.bindings[r.role] !== r.owner ||
          !bound ||
          canonicalJson(bound) !== canonicalJson(data.bindings.get(r.role))
        )
          return false;
      }
      if (!(await verifyUses(roles, after, edition))) return false;
      signal.throwIfAborted();
      return true;
    },
  };
  return new GenerationCoordinator(protocol, journal, execution, options);
}

/**
 * @param journal - Recovered immutable root or child with exact prior publication.
 * @param operations - Same pinned reference measurement port. The planner is never called.
 * @param edition - Trusted provider pins and type permissions matching this World.
 * @param signal - Recovery lifetime. @returns Exact installed types and bindings after physical recheck.
 */
async function readFloor(
  journal: WorldJournal,
  operations: FloorOperations,
  signal: AbortSignal,
  edition: FloorCatalog,
) {
  const { metadata } = edition,
    { view, head } = journal.snapshot();
  if (head.catalog !== metadata.lock || head.revision !== 1)
    throw Error("Missing surveyed floor revision");
  const objects = edition.stock
    .flatMap(({ type }) => view.byType(type, undefined, capacity + 1))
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
      entity.types.length !== 1 ||
      !entity.id.startsWith("layout:") ||
      !metadata
        .providersForType(type, floorContext)
        .some(
          (provider) => provider.id === binding.recipe.provider && provider.outputs?.includes(type),
        ) ||
      metadata.packPin(binding.recipe.provider.split(":")[0] ?? "")?.digest !==
        binding.recipe.packageDigest
    )
      throw Error("Invalid retained object");
    const role = parseLocalId(entity.id.slice("layout:".length), "");
    const rows = view.relations(entity.id, p.assigned, "in", undefined, 2);
    const target = rows[0]?.from,
      station = target && view.asset(target);
    if (
      rows.length > 1 ||
      (target &&
        (!station ||
          !metadata.isSubtype(type, edition.member) ||
          !metadata.isSubtype(view.entity(target)?.types[0] ?? "", edition.station)))
    )
      throw Error("Invalid retained station");
    const params = "parameters" in binding.recipe ? binding.recipe.parameters : undefined;
    // External providers may have no timber or style fields. Only project the
    // named choices this installation understands. The full recipe must match.
    const choices: Record<string, string> = {};
    if (params && typeof params === "object") {
      if ("wood" in params && typeof params.wood === "string") choices.wood = params.wood;
      if ("style" in params && typeof params.style === "string") choices.style = params.style;
    }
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
      params: choices,
      packageDigest: binding.recipe.packageDigest,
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
 * @param supplied - Optional host installation used for independent extensions.
 * @param signal - Current view lifetime. @returns Displayable owners after a full safety check. */
export async function restoreFurnishing(
  journal: WorldJournal,
  operations: FloorOperations,
  signal: AbortSignal,
  supplied?: FloorCatalog,
) {
  const edition = await forFloorLock(journal.head().catalog, supplied);
  const { roles, data } = await readFloor(journal, operations, signal, edition);
  if (data.kind !== "Measured") throw Error("Floor readback incomplete: " + data.reason);
  return roles;
}
