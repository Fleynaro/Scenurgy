import { canonicalHash, parseSymbol } from "@scenurgy/contracts";
import { floorPolicy as p } from "@scenurgy/interior-pack";
import type {
  CommandOutcome,
  RelationScope,
  ScopeEvidence,
  WorldJournal,
  WorldView,
} from "@scenurgy/world";
import { capacity, support } from "./catalog";
import type { FloorCatalog } from "./catalog";
import type { Furnishing } from "./demand";
import { assignments } from "./semantics";

type Owner = { readonly owner: Furnishing["owner"]; readonly type: string };

/** @param owner - Live committed or candidate floor role.
 * @param edition - Host-verified interface membership under this exact lock.
 * @returns Only the functional direction declared for its own type. */
export function useScope({ owner, type }: Owner, edition: FloorCatalog): RelationScope {
  const entry = edition.stock.find((row) => row.type === type);
  if (!entry) throw new Error("Unknown assignment interface");
  return { owner, relation: p.assigned, direction: entry.outgoing ? "out" : "in" };
}

/** @param snapshot - One exact immutable World cut. @param edition - Pinned eligible stock. @returns Inspectable objects and
 * their direct scoped uses. Hide everything on an incomplete or oversized survey.
 * Access to an owner alone never grants every edge touching its identity. */
export function visibleFloor(
  { head, view }: ReturnType<WorldJournal["snapshot"]>,
  edition: FloorCatalog,
) {
  const none = { entities: [], relations: [], subjects: [] };
  if (head.revision !== 1 || head.catalog !== edition.metadata.lock) return none;
  const objects = edition.stock.flatMap(({ type }) =>
    view.byType(type, undefined, capacity + 1).map((entity) => ({ type, entity })),
  );
  if (objects.length > capacity) return none;
  const entities = objects.map(({ entity }) => entity.id);
  const relations: RelationScope[] = [];
  for (const { entity, type } of objects) {
    if (
      entity.status !== "live" ||
      entity.types.length !== 1 ||
      !entity.id.startsWith("layout:") ||
      view.asset(entity.id)?.frame !== support.frame
    )
      return none;
    const directed = useScope({ owner: entity.id, type }, edition);
    const hits = view.relations(entity.id, p.assigned, directed.direction, undefined, capacity + 1);
    if (
      hits.length > capacity ||
      hits.some((edge) => !entities.includes(edge.from) || !entities.includes(edge.to))
    )
      return none;
    relations.push(directed);
  }
  return { entities, relations, subjects: [] };
}

/** @param edition - Exact policy and program lock. @param scope - Independently certified direct relation.
 * @param members - Sorted durable endpoints. @param away - Explicitly authorized signed orientation
 * for the single incoming use. Ordinary and earlier membership proofs retain their bytes. */
export const useWitness = (
  edition: FloorCatalog,
  scope: RelationScope,
  members: readonly string[],
  away = false,
) =>
  canonicalHash([
    edition.metadata.lock,
    support.frame,
    scope,
    members,
    ...(away ? [[p.useRule, "orientation", p.away]] : []),
  ]);

/**
 * @param roles - Complete fresh survey, with independently measured bindings.
 * @param edition - Pinned policy and spatial scope.
 * @returns Exact membership for each station and user, including an empty list.
 * A proof stays meaningful on a child timeline sharing the same immutable prefix.
 */
export async function certifyUses(
  roles: readonly Furnishing[],
  edition: FloorCatalog,
): Promise<ScopeEvidence[]> {
  const edges = assignments(roles);
  return Promise.all(
    roles.map(async (role) => {
      const scope = useScope(role, edition);
      const members = edges
        .flatMap((edge) =>
          scope.direction === "out"
            ? edge.from === scope.owner
              ? [edge.to]
              : []
            : edge.to === scope.owner
              ? [edge.from]
              : [],
        )
        .sort();
      return {
        scope,
        witness: await useWitness(edition, scope, members, role.authorizedAway),
      };
    }),
  );
}

/** @param roles - Original admitted identities. @param after - Actual joined candidate.
 * @param edition - Pinned policy. @returns Whether every outgoing and incoming index
 * agrees with the fresh assignment graph and its retained closure witness. */
export async function verifyUses(
  roles: readonly Furnishing[],
  after: WorldView,
  edition: FloorCatalog,
): Promise<boolean> {
  const claims = await certifyUses(roles, edition);
  const byOwner = new Map(roles.map((role) => [role.owner, role]));
  for (const { scope, witness } of claims) {
    const complete = after.completeness(scope);
    if (complete.kind !== "closed" || complete.witness !== witness) return false;
    const actual = after.relations(
      scope.owner,
      scope.relation,
      scope.direction,
      undefined,
      capacity + 1,
    );
    const members = actual.map((row) => (scope.direction === "in" ? row.from : row.to)).sort();
    if (
      (await useWitness(edition, scope, members, byOwner.get(scope.owner)?.authorizedAway)) !==
      witness
    )
      return false;
  }
  return true;
}

/**
 * @param journal - Freshly published writer, still held exclusively by the launch.
 * @param outcome - Exact object returned from this writer's successful F11 publication.
 * @returns Ordered visual identities for an immediate render demand. Grants no physics,
 * movement or read authority. An imported, replayed or stale launch must run the
 * independent physical recovery path instead of supplying a serialized outcome.
 */
export function publishedFloorOwners(journal: WorldJournal, outcome: CommandOutcome) {
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const receipt = journal.receipt(outcome.commandId);
  const batch = journal.batches(undefined, 1)[0];
  if (
    head.parent ||
    head.revision !== 1 ||
    outcome.revision !== head.revision ||
    receipt?.kind !== "Committed" ||
    receipt.outcome !== outcome ||
    batch?.outcome !== outcome ||
    batch.writerEpoch !== head.writerEpoch ||
    batch.catalog !== head.catalog
  )
    throw Error("Expected this writer's floor publication");
  // This is the initial, writer-verified genesis batch. Its actual event owners
  // cover all pinned providers, even ones installed after the built-in stock.
  const created = batch.events.flatMap((event) =>
    event.kind === "Entity.Genesis" ? [event.entity.id] : [],
  );
  const owners = Object.values(outcome.bindings).sort();
  if (!owners.length || new Set(owners).size !== owners.length || created.length !== owners.length)
    throw Error("Incomplete published owner list");
  return owners.map((owner) => {
    const entity = view.entity(owner);
    if (
      !entity ||
      entity.status !== "live" ||
      !created.includes(owner) ||
      view.asset(owner)?.frame !== support.frame
    )
      throw Error("Unexpected published owner");
    return { owner, type: parseSymbol(entity.types[0], "") };
  });
}
