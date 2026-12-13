import {
  author,
  canonicalJson,
  ContractFault,
  freezeData,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  GenerationUnresolved,
} from "@scenurgy/generation";
import { siteRoot, type Cell } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  siteGeneration,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import { WorldFault } from "@scenurgy/world";
import type {
  AssetBinding,
  PlanarReservationUse,
  Proposal,
  WorldHead,
  WorldJournal,
} from "@scenurgy/world";
import type { SiteCompute } from "../../compute/site";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { readPavementPort } from "../../rendering/site/transport/pavement-port";
import type { HeldRoadObservation, RoadSourceScope } from "../../rendering/site/transport/source";
import {
  measuredRegionalClaim,
  readRegionalReservation,
  withMeasuredRegionalClaim,
  type RegionalClaimMaterial,
} from "../regional-reservations";
import { settlementHoldSitePack } from "../settlement-hold";
import {
  measureFarAccessStock,
  validFarAccessProfile,
  type FarAccessProfile,
} from "./far-access-stock";
import { routeConnect } from "./native-connect-contract";
import { bindNativeConnection } from "./native-connect-stock";

const op = parseSymbol("faraccess:realize", "");
const label = parseLocalId("held-approach", "");

/** Optional host vocabulary, no new geometry provider and no Standard activation. */
export const farAccessSitePack = freezeData({
  namespace: "faraccess",
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: op,
      kind: "operation" as const,
      label: "Build a checked dry native approach on its exact held aperture",
      signature: {
        args: [{ kind: "entity" as const }, { kind: "text" as const }, { kind: "text" as const }],
        result: { kind: "boolean" as const },
      },
    },
  ],
});

export interface FarAccessDemand {
  readonly outlet: RoadSourceScope;
  readonly seam: Cell;
  readonly profile: FarAccessProfile;
}
type Services = {
  readonly pool: SiteCompute;
  readonly telemetry: Telemetry;
  readonly trace: TraceCarrier;
};
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const rejected = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const missing = { kind: "Unresolved", reason: "IncompleteContext" } as const;

export interface FarAccessReview {
  readonly kind: "Hold" | "Build";
  readonly command: string;
  readonly hash: string;
  readonly hold: DurableId;
}
const reviews = new WeakMap<
  FarAccessReview,
  {
    readonly journal: WorldJournal;
    readonly kit: SiteInstallation;
    readonly expected: GenerationSnapshot;
    readonly compose: (base: GenerationExecution) => GenerationExecution;
  }
>();
const record = (v: unknown): v is Readonly<Record<string, unknown>> =>
  v !== null && typeof v === "object" && !Array.isArray(v);
const pair = (v: unknown): v is Cell =>
  Array.isArray(v) && v.length === 2 && v.every(Number.isSafeInteger);
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);

function capture(input: unknown): FarAccessDemand | undefined {
  if (!record(input) || !pair(input.seam) || !record(input.profile) || !record(input.outlet))
    return;
  const { seam, profile, outlet } = input;
  const { side, gradePermille, runMm, widthMm } = profile;
  if (
    (side !== -1 && side !== 1) ||
    typeof gradePermille !== "number" ||
    typeof runMm !== "number" ||
    typeof widthMm !== "number"
  )
    return;
  const options = { side, gradePermille, runMm, widthMm } satisfies FarAccessProfile;
  if (!validFarAccessProfile(options)) return;
  const { world, timeline, catalog, sourceRevision, owner, cell, port } = outlet;
  if (
    typeof world !== "string" ||
    typeof timeline !== "string" ||
    !hash(catalog) ||
    typeof sourceRevision !== "number" ||
    !Number.isSafeInteger(sourceRevision) ||
    typeof owner !== "string" ||
    !pair(cell) ||
    typeof port !== "string" ||
    port.length > 192
  )
    return;
  try {
    return freezeData({
      seam: [...seam] as Cell,
      profile: options,
      outlet: {
        world: parseDurableId(world, ""),
        timeline: parseDurableId(timeline, ""),
        catalog,
        sourceRevision,
        owner: parseDurableId(owner, ""),
        cell: [...cell] as Cell,
        port,
      },
    });
  } catch (error) {
    if (error instanceof ContractFault) return;
    throw error;
  }
}

function available(kit: SiteInstallation) {
  return (
    !!kit.metadata.packPin(routeConnect.namespace) &&
    !!kit.metadata.packPin(farAccessSitePack.namespace) &&
    kit.metadata
      .packPin(settlementHoldSitePack.namespace)
      ?.version.startsWith(settlementHoldSitePack.version + "-") === true
  );
}
const current = (journal: WorldJournal, capture: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && journal.head() === capture.head && journal.read() === capture.view;

async function measure(
  journal: WorldJournal,
  kit: SiteInstallation,
  expected: GenerationSnapshot,
  input: FarAccessDemand,
  owner: DurableId,
  services: Services,
  signal: AbortSignal,
  held?: HeldRoadObservation,
) {
  if (!current(journal, expected, signal)) return;
  const observed = await readPavementPort(
    journal,
    kit,
    input.outlet,
    {
      upper: input.seam,
      halfWidthMm: input.profile.widthMm / 2,
    },
    { ...services, ...(held && { held }) },
    signal,
  );
  if (observed.kind !== "Measured" || !current(journal, expected, signal)) return;
  const stock = await measureFarAccessStock(observed, owner, input.profile, signal);
  if (!stock || !current(journal, expected, signal)) return;
  return { stock, receipt: observed.receipt };
}

type Measurement = NonNullable<Awaited<ReturnType<typeof measure>>>;
function material(input: FarAccessDemand, measured: Measurement): RegionalClaimMaterial {
  const { receipt, stock } = measured;
  return {
    owner: receipt.owner,
    ownerType: siteRoot,
    frame: receipt.frame,
    carrierRecipe: receipt.sourceRecipe,
    partition:
      input.profile.side < 0 ? "site:far-access/negative-v1" : "site:far-access/positive-v1",
    edge: [receipt.axis, ...input.seam],
    envelope: stock.bounds,
    rectangles: [stock.bounds],
    evidence: {
      kind: "site:centered-far-access/v1",
      chart: stock.chart,
      input,
      port: receipt.id,
      portDigest: receipt.digest,
      source: receipt.sourceRecipe,
      measured: stock.fingerprint,
    },
  };
}

function reviewed(
  journal: WorldJournal,
  kit: SiteInstallation,
  expected: GenerationSnapshot,
  value: FarAccessReview,
  compose: (base: GenerationExecution) => GenerationExecution,
) {
  const approval = freezeData(value);
  reviews.set(approval, { journal, kit, expected, compose });
  return approval;
}

/** The first step is an explicitly reviewed exact v2 hold, not a constructed road. */
export async function reviewFarAccessHold(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: FarAccessDemand,
  commandId: DurableId,
  services: Services,
  signal: AbortSignal,
): Promise<FarAccessReview | GenerationUnresolved> {
  const input = capture(demand);
  if (!input || !available(kit)) return unsupported;
  const expected = journal.snapshot();
  const probe = await measure(
    journal,
    kit,
    expected,
    input,
    parseDurableId("faraccess:measured", ""),
    services,
    signal,
  );
  if (!current(journal, expected, signal)) return stale;
  if (!probe) return rejected;
  const authority = siteAuthority(expected.head, kit);
  const held = await measuredRegionalClaim(expected, authority, commandId, material(input, probe));
  const admitted = await new GenerationGateway(kit.metadata, authority).admit(held.draft);
  if (!current(journal, expected, signal)) return stale;
  if (admitted.kind !== "Admitted") return unsupported;
  return reviewed(
    journal,
    kit,
    expected,
    {
      kind: "Hold",
      command: canonicalJson(held.draft),
      hash: admitted.hash,
      hold: held.plan.id,
    },
    (base) =>
      withMeasuredRegionalClaim(base, held, admitted.hash, async (snapshot, stop) => {
        const second = await measure(
          journal,
          kit,
          snapshot,
          input,
          parseDurableId("faraccess:measured", ""),
          services,
          stop,
        );
        return (
          !!second &&
          canonicalJson(material(input, second).evidence) === canonicalJson(held.plan.evidence)
        );
      }),
  );
}

function command(
  head: WorldHead,
  commandId: DurableId,
  claimed: RegionalClaimMaterial,
  hold: DurableId,
  digest: string,
): GenerationDraft {
  return {
    schemaVersion: 1,
    op: "World.Generate",
    commandId,
    world: head.world,
    seed: head.seed,
    timeline: head.timeline,
    catalog: head.catalog,
    expectedRevision: head.revision,
    // Ordinary Site vocabulary and F11 remain the publication boundary.
    context: siteAuthority(head).context,
    scope: {
      frame: claimed.frame,
      unit: "m",
      min: [claimed.envelope.min[0], -64, claimed.envelope.min[1]],
      max: [claimed.envelope.max[0], 256, claimed.envelope.max[1]],
    },
    commit: { extent: "declaredRoles", evidence: "staticGeometry", allowPartial: false },
    entities: [{ id: routeConnect.role, type: routeConnect.type, reuse: "new" }],
    constraints: [author.require(label, op, author.ref(routeConnect.role), hold, digest)],
  };
}
const route = (ir: GenerationIR) =>
  ir.constraints.some(({ expression }) => expression.kind === "call" && expression.op === op);

async function use(
  journal: WorldJournal,
  kit: SiteInstallation,
  expected: GenerationSnapshot,
  input: FarAccessDemand,
  hold: DurableId,
  owner: DurableId,
  services: Services,
  signal: AbortSignal,
  restored?: AssetBinding,
) {
  const active = expected.view.reservation(hold);
  if (!active || !current(journal, expected, signal)) return;
  const reading = await readRegionalReservation(journal, hold, kit.metadata);
  if (
    !reading ||
    reading.claims.length !== 1 ||
    reading.digest !== active.witness ||
    reading.proof.kind !== "site:centered-far-access/v1" ||
    !record(reading.proof.input) ||
    canonicalJson(reading.proof.input) !== canonicalJson(input)
  )
    return;
  const measured = await measure(journal, kit, expected, input, owner, services, signal, {
    claim: active,
    ...(restored && { restored }),
  });
  if (!measured) return;
  const claimed = material(input, measured);
  if (
    canonicalJson(reading.proof) !== canonicalJson(claimed.evidence) ||
    canonicalJson(active.bounds) !== canonicalJson(claimed.envelope)
  )
    return;
  return { active, claimed, measured };
}
type MeasuredUse = NonNullable<Awaited<ReturnType<typeof use>>>;
async function bind(
  kit: SiteInstallation,
  head: WorldHead,
  owner: DurableId,
  intent: string,
  input: FarAccessDemand,
  checked: MeasuredUse,
) {
  const { active, measured } = checked;
  const pin = kit.metadata.packPin(routeConnect.namespace);
  if (!pin) return;
  const { stock, receipt } = measured;
  const built = await bindNativeConnection(
    head,
    intent,
    pin.digest,
    owner,
    stock,
    {
      version: 1,
      source: receipt.owner,
      sourceRecipe: receipt.sourceRecipe,
      demand: { hold: active.id, input },
      witness: stock.fingerprint,
    },
    routeConnect,
  );
  // Only the rigid binding's authoritative Binary64 pose enters World.
  // The mesh, other parts, collision and model recipe remain local.
  const asset: AssetBinding = {
    ...built.asset,
    pose: {
      position: [stock.originMm[0] / 1000, 0, stock.originMm[1] / 1000],
      rotation: [0, 0, 0, 1],
    },
  };
  const heldUse: PlanarReservationUse = {
    id: owner,
    obligation: active.obligation,
    frame: active.frame,
    bounds: active.bounds,
    claims: [active.id],
    witness: active.witness,
    recipe: asset.recipe.digest,
    catalog: head.catalog,
    verifiedRevision: head.revision + 1,
  };
  const proposal: Proposal = {
    bindings: { [routeConnect.role]: owner },
    events: [
      { kind: "Reservation.Use", use: heldUse },
      { kind: "Entity.Genesis", entity: { id: owner, types: [routeConnect.type] } },
      { kind: "Asset.Bind", binding: asset },
    ],
  };
  return { ...built, asset, proposal, heldUse, packageDigest: pin.digest };
}

/** Review an actual native access strip. The exact prior v2 hold and
 * authored signed outlet must both revalidate, not merely share a label. */
export async function reviewHeldFarAccess(
  journal: WorldJournal,
  kit: SiteInstallation,
  demand: FarAccessDemand,
  hold: DurableId,
  commandId: DurableId,
  services: Services,
  signal: AbortSignal,
): Promise<FarAccessReview | GenerationUnresolved> {
  const input = capture(demand);
  if (!input || !available(kit)) return unsupported;
  const expected = journal.snapshot();
  const preview = await use(
    journal,
    kit,
    expected,
    input,
    hold,
    parseDurableId("faraccess:measured", ""),
    services,
    signal,
  );
  if (!current(journal, expected, signal)) return stale;
  if (!preview) return rejected;
  const draft = command(expected.head, commandId, preview.claimed, hold, preview.active.witness);
  const admitted = await new GenerationGateway(
    kit.metadata,
    siteAuthority(expected.head, kit),
  ).admit(draft);
  if (admitted.kind !== "Admitted") return unsupported;
  const owner = parseDurableId("faraccess:" + admitted.hash, "");
  const measured = await bind(kit, expected.head, owner, admitted.hash, input, preview);
  if (!current(journal, expected, signal)) return stale;
  if (!measured) return rejected;
  const { proposal, heldUse, asset, packageDigest } = measured;
  return reviewed(
    journal,
    kit,
    expected,
    {
      kind: "Build",
      command: canonicalJson(draft),
      hash: admitted.hash,
      hold,
    },
    (base): GenerationExecution => ({
      specialist: "faraccess:held",
      authorize(ticket, snapshot, delivery) {
        if (!route(ticket.ir)) return base.authorize(ticket, snapshot, delivery);
        if (
          ticket.intent.hash !== admitted.hash ||
          snapshot.head !== expected.head ||
          snapshot.view !== expected.view
        )
          return;
        const { id, obligation, frame, bounds, claims, witness, recipe } = heldUse;
        return {
          world: expected.head.world,
          timeline: expected.head.timeline,
          continuity: ticket.ir.context.continuity,
          genesisTypes: [routeConnect.type],
          subjectGenesis: [],
          destroyIds: [],
          roles: [routeConnect.role],
          assetBindings: [{ owner, frame, provider: routeConnect.provider, packageDigest }],
          planarUses: [{ id, obligation, frame, bounds, claims, witness, recipe }],
        };
      },
      async solve(context) {
        if (!route(context.ticket.ir)) return base.solve(context);
        return current(journal, expected, context.signal) ? { kind: "Candidate", proposal } : stale;
      },
      async verify(checked, context) {
        if (!route(context.ticket.ir)) return base.verify(checked, context);
        if (checked.before !== expected.view) return stale;
        if (checked.resultingCatalog !== kit.metadata.lock) return rejected;
        const repeated = await use(
          journal,
          kit,
          context.snapshot,
          input,
          hold,
          owner,
          services,
          context.signal,
        );
        if (!current(journal, expected, context.signal)) return stale;
        if (!repeated) return missing;
        const rebuilt = await bind(kit, expected.head, owner, admitted.hash, input, repeated);
        if (!current(journal, expected, context.signal)) return stale;
        return rebuilt &&
          canonicalJson(checked.proposal) === canonicalJson(rebuilt.proposal) &&
          canonicalJson(checked.after.asset(owner)) === canonicalJson(asset) &&
          canonicalJson(checked.after.reservationUse(owner)) === canonicalJson(heldUse) &&
          checked.after.reservation(hold) === checked.before.reservation(hold)
          ? true
          : rejected;
      },
      committed(outcome, context) {
        if (!route(context.ticket.ir)) return base.committed?.(outcome, context);
      },
    }),
  );
}

/** Both explicit operations use the existing Site coordinator, never a
 * second journal writer, no flight hook and no new compute pool. */
export async function submitFarAccessReview(
  journal: WorldJournal,
  value: FarAccessReview,
  signal: AbortSignal,
) {
  const proof = reviews.get(value);
  if (proof?.journal !== journal) return stale;
  const handle = await siteGeneration(journal, undefined, {
    installation: proof.kit,
    compose: proof.compose,
    finalizeUnpublishedReview: (ticket) => ticket.intent.hash === value.hash,
  });
  try {
    return await handle.handle(value.command, signal, { ...proof.expected, hash: value.hash });
  } catch (error) {
    if (
      error instanceof WorldFault &&
      (error.code === "StaleRevision" || error.code === "StaleObservation")
    )
      return stale;
    throw error;
  }
}

/** Restore the exact historical owner/hold/port and the Local meshes from
 * their admitted request, not from an untrusted saved surface fingerprint. */
export async function restoreFarAccess(
  journal: WorldJournal,
  kit: SiteInstallation,
  owner: DurableId,
  services: Services,
  signal: AbortSignal,
) {
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const asset = view.asset(owner),
    used = view.reservationUse(owner),
    born = journal.birthBatch(owner);
  if (
    !asset ||
    !used ||
    !born ||
    !available(kit) ||
    asset.recipe.catalog !== kit.metadata.lock ||
    asset.recipe.provider !== routeConnect.provider ||
    asset.recipe.outputType !== routeConnect.type ||
    used.recipe !== asset.recipe.digest ||
    asset.recipe.dependencyFingerprint !== born.outcome.hash ||
    used.verifiedRevision !== born.revision ||
    view.entity(owner)?.status !== "live" ||
    born.outcome.bindings[routeConnect.role] !== owner
  )
    return;
  const construction = asset.recipe.construction;
  if (
    !record(construction) ||
    !record(construction.routeConnect) ||
    !record(construction.routeConnect.demand)
  )
    return;
  const demand = construction.routeConnect.demand;
  if (typeof demand.hold !== "string") return;
  const hold = parseDurableId(demand.hold, "");
  const input = capture(demand.input);
  if (!input) return;
  const reread = await use(journal, kit, snapshot, input, hold, owner, services, signal, asset);
  if (!reread) return;
  const prior = { ...head, revision: born.priorRevision };
  const draft = command(prior, born.outcome.commandId, reread.claimed, hold, reread.active.witness);
  const admitted = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
    draft,
  );
  if (
    !current(journal, snapshot, signal) ||
    admitted.kind !== "Admitted" ||
    admitted.hash !== born.outcome.hash
  )
    return;
  const rebuilt = await bind(kit, prior, owner, admitted.hash, input, reread);
  if (
    !rebuilt ||
    !current(journal, snapshot, signal) ||
    canonicalJson(rebuilt.proposal.events) !== canonicalJson(born.events)
  )
    return;
  return rebuilt;
}
