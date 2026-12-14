import {
  canonicalHash,
  canonicalJson,
  ContractFault,
  freezeData,
  parseDurableId,
  type DurableId,
} from "@scenurgy/contracts";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import { planSiteFrontier } from "@scenurgy/settlement-pack/frontier";
import {
  captureSettlementDemand,
  planRegionalDiscoveryScope,
  regionalSettlementCapability,
} from "@scenurgy/settlement-pack/regional-discovery";
import {
  restoreSite,
  selectSiteRegionalContinuation,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type AssetBinding, type WorldJournal } from "@scenurgy/world";
import { readRegionalReservation } from "../regional-reservations";
import { routeConnect } from "../transport/native-connect-contract";
import { houseRole } from "./regional-lot-binding";
import {
  readRetainedRegionalPairProfile,
  retainedRegionalPairEdition,
} from "./regional-pair-profile";
import { exactNativeWindowPolicy, matchScopedWindowHold } from "./regional-window-hold";
import {
  hasScopedWindowWrite,
  hasScopedRepeatWrite,
  readScopedWindowHoldWitness,
  windowWriteHead,
} from "./regional-window-write-contract";
import { scopedContinuationBudgetCatalog } from "./scoped-continuation.edition";

const prefixLimit = 16;
const occupancyLimit = 64;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const needsInput = { kind: "Unresolved", reason: "NeedsInput" } as const;
const object = (v: unknown): v is Readonly<Record<string, unknown>> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const same = (a: unknown, b: unknown) => canonicalJson(a ?? null) === canonicalJson(b ?? null);

/** Decode only an adjacent point. The new policy compiles its entire scope. */
function point(raw: unknown): Cell | undefined {
  if (!Array.isArray(raw) || raw.length !== 2) return;
  const [x, z] = raw as readonly unknown[];
  if (
    typeof x === "number" &&
    typeof z === "number" &&
    Number.isSafeInteger(x) &&
    Number.isSafeInteger(z)
  )
    return [x, z];
  return undefined;
}

type RetainedHold = NonNullable<Awaited<ReturnType<typeof readRegionalReservation>>>;
type ScopedWitness = NonNullable<ReturnType<typeof readScopedWindowHoldWitness>>;

/** Reopen exact co-birth custody from the indexed native owners. This is not
 * geometric verification, and these records are not legal F11 inputs. */
async function readBirth(
  journal: WorldJournal,
  hold: RetainedHold,
  witness: ScopedWitness,
  carrier: DurableId,
  residents: readonly AssetBinding[],
) {
  let id: DurableId;
  try {
    id = parseDurableId(witness.command + ":pair", "/scoped-release/pair");
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
  const { head, view } = journal.snapshot();
  const terminal = head.parent
    ? journal.inheritedReceipt(head.parent.timeline, id)
    : journal.receipt(id);
  if (!residents.length)
    return terminal?.kind !== "Committed" ? { kind: "Held" as const } : undefined;
  const [a, b] = residents;
  if (!a || !b || residents.length !== 2) return;
  const born = journal.birthBatch(a.owner);
  const road = born?.outcome.bindings[routeConnect.role],
    dwelling = born?.outcome.bindings[houseRole];
  if (
    !born ||
    !road ||
    !dwelling ||
    road === dwelling ||
    born.outcome.commandId !== id ||
    !terminal ||
    terminal.kind !== "Committed" ||
    terminal !== journal.admittedBatch(born) ||
    born.priorRevision !== hold.claims[0]?.verifiedRevision ||
    journal.birthBatch(b.owner) !== born ||
    residents.some(({ owner }) => owner !== road && owner !== dwelling)
  )
    return;
  const seal = born.events.find((event) => event.kind === "Constraint.Append");
  const selected = hold.proof.selected;
  const profile = object(selected) && readRetainedRegionalPairProfile(selected.retaining);
  if (
    seal?.kind !== "Constraint.Append" ||
    seal.constraint.owner !== carrier ||
    seal.constraint.intent !== born.outcome.hash ||
    !object(selected) ||
    !profile
  )
    return;
  const data = seal.constraint.data;
  if (
    data.edition !== retainedRegionalPairEdition ||
    data.hold !== hold.edge ||
    data.output !== profile.output ||
    data.qualification !== selected.qualification ||
    !object(data.road) ||
    !object(data.house) ||
    data.road.asset !== road ||
    data.house.asset !== dwelling ||
    (await canonicalHash(data)) !== seal.constraint.digest
  )
    return;
  for (const asset of residents) {
    const use = view.reservationUse(asset.owner);
    const member = asset.owner === road ? data.road : data.house;
    if (
      !use ||
      view.entity(asset.owner)?.status !== "live" ||
      use.obligation !== hold.edge ||
      member.recipe !== asset.recipe.digest ||
      !same(member.use, use) ||
      asset.recipe.dependencyFingerprint !== born.outcome.hash ||
      !born.events.some((e) => e.kind === "Asset.Bind" && same(e.binding, asset)) ||
      !born.events.some((e) => e.kind === "Reservation.Use" && same(e.use, use))
    )
      return;
  }
  return {
    kind: "Built" as const,
    road,
    dwelling,
    revision: born.revision,
    receipt: terminal.cursor,
  };
}

/** @param journal - The exact original or cold retained World.
 * @param kit - Independently installed charter and source decoder.
 * @param signal - Current read lifetime.
 * @returns A strict debit census, never vacancy or write permission.
 * Reservation fragments spend one slot immediately, including canceled builds.
 * A capped/incomplete frame or mismatching immutable claim returns unknown. */
export async function readScopedRegionalLedger(
  journal: WorldJournal,
  kit: SiteInstallation,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const { head, view } = journal.snapshot();
  const current = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const oneShot = hasScopedWindowWrite(kit.metadata);
  const repeat = hasScopedRepeatWrite(kit.metadata);
  if (
    head.catalog !== kit.metadata.lock ||
    (!oneShot && !repeat && head.catalog !== scopedContinuationBudgetCatalog)
  )
    return { kind: "Unresolved", reason: "Unsupported" } as const;
  if (head.commandCursor > prefixLimit) return incomplete;
  try {
    const inventory = view.occupancy(siteFrame, occupancyLimit);
    const [terrain, extra] = view.byType(siteRoot, undefined, 2);
    const carrier = terrain && view.asset(terrain.id);
    if (!carrier || extra || terrain.status !== "live" || !inventory.assets.includes(carrier))
      return incomplete;
    const genesis = journal.birthBatch(carrier.owner);
    if (!genesis || !journal.admittedBatch(genesis)) return incomplete;
    const preserved = await restoreSite(journal, undefined, kit).catch(() => undefined);
    signal.throwIfAborted();
    if (!current()) return stale;
    if (!preserved) return incomplete;
    const charter = preserved.continuationPolicies;
    if (!charter) return needsInput;
    const allowance = oneShot ? { id: "one-shot/v1", maxEdges: 1 } : charter.releaseBudget;
    if (!allowance) return needsInput;
    const byHold = new Map<DurableId, number>();
    for (const { obligation } of inventory.reservations)
      byHold.set(obligation, (byHold.get(obligation) ?? 0) + 1);
    if (byHold.size > allowance.maxEdges) return incomplete;
    const residents = new Map<DurableId, AssetBinding[]>();
    for (const asset of inventory.assets) {
      if (asset === carrier) continue;
      const used = view.reservationUse(asset.owner);
      if (!used || !byHold.has(used.obligation)) return incomplete;
      const group = residents.get(used.obligation) ?? [];
      group.push(asset);
      residents.set(used.obligation, group);
    }
    const entries = [];
    if (byHold.size) {
      const field = planSiteFrontier(preserved.request, preserved.plan, kit.stock, kit);
      if (field.kind !== "Planned") return incomplete;
      const observed = new Set<string>();
      for (const [id, count] of byHold) {
        const kept = await readRegionalReservation(journal, id, kit.metadata);
        const witness = readScopedWindowHoldWitness(kept?.proof.scopedWindowRelease);
        const signed = kept?.proof.scope;
        const revision = kept?.claims[0]?.verifiedRevision;
        const batch = revision === undefined ? undefined : journal.batchAtRevision(revision);
        if (
          !kept ||
          !witness ||
          repeat !== (witness.repeat !== undefined) ||
          !batch ||
          kept.claims.length !== count ||
          observed.has(witness.edge) ||
          batch.outcome.commandId !== witness.command + ":reserve" ||
          kept.claims.some(({ owner }) => owner !== carrier.owner) ||
          !object(signed) ||
          !object(signed.edge) ||
          !object(kept.proof.selected)
        )
          return incomplete;
        // An event-only legacy archive is not a current terminal. Reopen the
        // exact historical read facade; never manufacture a detached writer.
        const boundary = journal.readPublicationBoundary(batch, "before", prefixLimit);
        if (!boundary || !same(windowWriteHead(boundary.source.head()), witness.source))
          return incomplete;
        const lower = point(signed.edge.lower),
          upper = point(signed.edge.upper);
        if (!lower || !upper) return incomplete;
        const clause = selectSiteRegionalContinuation(charter, [lower, upper]);
        if (clause.kind !== "Selected") return incomplete;
        const policy = exactNativeWindowPolicy(clause, field.plan.style);
        const scope = planRegionalDiscoveryScope(
          policy.discovery,
          clause.origin,
          regionalSettlementCapability,
          clause.edge,
        );
        const input = captureSettlementDemand(policy.demand),
          profile = readRetainedRegionalPairProfile(kept.proof.selected.retaining);
        if (
          scope.kind !== "Scoped" ||
          !input ||
          !profile ||
          !same(scope, signed) ||
          !same(input, kept.proof.demand) ||
          !(await matchScopedWindowHold(
            witness,
            field,
            carrier.recipe.digest,
            charter,
            scope,
            input,
            profile,
            signal,
          ))
        )
          return incomplete;
        const birth = await readBirth(
          journal,
          kept,
          witness,
          carrier.owner,
          residents.get(id) ?? [],
        );
        if (!current()) return stale;
        if (!birth) return incomplete;
        observed.add(witness.edge);
        entries.push({
          edge: witness.edge,
          endpoints: clause.edge,
          hold: id,
          reserveRevision: batch.revision,
          ...birth,
        });
      }
      entries.sort((a, b) => a.reserveRevision - b.reserveRevision);
    }
    if (!current()) return stale;
    return freezeData({
      kind: "Counted" as const,
      author: allowance.id,
      maxEdges: allowance.maxEdges,
      remaining: allowance.maxEdges - entries.length,
      extent: charter.base.policy.regions,
      entries,
    });
  } catch (error) {
    signal.throwIfAborted();
    if (!current()) return stale;
    if (error instanceof WorldFault || error instanceof ContractFault) return incomplete;
    throw error;
  }
}
