import { canonicalJson, parseLocalId, parseSymbol } from "@scenurgy/contracts";
import { rotateVector } from "@scenurgy/asset-sdk";
import type { AppliedRuleEffect, ExpandedConstructiveGoals } from "@scenurgy/solver";
import { GenerationCoordinator } from "@scenurgy/generation";
import type {
  GenerationCoordinatorOptions,
  GenerationSnapshot,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import { WorldFault, WorldProtocol } from "@scenurgy/world";
import type { AssetBinding, Proposal, MutationGrant, WorldJournal } from "@scenurgy/world";
import {
  capacity,
  floorAuthority,
  floorContext,
  floorPrograms,
  forFloorLock,
  support,
} from "./catalog";
import type { FloorCatalog } from "./catalog";
import { goalAlternativesPlanner, resolveAlternatives } from "@scenurgy/generation/planning";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { planFloorGoals } from "./planning";
import type { FloorBranch, FloorLimits } from "./planning";
import type { Furnishing } from "./demand";
import { measureFloor, refuse } from "./placement";
import type { FloorOperations, Installation } from "./placement";
import { certifyUses, useScope, useWitness, verifyUses, visibleFloor } from "./membership";
import { assignments, bindFloor } from "./semantics";
import { floorEntities, floorRuleEffects } from "./inspection";
export {
  emptyFloorDraft,
  installedFurnishing,
  extendFurnishing,
  forFloorLock,
  floorAuthority,
  floorContext,
  floorPrograms,
  capacity,
} from "./catalog";
export type { FloorCatalog, FloorManifest } from "./catalog";
export type { FloorLimits } from "./planning";
export type { StockJob, FloorOperations } from "./placement";
export { publishedFloorOwners, useScope } from "./membership";

/** @param journal - Writer that owns this attempt.
 * @param snapshot - Original immutable publication or recovery base.
 * @returns Whether its evidence remains current, ignoring receipt-only cursor advances. */
function currentFloor(journal: WorldJournal, { head, view }: GenerationSnapshot) {
  const live = journal.head();
  return (
    live.world === head.world &&
    live.timeline === head.timeline &&
    live.writerEpoch === head.writerEpoch &&
    live.revision === head.revision &&
    live.catalog === head.catalog &&
    journal.read() === view
  );
}

/** Read-only diagnostics are emitted after a live receipt or an independently verified restore. */
type InspectFloor = (evidence: GenerationEvidence) => void | Promise<void>;

/** @param edition - Verified catalog including any independent provider contributions.
 * @param operations - Independently linked measurement and proposal ports.
 * @param limits - Host-only genesis and joint search bounds.
 * @returns A trusted entry for the shared installed World.Generate gateway. */
export function furnishingCapability(
  edition: FloorCatalog,
  operations: FloorOperations,
  limits: FloorLimits & { readonly inspect?: InspectFloor } = {},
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
  options: GenerationCoordinatorOptions &
    FloorLimits & { readonly edition?: FloorCatalog; readonly inspect?: InspectFloor } = {},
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
  const planGoals = goalAlternativesPlanner(metadata, edition.goals, capacity, 4096, {
    requiredInterfaces: new Map([[p.seatedUse, edition.station]]),
  });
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
  type Proof = {
    readonly proposal: Proposal;
    readonly workflow?: Installation["workflow"];
    readonly roles: readonly Furnishing[];
    readonly data: Installation;
    readonly existing: boolean;
    readonly constructive: ExpandedConstructiveGoals;
    ruleEffects?: readonly AppliedRuleEffect[];
  };
  type Branch = FloorBranch & { readonly existing: boolean; readonly roots: number };
  type Retained = Awaited<ReturnType<typeof readFloor>> | undefined;
  const execution = resolveAlternatives<Furnishing, Branch, Retained, Proof>({
    specialist: "interior:furnishing",
    maxTrials: maxBranches,
    operation: ({ existing }) => (existing ? "generation.floor.reuse" : "generation.floor.measure"),
    retained: (branch) => branch.existing,
    metrics: ({ constructive: { ir }, roots }, branches, trials) => ({
      "scenurgy.floor.roles": ir.entities.length,
      "scenurgy.floor.trials": trials,
      "scenurgy.floor.derived_roles": ir.entities.length - roots,
      "scenurgy.floor.closure_work": branches.reduce(
        (n, branch) => n + branch.constructive.work,
        0,
      ),
      "scenurgy.floor.local_rules": ir.rules.length,
    }),
    expand: (ticket, _snapshot, delivery) => {
      // Rebuild against the new read root after a stale attempt. A new revision
      // must never replenish either the logical work or the physical trial limit.
      const plan = planFloorGoals(
        ticket.ir,
        edition,
        allowed,
        ticket.head.revision !== 0,
        (genesisTypes) =>
          planGoals(ticket.ir, delivery, genesisTypes, Math.max(1, Math.min(32, maxBranches))),
      );
      if (plan.kind === "Unresolved") return { branches: [], reason: plan.reason };
      return {
        branches: plan.branches.map((branch) => ({
          ...branch,
          existing: plan.existing,
          roots: ticket.ir.entities.length,
        })),
        reason: plan.reason,
      };
    },
    grant(branch, ticket): MutationGrant {
      const domains = branch?.domains ?? [];
      const names = (branch?.constructive.ir ?? ticket.ir).entities.map((role) => role.id);
      const roles = domains.flatMap((rows) => rows.slice(0, 1));
      const offers = domains.flat();
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: floorContext.continuity,
        genesisTypes: [...new Set(offers.map((r) => r.type))],
        subjectGenesis: [],
        destroyIds: [],
        roles: names,
        relationWrites: assignments(roles),
        closeScopes: offers.map((r) => useScope(r, edition)),
        assetBindings: offers.map((r) => ({
          owner: r.owner,
          frame: support.frame,
          provider: r.provider,
          packageDigest: r.packageDigest,
        })),
      };
    },
    async begin({ snapshot, signal }, { existing }) {
      if (snapshot.head.parent || snapshot.head.revision !== (existing ? 1 : 0))
        return refuse("IncompleteContext");
      // A reuse-only command has no genesis/placement authority. Remeasure
      // all previously installed owners and check the certified closed edges.
      const retained = existing ? await readFloor(journal, operations, signal, edition) : undefined;
      if (retained && !(await verifyUses(retained.roles, snapshot.view, edition)))
        return refuse("IncompleteContext");
      return { kind: "Witness", value: retained };
    },
    async evaluate({ snapshot, signal, observe }, { constructive, existing }, rows, retained) {
      const { ir } = constructive;
      const roles = retained?.roles ?? rows;
      const data =
        retained?.data ??
        (await measureFloor(
          snapshot.head,
          roles,
          operations,
          { signal, ...(observe && { observe }), current: () => currentFloor(journal, snapshot) },
          undefined,
          ir.scope,
        ));
      if (data.kind !== "Measured") return data;
      const result = bindFloor(
        ir,
        edition,
        { ...programs, constructive },
        snapshot,
        roles,
        data,
        signal,
        existing,
      );
      if (result.kind !== "Bound") return result;
      const proof = { roles, data, existing, constructive, workflow: data.workflow };
      if (existing)
        return {
          kind: "Witness",
          value: { ...proof, proposal: { bindings: result.bindings, events: [] } },
        };
      const uses = await certifyUses(roles, edition);
      signal.throwIfAborted();
      return {
        kind: "Witness",
        value: {
          ...proof,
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
        },
      };
    },
    verify: async ({ before, after, proposal, resultingCatalog }, { snapshot, signal }, trial) => {
      if (before !== snapshot.view || resultingCatalog !== metadata.lock) return false;
      const { roles, data, existing, constructive } = trial;
      const result = bindFloor(
        constructive.ir,
        edition,
        { ...programs, constructive },
        snapshot,
        roles,
        data,
        signal,
        existing,
        !!options.inspect,
      );
      if (
        result.kind !== "Bound" ||
        canonicalJson(result.bindings) !== canonicalJson(proposal.bindings)
      )
        return false;
      if (result.ruleEffects) trial.ruleEffects = result.ruleEffects;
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
    committed: (outcome, _context, trial) => {
      if (!options.inspect || !trial.ruleEffects) return;
      return options.inspect(
        structuredClone({
          expanded: trial.constructive,
          effects: floorRuleEffects(
            trial.ruleEffects,
            trial.constructive.ir,
            programs.programs,
            outcome.bindings,
            trial.existing ? [] : assignments(trial.roles),
          ),
          entities: floorEntities(journal.read(), trial.roles, outcome.bindings),
        }),
      );
    },
  });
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
  const roles = await Promise.all(
    objects.map(async (entity): Promise<Furnishing> => {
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
            (provider) =>
              provider.id === binding.recipe.provider && provider.outputs?.includes(type),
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
      const scope = useScope({ owner: entity.id, type }, edition);
      const certificate = view.completeness(scope);
      const authorizedAway =
        target &&
        certificate.kind === "closed" &&
        certificate.witness === (await useWitness(edition, scope, [target], true));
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
        ...(authorizedAway && { authorizedAway: true }),
      };
    }),
  );
  const data = await measureFloor(
    head,
    roles,
    operations,
    { signal, current: () => currentFloor(journal, { head, view }) },
    bindings,
  );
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
 * @param inspect - Optional consumer of retained entities after the independent check.
 * @param signal - Current view lifetime. @returns Displayable owners after a full safety check. */
export async function restoreFurnishing(
  journal: WorldJournal,
  operations: FloorOperations,
  signal: AbortSignal,
  supplied?: FloorCatalog,
  inspect?: InspectFloor,
) {
  const edition = await forFloorLock(journal.head().catalog, supplied);
  const { roles, data } = await readFloor(journal, operations, signal, edition);
  if (data.kind !== "Measured") throw Error("Floor readback incomplete: " + data.reason);
  if (inspect) {
    try {
      const reported = inspect(
        structuredClone({
          partial: true,
          effects: [],
          entities: floorEntities(journal.read(), roles),
        }),
      );
      if (reported)
        void reported.catch(() => {
          /* Ignore asynchronous diagnostic failures. */
        });
    } catch {
      /* Optional inspection is independent from the recovered World. */
    }
  }
  return roles;
}
