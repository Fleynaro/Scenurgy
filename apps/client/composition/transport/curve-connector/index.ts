import {
  canonicalJson,
  GenerationGateway,
  type DurableId,
  type GenerationIR,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  InstalledLayoutCapability,
  InstalledLayoutRegistry,
} from "@scenurgy/generation";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import { deploymentHost } from "../../installed";
import { nativeCurveCatalog } from "../../site/native-curve.edition";
import { siteForLock } from "../../site-installation";
import { isCurrent, nativePortalRoster } from "../retained-portals/custody";
import {
  isNativePortalStage,
  reviewPortalStage,
  withNativePortalStages,
} from "../retained-portals";
import { nativePortal } from "../retained-portals/contract";
import {
  connectNativeCurveDraft,
  decodeNativeCurve,
  nativeCurve,
  nativeCurveOwner,
  readNativeCurve,
  requestsNativeCurve,
  type NativeCurveDemand,
} from "./contract";
import { buildMatedCurve } from "./stock";

type Review = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;

/** @returns Exactly the version that admits the complete staged connected corridor. */
export const nativeCurveSite = () => siteForLock(nativeCurveCatalog);

/** @param kit - Pinned metadata. @param head - Original authoring base.
 * @param command - Original durable ID. @param demand - Just the exact normalized contract.
 * @param hash - Recorded admitted identity. @returns Whether immutable intent is reconstructible. */
async function admittedReplay(
  kit: SiteInstallation,
  head: WorldHead,
  command: DurableId,
  demand: NativeCurveDemand,
  hash: string,
) {
  const known = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    connectNativeCurveDraft(head, command, demand),
  );
  return known.kind === "Admitted" && known.hash === hash;
}

/** @param journal - Authoritative journal. @param kit - Pinned connection edition.
 * @param snap - One captured immutable root. @param ir - Validated command.
 * @param hash - Exact normalized intent. @param signal - Generation/review lifetime.
 * @returns A measured candidate with no side effects, or unresolved. */
async function prepare(
  journal: WorldJournal,
  kit: SiteInstallation,
  snap: GenerationSnapshot,
  ir: GenerationIR,
  hash: string,
  signal: AbortSignal,
) {
  const { head } = snap;
  const demand = readNativeCurve(ir),
    pin = kit.metadata.packPin(nativeCurve.namespace);
  if (
    !demand ||
    !pin ||
    head.revision !== 3 ||
    head.parent ||
    !(await admittedReplay(kit, head, ir.commandId, demand, hash))
  )
    return;
  const roster = await nativePortalRoster(journal, kit, snap, signal, undefined, true);
  if (!roster || roster.decks.length !== 2 || !isCurrent(journal, snap, signal)) return;
  const proof = await buildMatedCurve(roster, head, pin.digest, hash, demand, 0, signal);
  return proof && isCurrent(journal, snap, signal) ? proof : undefined;
}

/** @param journal - Existing ordinary writer. @param kit - Its immutable opt-in edition.
 * @param base - The exact Standard and stage contributions.
 * @returns An additional ordinary recipient; no World writer or read bypass is introduced. */
function withConnector(
  journal: WorldJournal,
  kit: SiteInstallation,
  base: GenerationExecution,
): GenerationExecution {
  const pin = kit.metadata.packPin(nativeCurve.namespace);
  if (!pin || kit.metadata.lock !== nativeCurveCatalog) throw Error("Unlinked native curve");
  return {
    specialist: "site:composition",
    authorize(ticket, snapshot, delivery) {
      if (!requestsNativeCurve(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
      const { head, view } = snapshot;
      const demand = readNativeCurve(ticket.ir),
        owner = nativeCurveOwner(ticket.intent.hash);
      if (
        head.catalog !== nativeCurveCatalog ||
        head.parent ||
        head.revision !== 3 ||
        !demand ||
        view.entity(owner) ||
        demand.ends.some(({ owner: old, recipe }) => {
          const asset = view.asset(old);
          return (
            !asset ||
            view.entity(old)?.status !== "live" ||
            asset.recipe.provider !== nativePortal.provider ||
            asset.recipe.digest !== recipe
          );
        })
      )
        return;
      // These existing-only roles are read dependencies, not writable targets.
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: ticket.ir.context.continuity,
        roles: [nativeCurve.role, nativeCurve.first, nativeCurve.second],
        genesisTypes: [nativeCurve.type],
        subjectGenesis: [],
        destroyIds: [],
        relationWrites: [],
        assetBindings: [
          { owner, frame: siteFrame, provider: nativeCurve.provider, packageDigest: pin.digest },
        ],
      };
    },
    async solve(ctx) {
      if (!requestsNativeCurve(ctx.ticket.ir)) return base.solve(ctx);
      const proof = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
      );
      return proof?.proposal
        ? { kind: "Candidate", proposal: proof.proposal }
        : { kind: "Unresolved", reason: "RejectedAssignment" };
    },
    async verify(candidate, ctx) {
      if (!requestsNativeCurve(ctx.ticket.ir)) return base.verify(candidate, ctx);
      if (
        candidate.before !== ctx.snapshot.view ||
        candidate.resultingCatalog !== kit.metadata.lock
      )
        return false;
      const proof = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
      );
      return (
        !!proof?.proposal &&
        !!proof.mesh &&
        [proof.terrain.owner, ...proof.old.map(({ id }) => id)].every(
          (owner) => candidate.before.asset(owner) === candidate.after.asset(owner),
        ) &&
        canonicalJson(candidate.proposal) === canonicalJson(proof.proposal) &&
        canonicalJson(candidate.after.asset(proof.mesh.asset.owner)) ===
          canonicalJson(proof.mesh.asset)
      );
    },
    committed(outcome, ctx) {
      if (!requestsNativeCurve(ctx.ticket.ir)) return base.committed?.(outcome, ctx);
    },
  };
}

/** @param kit - Pinned edition. @returns One layout entry for genesis, staged decks and connection. */
function layout(kit: SiteInstallation): InstalledLayoutCapability {
  const reviewed = ({ ir }: { readonly ir: GenerationIR }) =>
    requestsNativeCurve(ir) || isNativePortalStage(ir);
  return {
    catalog: nativeCurveCatalog,
    open: (journal, trace) =>
      siteGeneration(journal, undefined, {
        installation: kit,
        recordConstraints: true,
        ...trace,
        compose: (base) =>
          withConnector(
            journal,
            kit,
            withNativePortalStages(journal, kit, base, nativeCurveCatalog),
          ),
        requireGenerationReview: reviewed,
        finalizeUnpublishedReview: reviewed,
      }),
  };
}

/** No default/menu registration. The normal dispatcher executes the exact edition. */
export const nativeCurveGeneration = deploymentHost([
  () =>
    Promise.resolve({
      id: "reviewed-native-curve",
      requires: ["settlement"],
      async layouts() {
        return [layout(await nativeCurveSite())];
      },
    }),
]);

/** @param journal - Same exact new-edition World. @param command - Authored or portable received JSON.
 * @param signal - Review lease. @returns Same-World approval only, never a substitute for F11. */
export async function reviewNativeCurve(
  journal: WorldJournal,
  command: string,
  signal: AbortSignal,
): Promise<Review | undefined> {
  const snap = journal.snapshot(),
    { head } = snap;
  if (head.catalog !== nativeCurveCatalog || head.parent) return undefined;
  const kit = await nativeCurveSite();
  const draft = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(command);
  if (draft.kind !== "Admitted") return undefined;
  if (isNativePortalStage(draft.ir)) return reviewPortalStage(journal, kit, command, signal);
  const proof = await prepare(journal, kit, snap, draft.ir, draft.hash, signal);
  return proof && isCurrent(journal, snap, signal) ? { ...snap, hash: draft.hash } : undefined;
}

/** @param journal - Cold or original exact World (fork is read-only).
 * @param owner - Recorded fourth-batch Route. @param signal - Current read lifetime.
 * @param level - Near pinned reference, or independently reverified far geometry.
 * @returns Actual reconstructed native connector and unchanged original roads. It
 * never dispatches the old command, skips a historical owner, or applies side effects. */
export async function restoreNativeCurve(
  journal: WorldJournal,
  owner: DurableId,
  signal: AbortSignal,
  level: 0 | 2 = 0,
) {
  const snap = journal.snapshot(),
    { head, view } = snap;
  const stored = view.asset(owner),
    birth = journal.birthBatch(owner);
  if (
    head.catalog !== nativeCurveCatalog ||
    head.revision !== 4 ||
    !stored ||
    !birth ||
    stored.recipe.provider !== nativeCurve.provider ||
    birth.priorRevision !== 3 ||
    birth.catalog !== head.catalog ||
    birth.world !== head.world ||
    birth.outcome.bindings[nativeCurve.role] !== owner ||
    nativeCurveOwner(birth.outcome.hash) !== owner
  )
    return;
  const committed =
    birth.timeline === head.timeline
      ? journal.receipt(birth.outcome.commandId)
      : journal.inheritedReceipt(birth.timeline, birth.outcome.commandId);
  if (
    committed?.kind !== "Committed" ||
    !committed.admission ||
    committed.firstSequence !== birth.firstSequence ||
    committed.cursor > head.commandCursor ||
    canonicalJson(committed.outcome) !== canonicalJson(birth.outcome)
  )
    return;
  const data = stored.recipe.construction;
  const raw = "routeConnect" in data ? data.routeConnect : undefined;
  if (
    !raw ||
    typeof raw !== "object" ||
    !("version" in raw) ||
    raw.version !== 1 ||
    !("demand" in raw)
  )
    return;
  const demand = decodeNativeCurve(raw.demand);
  if (!demand) return;
  const kit = await nativeCurveSite();
  const pin = kit.metadata.packPin(nativeCurve.namespace);
  const prior = { ...head, timeline: birth.timeline, revision: 3 };
  if (
    !pin ||
    !(await admittedReplay(kit, prior, birth.outcome.commandId, demand, birth.outcome.hash))
  )
    return;
  const roster = await nativePortalRoster(journal, kit, snap, signal, { owner, birth }, true);
  if (!roster || !isCurrent(journal, snap, signal)) return;
  const near = await buildMatedCurve(
    roster,
    head,
    pin.digest,
    birth.outcome.hash,
    demand,
    0,
    signal,
  );
  if (
    !near?.mesh ||
    !near.proposal ||
    !isCurrent(journal, snap, signal) ||
    canonicalJson(near.mesh.asset) !== canonicalJson(stored) ||
    canonicalJson(near.proposal.events) !== canonicalJson(birth.events) ||
    canonicalJson(near.proposal.bindings) !== canonicalJson(birth.outcome.bindings)
  )
    return;
  const rebuilt =
    level === 0
      ? near
      : await buildMatedCurve(roster, head, pin.digest, birth.outcome.hash, demand, level, signal);
  return (
    rebuilt &&
    isCurrent(journal, snap, signal) && {
      ...rebuilt,
      asset: near.mesh.asset,
      originalNear: near.mesh,
    }
  );
}
