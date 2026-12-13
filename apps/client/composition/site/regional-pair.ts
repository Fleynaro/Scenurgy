import {
  hasScopedReleaseWriter,
  readScopedWindowHoldWitness,
} from "./regional-window-write-contract";
import {
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  parseSymbol,
  type DurableId,
  type GenerationDraft,
} from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { siteAuthority, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type {
  AssetBinding,
  Proposal,
  WorldHead,
  WorldHistoryReader,
  WorldJournal,
} from "@scenurgy/world";
import { readRegionalReservation } from "../regional-reservations";
import { routeConnect } from "../transport/native-connect-contract";
import type { RegionalBearingServices } from "./regional-bearing";
import {
  bindHeldRegionalFrontage,
  measureHeldRegionalFrontage,
  regionalFrontageDraft,
  reviewVerifiedRegionalRoad,
  submitRegionalFrontage,
  type RegionalFrontageReview,
} from "./regional-frontage";
import { hasEmbeddedBearing } from "./regional-grade";
import { houseRole } from "./regional-lot-binding";
import type { ReceiveVerifiedRegionalPrior } from "./regional-sequence-contract";
import { measureRaisedPairLot } from "./regional-lot-stock";
import { assembleRegionalLotUse, regionalLotRequirement } from "./regional-lot";
import {
  readRetainedRegionalPairProfile,
  regionalPairOutput,
  retainedRegionalPairEdition,
} from "./regional-pair-profile";

const stale = { kind: "Unresolved", reason: "Stale" } as const;
const digest = /^[a-f0-9]{64}$/u;
const object = (v: unknown): v is Record<string, unknown> =>
  v !== null && typeof v === "object" && !Array.isArray(v);

/** Both exact co-born residents from one immutable history batch. */
interface BornPair {
  /** The owned Routes release whose port the retained lot still uses. */
  readonly road: AssetBinding;
  /** The installed Building resident, not a supplied candidate. */
  readonly house: AssetBinding;
  /** Only a verified recorded birth batch can name a prior revision here. */
  readonly priorRevision: number;
  readonly receiveVerifiedPrior?: ReceiveVerifiedRegionalPrior;
}

/** Reopen the same prior hold and perform the actual two-provider geometry
 * composition. The separate initial measurement of the ranked pair is an
 * immutable equality target, never a substitute for checking current source.
 * @param world - Source of the exact retained authorization and immutable history.
 * @param kit - Active, pinned catalogue and native building/route implementations.
 * @param before - Exact read view fenced across every awaited preparation.
 * @param hold - Already live independent reservation obligation.
 * @param qualification - Review-pinned SHA of the measured regional selection.
 * @param services - Existing bounded Worker services for signed terrain reads.
 * @param signal - Common cancellation lifetime for all source/SDK checks.
 * @param born - Optional authenticated co-birth, present only during replay.
 * @param permitted - Additional effect-time fence that can only narrow live approval.
 * @returns Native two-provider binder/draft or an unsupported/incomplete read. */
async function preparePair(
  world: WorldHistoryReader,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  hold: DurableId,
  qualification: string,
  services: RegionalBearingServices,
  signal: AbortSignal,
  commandId: DurableId,
  born?: BornPair,
  permitted: () => boolean = () => true,
) {
  const { head, view } = before;
  const current = () =>
    !signal.aborted && world.head() === head && world.read() === view && permitted();
  signal.throwIfAborted();
  if (!hasEmbeddedBearing(kit) || !current() || head.parent || !digest.test(qualification)) return;
  const saved = await readRegionalReservation(world, hold, kit.metadata);
  const sourceProof = saved?.proof;
  if (
    !current() ||
    !object(sourceProof) ||
    !object(sourceProof.selected) ||
    sourceProof.selected.qualification !== qualification
  )
    return;
  if (hasScopedReleaseWriter(kit.metadata)) {
    const witness = readScopedWindowHoldWitness(sourceProof.scopedWindowRelease);
    if (!witness || commandId !== witness.command + ":pair") return;
    if (
      !born &&
      !(await import("./regional-window-write")).activeWindowPairRelease(
        world,
        kit,
        hold,
        commandId,
        qualification,
        permitted,
      )
    )
      return;
  }
  const requested = readRetainedRegionalPairProfile(sourceProof.selected.retaining);
  if (!requested) return;

  const road = await measureHeldRegionalFrontage(
    world,
    kit,
    before,
    hold,
    requested.widthMm,
    services,
    signal,
    {
      raisedLotSource: true,
      embedded: requested.road,
      ...(born && { restored: born.road, companion: born.house }),
      ...(born?.receiveVerifiedPrior && { receiveVerifiedPrior: born.receiveVerifiedPrior }),
    },
  );
  if (!road || !current()) return;
  const selected = road.stock.pairedSelection;
  if (
    !selected ||
    selected.qualification !== qualification ||
    selected.revision !== (born?.priorRevision ?? head.revision) ||
    canonicalJson(selected.profile) !== canonicalJson(requested)
  )
    return;
  const lotSource = road.stock.lotSource;
  const claims = road.stock.liveClaims;
  if (!lotSource?.holdBudget || road.stock.charge >= lotSource.holdBudget) return;
  const allowance = lotSource.holdBudget;
  const home = await measureRaisedPairLot(
    kit,
    hold,
    road.owner,
    road.stock,
    requested.lot,
    current,
    signal,
    allowance - road.stock.charge,
  );
  if (
    !current() ||
    home.kind !== "Measured" ||
    !home.retaining ||
    (selected.provider !== undefined && selected.provider !== home.row.provider) ||
    (born ? born.house.owner !== home.lot : !!view.entity(home.lot))
  )
    return;
  const actualOutput = await regionalPairOutput({
    road: {
      originMm: road.stock.evidence.originMm,
      tiers: road.stock.layouts.map(({ level, digest }) => ({ level, digest })),
      port: road.frontage,
    },
    lot: {
      originMm: home.originMm,
      use: home.use,
      from: home.from,
      to: home.near.target,
      tiers: [home.near.hash, home.far.hash],
    },
  });
  if (actualOutput !== requested.output || !current()) return;
  const proof = await canonicalHash({
    edition: retainedRegionalPairEdition,
    hold,
    qualification,
    actualOutput,
    road: road.proof,
    house: home.seal,
  });
  if (!current()) return;

  const draft = (based: WorldHead, commandId: DurableId, exactHold: DurableId): GenerationDraft => {
    const base = regionalFrontageDraft(based, commandId, exactHold, { ...road, proof });
    const x0 = Math.min(road.bounds.min[0], home.use.min[0]);
    const z0 = Math.min(road.bounds.min[1], home.use.min[1]);
    const x1 = Math.max(road.bounds.max[0], home.use.max[0]);
    const z1 = Math.max(road.bounds.max[1], home.use.max[1]);
    return {
      ...base,
      scope: { ...base.scope, min: [x0, -64, z0], max: [x1, 256, z1] },
      entities: [
        ...base.entities,
        { id: houseRole, type: parseSymbol(home.row.type, ""), reuse: "new" },
      ],
      constraints: [...base.constraints, regionalLotRequirement(routeConnect.role, home.seal)],
    };
  };

  const assemble = async (based: WorldHead, intent: string) => {
    const roadway = await bindHeldRegionalFrontage(
      kit,
      based,
      intent,
      hold,
      requested.widthMm,
      road,
      retainedRegionalPairEdition,
    );
    if (!roadway || !current()) return;
    const dwelling = await assembleRegionalLotUse(
      kit,
      based,
      intent,
      { ...home, road: roadway.asset, old: roadway.used, claims },
      retainedRegionalPairEdition,
    );
    if (
      !dwelling ||
      !current() ||
      road.stock.charge + home.charge + dwelling.scratchBytes > allowance
    )
      return;
    // Only the pre-existing Terrain can own this constraint. Both new
    // seats use their own exclusive sub-rectangles of its earlier hold.
    const data = freezeData({
      edition: retainedRegionalPairEdition,
      hold,
      qualification,
      output: actualOutput,
      proof,
      source: road.source.recipe.digest,
      port: road.frontage.digest,
      road: { asset: roadway.asset.owner, recipe: roadway.asset.recipe.digest, use: roadway.used },
      house: {
        asset: dwelling.asset.owner,
        recipe: dwelling.asset.recipe.digest,
        use: dwelling.used,
      },
    });
    const witness = { ...roadway.witness, data, digest: await canonicalHash(data) };
    const houseType = parseSymbol(home.row.type, "");
    const proposal: Proposal = {
      bindings: { ...roadway.proposal.bindings, [houseRole]: dwelling.asset.owner },
      events: [
        { kind: "Reservation.Use", use: roadway.used },
        { kind: "Reservation.Use", use: dwelling.used },
        { kind: "Entity.Genesis", entity: { id: roadway.asset.owner, types: [routeConnect.type] } },
        {
          kind: "Entity.Genesis",
          entity: { id: dwelling.asset.owner, types: [houseType] },
        },
        { kind: "Asset.Bind", binding: roadway.asset },
        { kind: "Asset.Bind", binding: dwelling.asset },
        { kind: "Constraint.Append", constraint: witness },
      ],
    };
    return {
      ...roadway,
      witness,
      proposal,
      dwelling,
      native: home,
      // Renderer evidence is ephemeral: the retained witness above, not
      // these arrays, is what fixes the versioned F11 event bytes.
      display: {
        originMm: road.stock.evidence.originMm,
        pages: road.stock.evidence.pages,
        lotPage: lotSource.page,
        lotPageMm: lotSource.nativeMm,
        pitchMm: lotSource.chart.pitchMm,
        contacts: [road.near.stock.layer.collision, road.far.stock.layer.collision] as const,
        claims,
      },
      companions: [
        { asset: dwelling.asset, role: houseRole, type: houseType, used: dwelling.used },
      ],
    };
  };
  return {
    owner: road.owner,
    source: road.source,
    bounds: road.bounds,
    proof,
    claims: claims.map(({ id }) => id),
    draft,
    assemble,
  };
}

/** Prepare an explicit, live-root joint publication. A rank result or a
 * camera read cannot act; only its already approved prior hold and a
 * separate branded F11 review can authorize the two new assets.
 * @param world - Current root World; the held revision must still be exact.
 * @param kit - Pinned installation supporting held raises and native lots.
 * @param hold - Exact already-reviewed measured reservation, not a candidate ID.
 * @param qualification - Selected pair's SHA, also present in the prior hold.
 * @param commandId - Caller-chosen durable explicit command identity.
 * @param services - Existing bounded signed-source Worker and trace context.
 * @param signal - Review lifetime, including independent physical preparation.
 * @param permitted - Host-only effect-time fence; initial and independent F11 preparation both check it.
 * @returns Original branded World review or a classified refusal. */
export function reviewRegionalRaisedPair(
  world: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  qualification: string,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  permitted?: () => boolean,
) {
  return reviewVerifiedRegionalRoad(
    world,
    kit,
    hold,
    commandId,
    (before, lifetime) =>
      preparePair(
        world,
        kit,
        before,
        hold,
        qualification,
        services,
        lifetime,
        commandId,
        undefined,
        permitted,
      ),
    signal,
  );
}

/** The exact coordinated writer re-verifies both bodies before the single
 * all-or-nothing event batch. Separate road approvals cannot call this lane.
 * @param world - The originally reviewed exact World object.
 * @param review - Branded review for the joint draft, never a copied receipt.
 * @param signal - Active commit lifetime.
 * @returns Ordinary World outcome; stale or finalized does not re-publish. */
export function submitRegionalRaisedPair(
  world: WorldJournal,
  review: RegionalFrontageReview,
  signal: AbortSignal,
) {
  return review.companions?.length === 1
    ? submitRegionalFrontage(world, review, signal)
    : Promise.resolve(stale);
}

/** A cold reader named by either real constituent succeeds only if the
 * same authenticated birth batch and both live immutable uses reappear.
 * It does not expose a stand-alone substitute for the other member.
 * @param world - Recovered or current root World with both matching live births.
 * @param kit - Exact historical installation, including native contact code.
 * @param owner - Either recorded member identity, not an unbuilt claim.
 * @param services - Existing bounded Worker reads for independent reconstruction.
 * @param signal - Cancels source verification; never mutates the journal.
 * @param receiveVerifiedPrior - Optional one-call recipient of the already verified predecessor, never write authority.
 * @returns Checked meshes and bindings for both members, or no usable pair. */
export async function restoreRegionalRaisedPair(
  world: WorldHistoryReader,
  kit: SiteInstallation,
  owner: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
  receiveVerifiedPrior?: ReceiveVerifiedRegionalPrior,
) {
  const before = world.snapshot();
  const { head, view } = before;
  const born = world.birthBatch(owner);
  const roadId = born?.outcome.bindings[routeConnect.role];
  const houseId = born?.outcome.bindings[houseRole];
  const road = roadId && view.asset(roadId),
    house = houseId && view.asset(houseId);
  if (
    !born ||
    !road ||
    !house ||
    !roadId ||
    !houseId ||
    (owner !== roadId && owner !== houseId) ||
    world.birthBatch(roadId) !== born ||
    world.birthBatch(houseId) !== born ||
    view.entity(roadId)?.status !== "live" ||
    view.entity(houseId)?.status !== "live" ||
    road.recipe.dependencyFingerprint !== born.outcome.hash ||
    house.recipe.dependencyFingerprint !== born.outcome.hash
  )
    return;
  const event = born.events.find(
    (e) =>
      e.kind === "Constraint.Append" && e.constraint.data.edition === retainedRegionalPairEdition,
  );
  if (event?.kind !== "Constraint.Append") return;
  const { hold, qualification } = event.constraint.data;
  const used = view.reservationUse(roadId);
  const houseUse = view.reservationUse(houseId);
  if (
    !used ||
    !houseUse ||
    used.obligation !== hold ||
    houseUse.obligation !== hold ||
    typeof qualification !== "string"
  )
    return;
  const ready = await preparePair(
    world,
    kit,
    before,
    used.obligation,
    qualification,
    services,
    signal,
    born.outcome.commandId,
    {
      road,
      house,
      priorRevision: born.priorRevision,
      ...(receiveVerifiedPrior && { receiveVerifiedPrior }),
    },
  );
  if (!ready) return;
  const prior = { ...head, revision: born.priorRevision };
  const draft = ready.draft(prior, born.outcome.commandId, used.obligation);
  const admission = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
    draft,
  );
  if (admission.kind !== "Admitted" || admission.hash !== born.outcome.hash) return;
  const built = await ready.assemble(prior, admission.hash);
  if (
    !built ||
    signal.aborted ||
    world.head() !== head ||
    world.read() !== view ||
    canonicalJson(built.proposal.events) !== canonicalJson(born.events) ||
    canonicalJson(built.proposal.bindings) !== canonicalJson(born.outcome.bindings) ||
    canonicalJson(built.asset) !== canonicalJson(road) ||
    canonicalJson(built.dwelling.asset) !== canonicalJson(house) ||
    canonicalJson(built.used) !== canonicalJson(used) ||
    canonicalJson(built.dwelling.used) !== canonicalJson(houseUse)
  )
    return;
  return built;
}
