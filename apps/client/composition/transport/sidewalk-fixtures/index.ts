import {
  canonicalJson,
  GenerationGateway,
  parseSymbol,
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
import { buildSidewalkFixtures, eligibleFixtures } from "./stock";

type Review = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]>;
const commandVersion = (edition: FixtureEdition, demand: FixtureCommand) =>
  demand.placements.every(({ verge }) => (verge !== undefined) === edition > 1);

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
) {
  const edition = sidewalkFixtureEdition(snap.head.catalog);
  const demand = edition && readFixtureCommand(ir, edition);
  if (
    !edition ||
    !demand ||
    snap.head.revision !== 1 ||
    snap.head.parent ||
    !(await exactAdmission(kit, snap.head, ir.commandId, demand, hash))
  )
    return;
  return buildSidewalkFixtures(journal, snap, kit, hash, demand, signal, edition);
}

function composed(
  journal: WorldJournal,
  kit: SiteInstallation,
  base: GenerationExecution,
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
        const stock = eligibleFixtures(kit, capability);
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
        !!proof &&
        proof.originalOwners.every(
          (id) => candidate.before.asset(id) === candidate.after.asset(id),
        ) &&
        proof.bodies.every(
          ({ asset }) => canonicalJson(candidate.after.asset(asset.owner)) === canonicalJson(asset),
        ) &&
        canonicalJson(candidate.proposal) === canonicalJson(proof.proposal)
      );
    },
    committed(outcome, ctx) {
      if (!wantsSidewalkFixtures(ctx.ticket.ir)) return base.committed?.(outcome, ctx);
    },
  };
}

function layout(kit: SiteInstallation): InstalledLayoutCapability {
  const reviewed = ({ ir }: { readonly ir: GenerationIR }) => wantsSidewalkFixtures(ir);
  return {
    catalog: kit.metadata.lock,
    open: (journal, trace) =>
      siteGeneration(journal, undefined, {
        ...trace,
        installation: kit,
        recordConstraints: true,
        compose: (base) => composed(journal, kit, base),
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
