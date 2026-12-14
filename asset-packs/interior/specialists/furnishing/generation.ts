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
import type {
  AssetBinding,
  Proposal,
  MutationGrant,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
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
import {
  certifyUses,
  recordFloorOwners,
  useScope,
  useWitness,
  verifyUses,
  visibleFloor,
} from "./membership";
import { assignments, bindFloor } from "./semantics";
import { floorEntities, floorRuleEffects } from "./inspection";
import { floorInventory, joinStock } from "./retained";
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

/** @param before - Exact immutable projection against which authority was issued.
 * @param roles - Complete joined use graph, including unselected neighbors.
 * @param data - Independently measured poses, preserved recipes and contact evidence.
 * @param edition - Installed membership contract. @returns Only the proven delta.
 * Closing an unchanged scope is observable, so emit certificates only for changed memberships.
 * An existing binding is compared at F11 and never rewritten, even when it anchors new geometry. */
async function floorEvents(
  before: WorldView,
  roles: readonly Furnishing[],
  data: Installation,
  edition: FloorCatalog,
): Promise<Proposal["events"]> {
  const fresh = roles.filter((r) => !before.entity(r.owner));
  const edges = assignments(roles).filter(
    (e) =>
      !before
        .relations(e.from, e.relation, "out", undefined, capacity + 1)
        .some((old) => old.to === e.to),
  );
  const scopes = (await certifyUses(roles, edition)).filter(({ scope, witness }) => {
    const old = before.completeness(scope);
    return old.kind !== "closed" || old.witness !== witness;
  });
  return [
    ...fresh.map((r) => ({
      kind: "Entity.Genesis" as const,
      entity: { id: r.owner, types: [r.type] },
    })),
    ...edges.map((edge) => ({ kind: "Relation.Add" as const, edge })),
    ...fresh.map((r) => {
      const binding = data.bindings.get(r.role);
      if (!binding) throw Error("Missing measured binding");
      return { kind: "Asset.Bind" as const, binding };
    }),
    ...scopes.map((evidence) => ({ kind: "Scope.Close" as const, evidence })),
  ];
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
 * @param journal - Target root with complete, bounded frame occupancy available.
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
    requiredInterfaces: new Map(edition.requiredInterfaces),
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
    readonly selected?: ReadonlyMap<string, Furnishing["owner"]>;
    readonly constructive: ExpandedConstructiveGoals;
    ruleEffects?: readonly AppliedRuleEffect[];
  };
  type Branch = FloorBranch & { readonly roots: number };
  type Retained = Awaited<ReturnType<typeof readFloor>> | undefined;
  const execution = resolveAlternatives<Furnishing, Branch, Retained, Proof>({
    specialist: "interior:furnishing",
    maxTrials: maxBranches,
    // A joint trial can fail on an earlier role. Do not wait for its full
    // suffix product before advancing that role within the same allowance.
    traversal: "spread",
    operation: ({ existing }) => (existing ? "generation.floor.reuse" : "generation.floor.measure"),
    retained: (branch) => branch.existing,
    metrics: ({ constructive: { ir }, roots }, branches, trials, proof) => ({
      "scenurgy.floor.retained":
        proof?.roles.filter(
          (r) =>
            !proof.proposal.events.some(
              (e) => e.kind === "Entity.Genesis" && e.entity.id === r.owner,
            ),
        ).length ?? 0,
      "scenurgy.floor.roles": ir.entities.length,
      "scenurgy.floor.trials": trials,
      "scenurgy.floor.derived_roles": ir.entities.length - roots,
      "scenurgy.floor.closure_work": branches.reduce(
        (n, branch) => n + branch.constructive.work,
        0,
      ),
      "scenurgy.floor.local_rules": ir.rules.length,
    }),
    expand: (ticket, snapshot, delivery) => {
      // Rebuild against the new read root after a stale attempt. A new revision
      // must never replenish either the logical work or the physical trial limit.
      let plan: ReturnType<typeof planFloorGoals>;
      try {
        plan = planFloorGoals(ticket.ir, edition, allowed, snapshot.view, (genesisTypes) =>
          planGoals(ticket.ir, delivery, genesisTypes, Math.max(1, Math.min(32, maxBranches))),
        );
      } catch (error) {
        if (error instanceof WorldFault && error.code === "BudgetExceeded")
          return { branches: [], reason: "BudgetExceeded" };
        throw error;
      }
      if (plan.kind === "Unresolved") return { branches: [], reason: plan.reason };
      return {
        branches: plan.branches.map((branch) => ({
          ...branch,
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
      const fresh = offers.filter((row) => !row.retained);
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: floorContext.continuity,
        genesisTypes: [...new Set(fresh.map((r) => r.type))],
        subjectGenesis: [],
        destroyIds: [],
        roles: names,
        relationWrites: assignments(roles),
        closeScopes: offers.map((r) => useScope(r, edition)),
        assetBindings: fresh.map((r) => ({
          owner: r.owner,
          frame: support.frame,
          provider: r.provider,
          packageDigest: r.packageDigest,
        })),
      };
    },
    async begin({ snapshot, signal }) {
      if (snapshot.head.parent) return refuse("IncompleteContext");
      const { objects } = floorInventory(snapshot.view, edition);
      let retained: Retained;
      try {
        retained = objects.length
          ? await readFloor(journal, operations, signal, edition)
          : undefined;
      } catch (error) {
        // A legitimate relation can acquire an owner outside the installed floor. It supplies
        // no contact or complete member proof. Worker errors and writer fences still propagate.
        if (error instanceof FloorReadbackUnavailable) return refuse("IncompleteContext");
        throw error;
      }
      if (retained?.data.kind === "Unresolved") return retained.data;
      if (retained && !(await verifyUses(retained.roles, snapshot.view, edition)))
        return refuse("IncompleteContext");
      return { kind: "Witness", value: retained };
    },
    async evaluate({ snapshot, signal, observe }, { constructive, existing }, rows, retained) {
      const { ir } = constructive;
      const roles = existing ? retained?.roles : joinStock(rows, retained?.roles ?? []);
      if (!roles) return refuse("RejectedAssignment");
      const selected = existing ? undefined : new Map(rows.map((r) => [r.role, r.owner]));
      const kept = new Map(
        roles.flatMap((r) => {
          const binding = snapshot.view.asset(r.owner);
          return binding ? [[r.role, binding] as const] : [];
        }),
      );
      const data =
        existing && retained
          ? retained.data
          : await measureFloor(
              snapshot.head,
              roles,
              operations,
              edition.canReadFloor,
              {
                signal,
                ...(observe && { observe }),
                current: () => currentFloor(journal, snapshot),
              },
              kept.size ? kept : undefined,
              ir.scope,
              floorInventory(snapshot.view, edition).obstacles,
            );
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
        false,
        selected,
      );
      if (result.kind !== "Bound") return result;
      const events = existing ? [] : await floorEvents(snapshot.view, roles, data, edition);
      signal.throwIfAborted();
      return {
        kind: "Witness",
        value: {
          roles,
          data,
          existing,
          constructive,
          workflow: data.workflow,
          ...(selected && { selected }),
          proposal: { bindings: result.bindings, events },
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
        trial.selected,
      );
      if (
        result.kind !== "Bound" ||
        canonicalJson(result.bindings) !== canonicalJson(proposal.bindings)
      )
        return false;
      if (result.ruleEffects) trial.ruleEffects = result.ruleEffects;
      const expected = existing ? [] : await floorEvents(before, roles, data, edition);
      if (
        canonicalJson(expected) !== canonicalJson(proposal.events) ||
        (!expected.length && before !== after)
      )
        return false;
      for (const r of roles) {
        const entity = after.entity(r.owner),
          bound = after.asset(r.owner),
          prior = before.asset(r.owner);
        if (
          entity?.status !== "live" ||
          entity.types.length !== 1 ||
          entity.types[0] !== r.type ||
          !bound ||
          (prior && (prior !== bound || before.entity(r.owner) !== entity)) ||
          canonicalJson(bound) !== canonicalJson(data.bindings.get(r.role))
        )
          return false;
      }
      return verifyUses(roles, after, edition);
    },
    committed: (outcome, _context, trial) => {
      recordFloorOwners(journal, outcome, trial.roles);
      if (!options.inspect || !trial.ruleEffects) return;
      return options.inspect(
        structuredClone({
          expanded: trial.constructive,
          effects: floorRuleEffects(
            trial.ruleEffects,
            trial.constructive.ir,
            programs.programs,
            outcome.bindings,
            trial.proposal.events.flatMap((event) =>
              event.kind === "Relation.Add" ? [event.edge] : [],
            ),
          ),
          entities: floorEntities(journal.read(), trial.roles, outcome.bindings),
        }),
      );
    },
  });
  return new GenerationCoordinator(protocol, journal, execution, options);
}

/** A live object or its scoped service graph lacks enough evidence for this installation. */
class FloorReadbackUnavailable extends Error {}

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
  if (head.catalog !== metadata.lock) throw Error("Uninstalled floor catalog");
  const { objects, obstacles } = floorInventory(view, edition);
  if (!objects.length || objects.length > capacity)
    throw new FloorReadbackUnavailable("Invalid retained floor size");
  const bindings = new Map<Furnishing["role"], AssetBinding>();
  const roles = await Promise.all(
    objects.map(async (entity): Promise<Furnishing> => {
      const binding = view.asset(entity.id),
        type = parseSymbol(entity.types[0], "");
      // floorInventory checked the live owner, package pin, provider output and frame together.
      if (!binding) throw new FloorReadbackUnavailable("Missing retained construction");
      const role = parseLocalId(entity.id.slice("layout:".length), "");
      const rows = view.relations(entity.id, p.assigned, "in", undefined, 2);
      const target = rows[0]?.from,
        station = target && view.asset(target);
      if (
        rows.length > 1 ||
        (target &&
          (!station ||
            !objects.some((object) => object.id === target) ||
            !metadata.isSubtype(type, edition.member) ||
            !metadata.isSubtype(view.entity(target)?.types[0] ?? "", edition.station)))
      )
        throw new FloorReadbackUnavailable("Invalid retained station");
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
    edition.canReadFloor,
    { signal, current: () => currentFloor(journal, { head, view }) },
    bindings,
    undefined,
    obstacles,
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
