import {
  canonicalJson,
  ContractFault,
  GenerationGateway,
  parseSymbol,
  type GenerationIR,
  type LocalId,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  GenerationResult,
  GenerationUnresolved,
  InstalledLayoutCapability,
} from "@scenurgy/generation";
import { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  siteAuthority,
  siteFrame,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault, type WorldHead, type WorldJournal } from "@scenurgy/world";
import { deploymentHost } from "../../installed";
import {
  sidewalkFixtureCatalog,
  sidewalkFixtureEdition,
  sidewalkVergeCatalog,
  sidewalkVergeGroupCatalog,
} from "../../site/sidewalk-fixtures.edition";
import { siteForLock } from "../../site-installation";
import { isCurrent } from "../retained-portals/custody";
import {
  decodeFixtureCommand,
  fixtureRoleLimit,
  placeSidewalkFixtureDraft,
  readFixtureCommand,
  sidewalkFixtureOwner,
  wantsSidewalkFixtures,
  type FixtureCommand,
  type FixtureEdition,
} from "./contract";
import { admittedBirth } from "./custody";
import { qualifySidewalkVerge, type VergeSelection } from "./selection";
import type { VergeSelectionWindow } from "./selection-demand";
import { buildSidewalkFixtures, eligibleFixtures, type FixtureNomination } from "./stock";

type Review = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;
const commandVersion = (edition: FixtureEdition, demand: FixtureCommand) =>
  demand.placements.every(({ verge }) => (verge !== undefined) === edition > 1);

interface SelectedStock extends FixtureNomination {
  readonly physical: string;
}
interface SelectedApproval {
  readonly hash: string;
  readonly stock: ReadonlyMap<LocalId, SelectedStock>;
}

/** A detached review can be displayed, but reference identity, exact issuing
 * journal and immutable live base are required to spend it. No world view,
 * grant, or mutable provider object is returned to the caller. */
export interface ReviewedVergeSelection {
  readonly kind: "Reviewed";
  readonly intent: string;
  readonly hash: string;
  readonly command: string;
}
const issuedSelections = new WeakMap<
  ReviewedVergeSelection,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly review: Review;
    readonly selected: SelectedApproval;
    readonly lifetime: AbortSignal;
  }
>();
const refuse = (reason: GenerationUnresolved["reason"]): GenerationUnresolved => ({
  kind: "Unresolved",
  reason,
});

/** @param kit - Exact stock. @param head - Immutable origin. @param id - Command identity.
 * @param input - Normalized draft operands. @param hash - Expected hash.
 * @returns No unrecognized constraint, context or admitted scope is silently dropped. */
async function exactAdmission(
  kit: SiteInstallation,
  head: WorldHead,
  id: GenerationIR["commandId"],
  input: FixtureCommand,
  hash: string,
) {
  const edition = sidewalkFixtureEdition(head.catalog);
  if (!edition || !commandVersion(edition, input)) return false;
  const answer = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    placeSidewalkFixtureDraft(head, id, input),
  );
  return answer.kind === "Admitted" && answer.hash === hash;
}

async function prepare(
  journal: WorldJournal,
  kit: SiteInstallation,
  snap: GenerationSnapshot,
  ir: GenerationIR,
  hash: string,
  signal: AbortSignal,
  selection?: SelectedApproval,
) {
  const edition = sidewalkFixtureEdition(snap.head.catalog);
  const demand = edition && readFixtureCommand(ir, edition);
  if (
    !edition ||
    !demand ||
    (selection && (edition !== 3 || selection.hash !== hash)) ||
    snap.head.revision !== 1 ||
    snap.head.parent ||
    !(await exactAdmission(kit, snap.head, ir.commandId, demand, hash))
  )
    return;
  const proof = await buildSidewalkFixtures(
    journal,
    snap,
    kit,
    hash,
    demand,
    signal,
    edition,
    undefined,
    selection !== undefined,
  );
  if (!proof || !selection) return proof;
  if (proof.bodies.length !== selection.stock.size) return;
  const byOwner = new Map(
    [...selection.stock].map(([role, pin]) => [sidewalkFixtureOwner(hash, role), pin]),
  );
  return proof.bodies.every(({ asset, physical }) => {
    const pin = byOwner.get(asset.owner);
    return (
      !!pin &&
      pin.provider === asset.recipe.provider &&
      pin.type === asset.recipe.outputType &&
      pin.physical === physical
    );
  })
    ? proof
    : undefined;
}

function composed(
  journal: WorldJournal,
  kit: SiteInstallation,
  base: GenerationExecution,
  selection?: SelectedApproval,
): GenerationExecution {
  return {
    specialist: "site:composition",
    authorize(ticket, snap, delivery) {
      if (!wantsSidewalkFixtures(ticket.ir)) return base.authorize(ticket, snap, delivery);
      const { head, view } = snap;
      const edition = sidewalkFixtureEdition(head.catalog);
      const demand = edition && readFixtureCommand(ticket.ir, edition);
      if (
        !edition ||
        !demand ||
        (selection &&
          (edition !== 3 ||
            selection.hash !== ticket.intent.hash ||
            selection.stock.size !== demand.placements.length)) ||
        head.parent ||
        head.revision !== 1 ||
        head.catalog !== kit.metadata.lock ||
        !commandVersion(edition, demand)
      )
        return;
      const genesisTypes = new Set<string>();
      const permissions = [];
      for (const { role, capability } of demand.placements) {
        const owner = sidewalkFixtureOwner(ticket.intent.hash, role);
        const pin = selection?.stock.get(role);
        if (selection && (!pin || capability !== pin.type)) return;
        const stock = eligibleFixtures(kit, capability).filter(
          (row) => !pin || (row.type === pin.type && row.provider === pin.provider),
        );
        if (view.entity(owner) || !stock.length || stock.length > 16) return;
        for (const row of stock) {
          const pin = kit.metadata.packPin(row.provider.split(":")[0] ?? "");
          if (!pin) return;
          genesisTypes.add(row.type);
          permissions.push({
            owner,
            frame: siteFrame,
            provider: parseSymbol(row.provider, ""),
            packageDigest: pin.digest,
          });
        }
      }
      return {
        world: head.world,
        timeline: head.timeline,
        continuity: ticket.ir.context.continuity,
        roles: demand.placements.map(({ role }) => role),
        genesisTypes: [...genesisTypes],
        subjectGenesis: [],
        destroyIds: [],
        relationWrites: [],
        assetBindings: permissions,
      };
    },
    async solve(ctx) {
      if (!wantsSidewalkFixtures(ctx.ticket.ir)) return base.solve(ctx);
      const proof = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
        selection,
      );
      return proof
        ? { kind: "Candidate", proposal: proof.proposal }
        : { kind: "Unresolved", reason: "RejectedAssignment" };
    },
    async verify(candidate, ctx) {
      if (!wantsSidewalkFixtures(ctx.ticket.ir)) return base.verify(candidate, ctx);
      if (
        candidate.before !== ctx.snapshot.view ||
        candidate.resultingCatalog !== kit.metadata.lock
      )
        return selection ? refuse("Stale") : false;
      const proof = await prepare(
        journal,
        kit,
        ctx.snapshot,
        ctx.ticket.ir,
        ctx.ticket.intent.hash,
        ctx.signal,
        selection,
      );
      const matches =
        !!proof &&
        proof.originalOwners.every(
          (id) => candidate.before.asset(id) === candidate.after.asset(id),
        ) &&
        proof.bodies.every(
          ({ asset }) => canonicalJson(candidate.after.asset(asset.owner)) === canonicalJson(asset),
        ) &&
        canonicalJson(candidate.proposal) === canonicalJson(proof.proposal);
      return !matches && selection ? refuse("RejectedAssignment") : matches;
    },
    committed(outcome, ctx) {
      if (!wantsSidewalkFixtures(ctx.ticket.ir)) return base.committed?.(outcome, ctx);
    },
  };
}

function layout(kit: SiteInstallation, selection?: SelectedApproval): InstalledLayoutCapability {
  const reviewed = ({ ir }: { readonly ir: GenerationIR }) => wantsSidewalkFixtures(ir);
  return {
    catalog: kit.metadata.lock,
    open: (journal, trace) =>
      siteGeneration(journal, undefined, {
        ...trace,
        installation: kit,
        recordConstraints: true,
        compose: (base) => composed(journal, kit, base, selection),
        requireGenerationReview: reviewed,
        finalizeUnpublishedReview: reviewed,
      }),
  };
}

/** The normal layout dispatcher accepts this isolated opt-in edition. No default
 * layout, toolbar or separate World writer is installed by this module. */
export const sidewalkFixtureGeneration = deploymentHost([
  () =>
    Promise.resolve({
      id: "reviewed-sidewalk-fixtures",
      requires: ["settlement"],
      async layouts() {
        return Promise.all(
          [sidewalkFixtureCatalog, sidewalkVergeCatalog, sidewalkVergeGroupCatalog].map(
            async (lock) => layout(await siteForLock(lock)),
          ),
        );
      },
    }),
]);

/** @param journal - The actual exact world. @param command - Portable typed requirement.
 * @param signal - Scope lifetime. @returns Review if native candidate and complete
 * occupancy exist right now; publication independently rebuilds both. */
export async function reviewSidewalkFixtures(
  journal: WorldJournal,
  command: string,
  signal: AbortSignal,
): Promise<Review | undefined> {
  const snap = journal.snapshot(),
    { head } = snap;
  if (!sidewalkFixtureEdition(head.catalog) || head.revision !== 1 || head.parent) return;
  const kit = await siteForLock(head.catalog);
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(head, kit)).admit(
    command,
  );
  if (admitted.kind !== "Admitted") return;
  const proof = await prepare(journal, kit, snap, admitted.ir, admitted.hash, signal);
  return proof && isCurrent(journal, snap, signal) ? { ...snap, hash: admitted.hash } : undefined;
}

/** Re-admit the original abstract roles and independently reproduce every
 * selected stock seal before lowering to the unchanged explicit V3 grammar.
 * Only resulting roles/places are durable in that grammar; the abstract
 * request, counts and claim do not become a second saved world projection.
 * @param journal - Immutable original retained World, never a Continue fork.
 * @param abstract - Original typed count/role draft.
 * @param window - Exact signed promenade and hard physical read bounds.
 * @param inspected - An advisory selection, possibly decoded from JSON.
 * @param signal - Review lifetime; expiry cannot be renewed at dispatch. */
export async function reviewSelectedSidewalkVerge(
  journal: WorldJournal,
  abstract: string,
  window: VergeSelectionWindow,
  inspected: VergeSelection,
  signal: AbortSignal,
): Promise<ReviewedVergeSelection | GenerationUnresolved> {
  const snap = journal.snapshot();
  const { head } = snap;
  const current = () => isCurrent(journal, snap, signal);
  if (!current()) return refuse("Stale");
  if (head.catalog !== sidewalkVergeGroupCatalog || head.revision !== 1 || head.parent)
    return refuse("Unsupported");
  // Capture prior to async work. Later code uses only the freshly reproduced
  // result, never provider selectors or poses from the caller's advisory copy.
  const seen = canonicalJson(inspected),
    intended = inspected.intent;
  try {
    const kit = await siteForLock(head.catalog);
    const gateway = new GenerationGateway(kit.metadata, siteAuthority(head, kit));
    const original = await gateway.admit(abstract);
    if (!current()) return refuse("Stale");
    if (original.kind !== "Admitted" || original.hash !== intended)
      return refuse("RejectedAssignment");
    const selected = await qualifySidewalkVerge(journal, abstract, window, signal);
    if (!current()) return refuse("Stale");
    if (selected.kind !== "Witness") return selected;
    if (canonicalJson(selected.value.advisory) !== seen) return refuse("RejectedAssignment");
    const rows = new Map<LocalId, SelectedStock>(
      selected.value.physical.map(({ role, provider, type, physical }) => [
        role,
        { provider, type, physical },
      ]),
    );
    const placements = selected.value.advisory.placements.flatMap((p) => {
      const pin = rows.get(p.role);
      return pin ? [{ ...p, capability: pin.type }] : [];
    });
    if (
      placements.length !== selected.value.advisory.placements.length ||
      rows.size !== placements.length
    )
      return refuse("RejectedAssignment");
    const command = canonicalJson(
      placeSidewalkFixtureDraft(head, original.ir.commandId, {
        bounds: { min: original.ir.scope.min, max: original.ir.scope.max },
        placements,
      }),
    );
    const admitted = await gateway.admit(command);
    if (!current()) return refuse("Stale");
    if (admitted.kind !== "Admitted") return refuse("Unsupported");
    const restriction = { hash: admitted.hash, stock: rows };
    const proof = await prepare(
      journal,
      kit,
      snap,
      admitted.ir,
      admitted.hash,
      signal,
      restriction,
    );
    if (!current()) return refuse("Stale");
    // Refuse a nomination that the historical concrete operation could not
    // express (for example, a different renderer for an equal type).
    if (!proof) return refuse("RejectedAssignment");
    const review = Object.freeze({
      kind: "Reviewed" as const,
      intent: original.hash,
      hash: admitted.hash,
      command,
    });
    issuedSelections.set(review, {
      journal,
      kit,
      review: { ...snap, hash: admitted.hash },
      selected: restriction,
      lifetime: signal,
    });
    return review;
  } catch (error) {
    if (!current()) return refuse("Stale");
    if (error instanceof ContractFault)
      return refuse(error.code === "BudgetExceeded" ? "BudgetExceeded" : "RejectedAssignment");
    throw error;
  }
}

/** Spend a host-issued envelope exactly once. A narrower exact receipt is
 * passed to the same installed V3 layout, gateway, coordinator and F11 writer
 * used by manual review. Authorization and both physical reads run again. */
export async function applyReviewedSidewalkVerge(
  journal: WorldJournal,
  approval: ReviewedVergeSelection,
  signal: AbortSignal,
): Promise<GenerationResult> {
  const bound = issuedSelections.get(approval);
  if (!bound || bound.journal !== journal) return refuse("Unsupported");
  issuedSelections.delete(approval);
  const stop = AbortSignal.any([signal, bound.lifetime]);
  const current = () => isCurrent(journal, bound.review, stop);
  if (!current() || journal.head().catalog !== sidewalkVergeGroupCatalog) return refuse("Stale");
  // Same exact existing layout factory. This host-only instance additionally
  // narrows the approved provider and physical result; it cannot parse another
  // command or install a new edition on a journal.
  const dispatcher = new InstalledLayoutRegistry([layout(bound.kit, bound.selected)]);
  try {
    return await dispatcher.handle(journal, approval.command, stop, bound.review);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "Unauthorized")
      return refuse(current() ? "IncompleteContext" : "Stale");
    if (
      stop.aborted ||
      (error instanceof WorldFault &&
        ["StaleWriter", "StaleRevision", "StaleObservation"].includes(error.code))
    )
      return refuse("Stale");
    throw error;
  }
}

/** @param journal - Replayed archive or its same-cut Continue child.
 * @param signal - Read lifetime. @returns Independently rebuilt near/far native
 * placements only if the entire exact append and complete cold occupancy match. */
export async function restoreSidewalkFixtures(journal: WorldJournal, signal: AbortSignal) {
  const snap = journal.snapshot(),
    { head, view } = snap;
  const edition = sidewalkFixtureEdition(head.catalog);
  if (!edition || head.revision !== 2 || (head.parent && head.parent.revision !== head.revision))
    return;
  const batch = journal.batchAtRevision(2);
  const receipt = batch && admittedBirth(journal, batch);
  if (
    !batch ||
    !receipt ||
    batch.catalog !== head.catalog ||
    batch.world !== head.world ||
    batch.priorRevision !== 1 ||
    batch.events.length < 2 ||
    batch.events.length > 2 * fixtureRoleLimit(edition)
  )
    return;
  const owners = Object.values(batch.outcome.bindings);
  const first = owners[0];
  const actual = first && view.asset(first)?.recipe;
  const raw = actual && "sidewalkFixture" in actual && actual.sidewalkFixture;
  if (
    !raw ||
    typeof raw !== "object" ||
    !("version" in raw) ||
    raw.version !== edition ||
    !("demand" in raw)
  )
    return;
  const demand = decodeFixtureCommand(raw.demand, edition);
  if (
    !demand ||
    owners.length !== demand.placements.length ||
    demand.placements.some(({ role }) => {
      const id = batch.outcome.bindings[role];
      return (
        !id ||
        id !== sidewalkFixtureOwner(batch.outcome.hash, role) ||
        journal.birthBatch(id) !== batch
      );
    })
  )
    return;
  const kit = await siteForLock(head.catalog);
  const prior = { ...head, timeline: batch.timeline, revision: 1 };
  if (!(await exactAdmission(kit, prior, batch.outcome.commandId, demand, batch.outcome.hash)))
    return;
  const rebuilt = await buildSidewalkFixtures(
    journal,
    snap,
    kit,
    batch.outcome.hash,
    demand,
    signal,
    edition,
    owners,
  );
  return rebuilt &&
    isCurrent(journal, snap, signal) &&
    canonicalJson(rebuilt.proposal.bindings) === canonicalJson(batch.outcome.bindings) &&
    canonicalJson(rebuilt.proposal.events) === canonicalJson(batch.events) &&
    rebuilt.bodies.every(
      ({ asset }) => canonicalJson(view.asset(asset.owner)) === canonicalJson(asset),
    )
    ? rebuilt.bodies
    : undefined;
}
