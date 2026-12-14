import { canonicalJson, GenerationGateway, type GenerationIR } from "@scenurgy/contracts";
import type {
  GenerationAttemptContext,
  GenerationExecution,
  InstalledLayoutRegistry,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import { deploymentHost } from "../../installed";
import { nativePortalCatalog } from "../../site/native-portals.edition";
import { siteForLock } from "../../site-installation";
import {
  nativePortal,
  nativePortalOwner,
  readNativePortalDemand,
  stageNativePortalDraft,
} from "./contract";
import { collectNativePortalPair, isCurrent, nativePortalRoster } from "./custody";
import { buildStagedDeck, disjointDecks } from "./deck";
import type { SelectedStagedEnd } from "./custody";

type GenerationReview = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;

/** @returns The only catalog linked for staged native portal ownership. */
export const nativePortalSite = () => siteForLock(nativePortalCatalog);

/** @param ir - Admitted request. @returns Whether this contribution owns its operation. */
export const isNativePortalStage = (ir: GenerationIR) =>
  ir.constraints.some(
    ({ expression }) => expression.kind === "call" && expression.op === nativePortal.operation,
  );

/** @param journal - Exact writer-backed ordinary Site. @param kit - Its pinned edition.
 * @param snapshot - Capture used for this independent measurement. @param ir - Admitted stage input.
 * @param hash - Canonical intent. @param signal - Common fence.
 * @returns New physically disjoint append and retained owners, or no candidate. */
async function measureStage(
  journal: WorldJournal,
  kit: SiteInstallation,
  snapshot: GenerationAttemptContext["snapshot"],
  ir: GenerationIR,
  hash: string,
  signal: AbortSignal,
) {
  const demand = readNativePortalDemand(ir),
    { head } = snapshot;
  if (!demand || head.parent || head.revision !== ir.expectedRevision) return;
  const canonical = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    stageNativePortalDraft(head, ir.commandId, demand),
  );
  if (canonical.kind !== "Admitted" || canonical.hash !== hash) return;
  const found = await nativePortalRoster(journal, kit, snapshot, signal);
  if (!found || found.decks.length !== head.revision - 1) return;
  const next = await buildStagedDeck(
    head,
    found.pin,
    hash,
    found.terrain,
    found.source,
    demand,
    signal,
  );
  if (
    !next ||
    !isCurrent(journal, snapshot, signal) ||
    found.decks.some((deck) => !disjointDecks(deck, next))
  )
    return;
  return { next, retained: [found.terrain.owner, ...found.decks.map(({ owner }) => owner)] };
}

/** @param journal - Existing Site/F11 writer. @param kit - Exact linked deployment.
 * @param base - All ordinary Site operations. @returns One clipped contribution.
 * It grants just the additional Asset.Bind; generation cannot destroy or replace older decks. */
export function withNativePortalStages(
  journal: WorldJournal,
  kit: SiteInstallation,
  base: GenerationExecution,
  catalog = nativePortalCatalog,
): GenerationExecution {
  const pin = kit.metadata.packPin(nativePortal.namespace);
  if (!pin || kit.metadata.lock !== catalog) throw Error("Unlinked native portal stock");
  return {
    specialist: "site:composition",
    authorize(ticket, snapshot, delivery) {
      if (!isNativePortalStage(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
      const { head, view } = snapshot;
      if (
        head.parent ||
        head.catalog !== catalog ||
        head.revision !== ticket.ir.expectedRevision ||
        !readNativePortalDemand(ticket.ir) ||
        view.entity(nativePortalOwner(ticket.intent.hash))
      )
        return;
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: ticket.ir.context.continuity,
        roles: [nativePortal.role],
        genesisTypes: [nativePortal.type],
        subjectGenesis: [],
        destroyIds: [],
        relationWrites: [],
        assetBindings: [
          {
            owner: nativePortalOwner(ticket.intent.hash),
            frame: siteFrame,
            provider: nativePortal.provider,
            packageDigest: pin.digest,
          },
        ],
      };
    },
    async solve(context) {
      if (!isNativePortalStage(context.ticket.ir)) return base.solve(context);
      const { snapshot, ticket, signal } = context;
      const checked = await measureStage(
        journal,
        kit,
        snapshot,
        ticket.ir,
        ticket.intent.hash,
        signal,
      );
      return checked
        ? { kind: "Candidate", proposal: checked.next.proposal }
        : { kind: "Unresolved", reason: "RejectedAssignment" };
    },
    async verify(candidate, context) {
      if (!isNativePortalStage(context.ticket.ir)) return base.verify(candidate, context);
      const { snapshot, ticket, signal } = context;
      if (candidate.before !== snapshot.view || candidate.resultingCatalog !== catalog)
        return false;
      // F11 rereads previously retained owners and both original terrain streams independently.
      // No Worker, review snapshot or solver-emitted buffer is its authority.
      const measured = await measureStage(
        journal,
        kit,
        snapshot,
        ticket.ir,
        ticket.intent.hash,
        signal,
      );
      return (
        !!measured &&
        canonicalJson(candidate.proposal) === canonicalJson(measured.next.proposal) &&
        measured.retained.every(
          (owner) => candidate.before.asset(owner) === candidate.after.asset(owner),
        ) &&
        canonicalJson(candidate.after.asset(measured.next.owner)) ===
          canonicalJson(measured.next.asset)
      );
    },
    committed(outcome, context) {
      if (!isNativePortalStage(context.ticket.ir)) return base.committed?.(outcome, context);
    },
  };
}

/** @param kit - Exact edition. @returns One contribution selected by the ordinary host registry. */
function layout(kit: SiteInstallation): InstalledLayoutCapability {
  return {
    catalog: nativePortalCatalog,
    open: (journal, trace) =>
      siteGeneration(journal, undefined, {
        installation: kit,
        recordConstraints: true,
        ...trace,
        compose: (base) => withNativePortalStages(journal, kit, base),
        requireGenerationReview: ({ ir }) => isNativePortalStage(ir),
        finalizeUnpublishedReview: ({ ir }) => isNativePortalStage(ir),
      }),
  };
}

/** Optional host link; no default menus, side writer or active stock changes. */
export const nativePortalGeneration = deploymentHost([
  async () => ({
    id: "reviewed-native-portal-staging",
    requires: ["settlement"],
    async layouts() {
      return [layout(await nativePortalSite())];
    },
  }),
]);

/** @param journal - Same immutable witness used for ordinary dispatch.
 * @param command - Exact World.Generate payload to review. @param signal - Review lifetime.
 * @returns Review of one deck only; grants no connector or edits to old owners. */
export async function reviewStageNativePortal(
  journal: WorldJournal,
  command: string,
  signal: AbortSignal,
): Promise<GenerationReview | undefined> {
  return reviewPortalStage(journal, await nativePortalSite(), command, signal);
}

/** @param journal - Same trusted writer. @param kit - Its exact versioned contribution.
 * @param command - Canonical demand to review. @param signal - Current lease.
 * @returns Opt-in review of just one new immutable deck, including combined editions. */
export async function reviewPortalStage(
  journal: WorldJournal,
  kit: SiteInstallation,
  command: string,
  signal: AbortSignal,
): Promise<GenerationReview | undefined> {
  const before = journal.snapshot();
  if (
    before.head.catalog !== kit.metadata.lock ||
    before.head.parent ||
    (before.head.revision !== 1 && before.head.revision !== 2)
  )
    return;
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(before.head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted" || !isNativePortalStage(admitted.ir)) return;
  const staged = await measureStage(journal, kit, before, admitted.ir, admitted.hash, signal);
  if (staged && isCurrent(journal, before, signal))
    return Object.freeze({ command, ...before, hash: admitted.hash, ir: admitted.ir });
  return undefined;
}

/** @param journal - Same exact opt-in World at two decks. @param picks - Ordered selected births.
 * @param signal - Lifetime of both retained cuts. @returns An evidence pair, with no available connector writer. */
export async function readNativePortalPair(
  journal: WorldJournal,
  picks: readonly [SelectedStagedEnd, SelectedStagedEnd],
  signal: AbortSignal,
) {
  if (journal.head().catalog !== nativePortalCatalog) return;
  const kit = await nativePortalSite();
  return collectNativePortalPair(journal, kit, picks, signal);
}
