import {
  canonicalHash,
  canonicalJson,
  GenerationGateway,
  type DurableId,
} from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteFrame,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { EventBatch, WorldJournal } from "@scenurgy/world";
import { readIndexedRoadSite } from "../grade-replay";
import { readRetainedNativeRoad, retainedNativeRoadCurrent } from "../retained-native-curve-port";
import {
  nativePortal,
  nativePortalOwner,
  readNativePortalReceipt,
  stageNativePortalDraft,
} from "./contract";
import { buildStagedDeck, disjointDecks, type DeckEnd } from "./deck";

/** @param journal - Actual authoring or cold World. @param snap - Immutable root.
 * @param signal - Bound review lifetime. @returns A current-source predicate, never a lock. */
export const isCurrent = (journal: WorldJournal, snap: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && journal.head() === snap.head && journal.read() === snap.view;

type Deck = NonNullable<Awaited<ReturnType<typeof buildStagedDeck>>>;

/** @param value - Durable construction extension from a saved prior batch.
 * @returns A structurally inspectable JSON object, not an asserted record type. */
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

/** @param journal - Exact live/cold source. @param kit - Installed opt-in edition.
 * @param snapshot - Read captured before admission or F11. @param signal - Shared bound.
 * @param extension - Trusted cold read expects this exact fourth-batch initial asset;
 * no foreign appends or stage replacements can be swept into the old roster.
 * @param hydrology - The connector needs actual water, not only painted choices.
 * @returns All authorized original Site inventory and zero, one or two remeasured deck
 * bodies. This is a complete short history read, not a query accidentally truncated to two. */
export async function nativePortalRoster(
  journal: WorldJournal,
  kit: SiteInstallation,
  snapshot: GenerationSnapshot,
  signal: AbortSignal,
  extension?: { readonly owner: DurableId; readonly birth: EventBatch },
  hydrology = false,
) {
  signal.throwIfAborted();
  const { head, view } = snapshot;
  const active = () => isCurrent(journal, snapshot, signal);
  const [site, extra] = view.byType(siteRoot, undefined, 2);
  const terrain = site && view.asset(site.id);
  const pin = kit.metadata.packPin(nativePortal.namespace);
  if (
    !active() ||
    head.catalog !== kit.metadata.lock ||
    head.revision < 1 ||
    head.revision > (extension ? 4 : 3) ||
    !site ||
    extra ||
    site.status !== "live" ||
    !terrain ||
    terrain.frame !== siteFrame ||
    terrain.recipe.catalog !== head.catalog ||
    journal.birthBatch(terrain.owner)?.revision !== 1 ||
    !pin ||
    (head.parent && head.parent.revision !== head.revision)
  )
    return;

  if (
    extension &&
    (head.revision !== 4 ||
      journal.batchAtRevision(4) !== extension.birth ||
      journal.birthBatch(extension.owner) !== extension.birth ||
      view.entity(extension.owner)?.status !== "live" ||
      !view.asset(extension.owner))
  )
    return;
  const stages: { born: EventBatch; owner: DurableId }[] = [];
  // Check the complete fixed-size history before building anything. An unrelated
  // revision or overlaid Asset.Bind cannot masquerade as another portal stage.
  for (let revision = 2; revision <= Math.min(3, head.revision); revision++) {
    const born = journal.batchAtRevision(revision);
    const owner = born?.outcome.bindings[nativePortal.role];
    if (
      !born ||
      !owner ||
      born.world !== head.world ||
      born.catalog !== head.catalog ||
      born.priorRevision !== revision - 1 ||
      born.events.length !== 2 ||
      journal.birthBatch(owner) !== born ||
      owner !== nativePortalOwner(born.outcome.hash) ||
      view.entity(owner)?.status !== "live" ||
      view.asset(owner)?.recipe.provider !== nativePortal.provider
    )
      return;
    const terminal =
      born.timeline === head.timeline
        ? journal.receipt(born.outcome.commandId)
        : journal.inheritedReceipt(born.timeline, born.outcome.commandId);
    if (
      terminal?.kind !== "Committed" ||
      !terminal.admission ||
      terminal.firstSequence !== born.firstSequence ||
      terminal.cursor > head.commandCursor ||
      canonicalJson(terminal.outcome) !== canonicalJson(born.outcome)
    )
      return;
    stages.push({ born, owner });
  }
  const source = await readIndexedRoadSite(journal, kit, active, signal, true, hydrology);
  if (!source || !active() || source.plan.districts?.length) return;
  const allowed = new Set([terrain.owner, ...source.plan.placed.map(({ id }) => "site:" + id)]);
  stages.forEach(({ owner }) => allowed.add(owner));
  if (extension) allowed.add(extension.owner);
  const inventory = view.occupancy(terrain.frame, 100);
  if (
    inventory.reservations.length ||
    inventory.assets.length !== allowed.size ||
    inventory.assets.some(({ owner }) => !allowed.has(owner))
  )
    return;

  const decks: Deck[] = [];
  for (const { born, owner } of stages) {
    const stored = view.asset(owner);
    const construction = stored?.recipe.construction;
    const raw = record(construction) && construction.routeConnect;
    if (
      !stored ||
      !record(raw) ||
      raw.version !== 1 ||
      raw.source !== terrain.owner ||
      raw.sourceRecipe !== terrain.recipe.digest ||
      !record(raw.demand)
    )
      return;
    const demand = readNativePortalReceipt(raw.demand);
    if (!demand) return;
    // Verify the exact admitted input that created this owner (also when the reader
    // runs on a Continue child). Do not normalize it under the newer world revision.
    const prior = { ...head, timeline: born.timeline, revision: born.priorRevision };
    const original = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
      stageNativePortalDraft(prior, born.outcome.commandId, demand),
    );
    if (original.kind !== "Admitted" || original.hash !== born.outcome.hash || !active()) return;
    const rebuilt = await buildStagedDeck(
      head,
      pin.digest,
      original.hash,
      terrain,
      source,
      demand,
      signal,
    );
    if (
      !rebuilt ||
      !active() ||
      decks.some((deck) => !disjointDecks(deck, rebuilt)) ||
      canonicalJson(rebuilt.asset) !== canonicalJson(stored) ||
      canonicalJson(rebuilt.proposal.bindings) !== canonicalJson(born.outcome.bindings) ||
      canonicalJson(rebuilt.proposal.events) !== canonicalJson(born.events)
    )
      return;
    decks.push(rebuilt);
  }
  return { terrain, source, pin: pin.digest, decks };
}

/** A purposeful end selector on a real birth and exact recipe. Naming an old
 * route ID is not permission to replace it or to consume an already bound end. */
export interface SelectedStagedEnd {
  readonly owner: DurableId;
  readonly recipe: string;
  readonly end: DeckEnd;
}

/** @param journal - The same live or cold World supplying both verified bodies.
 * @param kit - Exact opt-in linked stock. @param picks - Ordered distinct old owners and ends.
 * @param signal - Common review lifetime. @returns Actual retained stock leases and a witness
 * bound to one exact immutable World. These are evidence, not a connector publication grant. */
export async function collectNativePortalPair(
  journal: WorldJournal,
  kit: SiteInstallation,
  picks: readonly [SelectedStagedEnd, SelectedStagedEnd],
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot();
  if (snapshot.head.revision !== 3 || picks[0].owner === picks[1].owner) return;
  // The caller can hold mutable JSON. Snapshot its scalar selections before the
  // first asynchronous read, just as stock certificates snapshot native meshes.
  const selected = picks.map(({ owner, recipe, end }) => Object.freeze({ owner, recipe, end }));
  const roster = await nativePortalRoster(journal, kit, snapshot, signal);
  if (!roster || roster.decks.length !== 2) return;
  const ports = [];
  for (const pick of selected) {
    if (pick.end !== "negative" && pick.end !== "positive") return;
    const stage = roster.decks.find(({ owner }) => owner === pick.owner);
    if (!stage || stage.asset.recipe.digest !== pick.recipe) return;
    const token = await readRetainedNativeRoad(
      journal,
      pick.owner,
      async (source, owner) =>
        source === journal && owner === stage.owner && isCurrent(journal, snapshot, signal)
          ? stage
          : undefined,
      signal,
    );
    if (!token) return;
    ports.push({ token, end: pick.end, cut: stage.cuts[pick.end] });
  }
  const [a, b] = ports;
  if (!a || !b || a.token.birth === b.token.birth) return;
  const witness = await canonicalHash({
    policy: "native-staged-mouths/1",
    terrain: roster.terrain.recipe.digest,
    ends: [a, b].map(({ token, end, cut }) => ({ receipt: token.receipt, end, cut })),
  });
  return isCurrent(journal, snapshot, signal) &&
    retainedNativeRoadCurrent(journal, a.token) &&
    retainedNativeRoadCurrent(journal, b.token)
    ? { terrain: roster.terrain.owner, ends: [a, b] as const, witness }
    : undefined;
}
