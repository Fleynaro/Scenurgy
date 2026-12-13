import {
  author,
  ContractFault,
  canonicalHash,
  canonicalJson,
  deriveSeedDigest,
  freezeData,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  planarContains,
  planarOverlaps,
  planarTicks,
  type Catalog,
  type DurableId,
  type GenerationAuthority,
  type GenerationDraft,
  type PlanarBounds,
} from "@scenurgy/contracts";
import type {
  GenerationExecution,
  GenerationSnapshot,
  GenerationUnresolved,
} from "@scenurgy/generation";
import {
  WorldFault,
  type AssetBinding,
  type PlanarReservation,
  type Proposal,
  type WorldHistoryReader,
  type WorldView,
} from "@scenurgy/world";

const namespace = "regionhold";
const op = parseSymbol(namespace + ":reserve", "");
const witnessType = parseSymbol(namespace + ":ReservationEvidence", "");
const role = parseLocalId("carrier", "");
const hash = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/u.test(v);
const partitionId = /^[A-Za-z0-9_:/-]{1,96}$/u;

function canonicalEdge(value: unknown): value is RegionalClaimMaterial["edge"] {
  if (!Array.isArray(value) || value.length !== 3) return false;
  const [axis, x, z] = value as readonly unknown[];
  return (
    (axis === 0 || axis === 1) &&
    typeof x === "number" &&
    Number.isSafeInteger(x) &&
    typeof z === "number" &&
    Number.isSafeInteger(z)
  );
}

/** Optional installation metadata. No registered physical stocks, world-entity
 * births or default activation belong to a reservation-only operation. */
export const regionalReservationVocabulary = freezeData({
  namespace,
  version: "1.0.0",
  recipes: [],
  symbols: [
    {
      id: op,
      kind: "operation" as const,
      label: "Hold an independently measured regional footprint",
      signature: {
        args: [{ kind: "entity" as const }, { kind: "text" as const }],
        result: { kind: "boolean" as const },
      },
    },
    { id: witnessType, kind: "type" as const, label: "Reserved but not constructed" },
  ],
});

/** The regional provider nominates an exact bounded frame and independently
 * proves these shapes. The admission helper knows no road or building types. */
export interface RegionalClaimMaterial {
  readonly owner: DurableId;
  readonly ownerType: string;
  readonly frame: DurableId;
  readonly partition: string;
  readonly edge: readonly [0 | 1, number, number];
  readonly envelope: PlanarBounds;
  readonly rectangles: readonly PlanarBounds[];
  readonly carrierRecipe: string;
  readonly evidence: Readonly<Record<string, unknown>>;
}

type ClaimDocument = RegionalClaimMaterial &
  Readonly<Record<string, unknown>> &
  Pick<GenerationSnapshot["head"], "world" | "catalog" | "seed"> & {
    readonly version: 1;
    readonly status: "ReservedNotBuilt";
    readonly id: DurableId;
  };

export interface MeasuredRegionalClaim {
  readonly draft: GenerationDraft;
  readonly plan: ClaimDocument;
  readonly digest: string;
  readonly expected: GenerationSnapshot;
}

/** Stable resource identity. The witness pins policy caps and dependency
 * revisions separately; changing those must never buy another slot on a seam.
 * @param data - Exact root, frame, partition and coarse identity.
 * @returns Stable claim key; knowing it alone does not authorize issuance. */
export async function regionalClaimAddress(
  data: Pick<ClaimDocument, "world" | "seed" | "frame" | "partition" | "edge">,
): Promise<DurableId> {
  const digest = await deriveSeedDigest(data.seed, {
    feature: JSON.stringify([data.world, data.frame]),
    providerVersion: data.partition,
    purpose: "regionhold:edge",
    candidate: JSON.stringify(data.edge),
  });
  return parseDurableId(namespace + ":" + digest, "");
}

/** Prepare reviewable ordinary World.Generate against an existing carrier; no
 * new scenery roles are promised. The actual provider rechecks before F11. */
export async function measuredRegionalClaim(
  snapshot: GenerationSnapshot,
  authority: GenerationAuthority,
  commandId: DurableId,
  material: RegionalClaimMaterial,
): Promise<MeasuredRegionalClaim> {
  const { head } = snapshot;
  const box = planarTicks(material.envelope, "/hold/envelope");
  if (
    head.world !== authority.world ||
    head.catalog !== authority.catalogId ||
    material.frame !== authority.scope.frame ||
    !partitionId.test(material.partition) ||
    !canonicalEdge(material.edge) ||
    material.rectangles.length < 1 ||
    material.rectangles.length > 64 ||
    !hash(material.carrierRecipe)
  )
    throw new RangeError("Outside measured regional hold scope");
  const seen: ReturnType<typeof planarTicks>[] = [];
  for (const r of material.rectangles) {
    const shape = planarTicks(r, "/hold/rectangles");
    if (!planarContains(shape, box) || seen.some((s) => planarOverlaps(s, shape)))
      throw new RangeError("Intersecting or out-of-scope hold rectangles");
    seen.push(shape);
  }
  const data = freezeData({
    ...structuredClone(material),
    world: head.world,
    seed: head.seed,
    catalog: head.catalog,
    version: 1 as const,
    status: "ReservedNotBuilt" as const,
  });
  const plan: ClaimDocument = freezeData({ ...data, id: await regionalClaimAddress(data) });
  const digest = await canonicalHash(plan);
  const draft = freezeData({
    schemaVersion: 1 as const,
    op: "World.Generate" as const,
    commandId,
    world: head.world,
    seed: head.seed,
    timeline: head.timeline,
    catalog: head.catalog,
    expectedRevision: head.revision,
    context: authority.context,
    scope: {
      frame: data.frame,
      unit: "m",
      min: [data.envelope.min[0], authority.scope.min[1], data.envelope.min[1]] as const,
      max: [data.envelope.max[0], authority.scope.max[1], data.envelope.max[1]] as const,
    },
    commit: {
      extent: "declaredRoles" as const,
      evidence: "staticGeometry" as const,
      allowPartial: false,
    },
    entities: [
      { id: role, type: data.ownerType, reuse: "existing-only" as const, worldRef: data.owner },
    ],
    constraints: [author.require("reserve", op, author.ref(role), digest)],
  });
  return { draft, plan, digest, expected: snapshot };
}

export function regionalClaims(plan: ClaimDocument, digest: string, revision: number) {
  return plan.rectangles.map(
    (bounds, i): PlanarReservation => ({
      id: i === 0 ? plan.id : parseDurableId([plan.id, i].join(":"), ""),
      obligation: plan.id,
      owner: plan.owner,
      frame: plan.frame,
      bounds,
      catalog: plan.catalog,
      witness: digest,
      verifiedRevision: revision,
    }),
  );
}

type PreviousHeldResident = { readonly asset: AssetBinding; readonly hold: DurableId };

function vacancy(
  view: WorldView,
  plan: ClaimDocument,
  prior: readonly PreviousHeldResident[],
  verifiedScopedPrior: boolean,
): true | GenerationUnresolved {
  let inventory: ReturnType<WorldView["occupancy"]>;
  try {
    inventory = view.occupancy(plan.frame, 100);
  } catch (error) {
    if (error instanceof WorldFault && error.code === "BudgetExceeded")
      return { kind: "Unresolved", reason: "IncompleteContext" };
    throw error;
  }
  // Only the default single carrier, or the exact pair whose independently
  // read retained link is in this same reviewed claim, may occupy the frame.
  // An unrelated resident never becomes vacancy.
  const carrier = inventory.assets.find(({ owner }) => owner === plan.owner);
  if (
    inventory.assets.length !== 1 + prior.length ||
    (prior.length !== 0 &&
      (prior.length !== 2 || (!plan.evidence.sequentialPrior && !verifiedScopedPrior))) ||
    carrier?.recipe.digest !== plan.carrierRecipe ||
    prior.some(
      ({ asset, hold }) =>
        view.asset(asset.owner) !== asset ||
        !inventory.assets.includes(asset) ||
        asset.owner === carrier.owner ||
        view.reservationUse(asset.owner)?.obligation !== hold,
    ) ||
    new Set(prior.map(({ asset }) => asset.owner)).size !== prior.length
  )
    return { kind: "Unresolved", reason: "IncompleteContext" };
  if (view.reservation(plan.id)) return { kind: "Unresolved", reason: "RejectedAssignment" };
  const offered = plan.rectangles.map((r) => planarTicks(r, "/hold/wanted"));
  for (const { bounds } of inventory.reservations) {
    const actual = planarTicks(bounds, "/hold/existing");
    if (offered.some((r) => planarOverlaps(actual, r)))
      return { kind: "Unresolved", reason: "RejectedAssignment" };
  }
  return true;
}

/** Attach a reviewed reservation branch to the same installed coordinator.
 * Exact command and provider recheck, not the wire opcode, authorize a hold. */
export function withMeasuredRegionalClaim(
  base: GenerationExecution,
  reviewed: MeasuredRegionalClaim,
  approvalHash: string,
  verifyMaterial: (snapshot: GenerationSnapshot, signal: AbortSignal) => Promise<boolean>,
  prior: readonly PreviousHeldResident[] = [],
  verifiedScopedPrior = false,
): GenerationExecution {
  const { plan, digest, expected } = reviewed;
  const next = expected.head.revision + 1;
  const claims = regionalClaims(plan, digest, next);
  const proposal: Proposal = {
    bindings: { [role]: plan.owner },
    events: [
      {
        kind: "Constraint.Append",
        constraint: {
          schemaVersion: 1,
          owner: plan.owner,
          type: witnessType,
          catalog: plan.catalog,
          revision: next,
          intent: approvalHash,
          digest,
          data: plan,
        },
      },
      ...claims.map((reservation) => ({ kind: "Reservation.Claim" as const, reservation })),
    ],
  };
  const routed = (c: Parameters<GenerationExecution["authorize"]>[0]) =>
    c.ir.constraints.some(({ expression }) => expression.kind === "call" && expression.op === op);
  const pinned = (snapshot: GenerationSnapshot) =>
    snapshot.head === expected.head && snapshot.view === expected.view;
  return {
    specialist: "regionhold:admission",
    authorize(ticket, snapshot, delivery) {
      if (!routed(ticket)) return base.authorize(ticket, snapshot, delivery);
      if (!pinned(snapshot) || ticket.intent.hash !== approvalHash) return;
      const { world, timeline } = snapshot.head;
      return {
        world,
        timeline,
        continuity: ticket.ir.context.continuity,
        genesisTypes: [],
        subjectGenesis: [],
        destroyIds: [],
        roles: [role],
        relationWrites: [],
        constraintWrites: [{ owner: plan.owner, type: witnessType }],
        planarClaims: claims.map(({ owner, obligation, frame, bounds }) => ({
          owner,
          obligation,
          frame,
          bounds,
        })),
      };
    },
    async solve(context) {
      if (!routed(context.ticket)) return base.solve(context);
      if (!pinned(context.snapshot)) return { kind: "Unresolved", reason: "Stale" };
      const clear = vacancy(context.snapshot.view, plan, prior, verifiedScopedPrior);
      return clear === true ? { kind: "Candidate", proposal } : clear;
    },
    async verify(checked, context) {
      if (!routed(context.ticket)) return base.verify(checked, context);
      if (
        !pinned(context.snapshot) ||
        checked.before !== expected.view ||
        checked.resultingCatalog !== plan.catalog ||
        canonicalJson(checked.proposal) !== canonicalJson(proposal) ||
        vacancy(checked.before, plan, prior, verifiedScopedPrior) !== true ||
        checked.before.asset(plan.owner) !== checked.after.asset(plan.owner)
      )
        return false;
      if (!(await verifyMaterial(context.snapshot, context.signal))) return false;
      return claims.every((claim) => {
        const actual = checked.after.reservation(claim.id);
        return actual !== undefined && canonicalJson(actual) === canonicalJson(claim);
      });
    },
    committed(outcome, context) {
      if (!routed(context.ticket)) return base.committed?.(outcome, context);
    },
  };
}

/** Cold read of the exact same-batch witness, not of a newly guessed layout.
 * Generic claim receipts are historical evidence, never placement authority
 * or proof that their provider assigned the right physical coordinate chart. */
export async function readRegionalReservation(
  journal: WorldHistoryReader,
  id: DurableId,
  catalog: Catalog,
) {
  const { head, view } = journal.snapshot();
  const first = view.reservation(id);
  if (
    !first ||
    first.obligation !== id ||
    head.catalog !== catalog.lock ||
    first.catalog !== catalog.lock
  )
    return;
  const batch = journal.batchAtRevision(first.verifiedRevision);
  const receipt = batch?.events.find(
    (e) => e.kind === "Constraint.Append" && e.constraint.type === witnessType,
  );
  if (!batch || receipt?.kind !== "Constraint.Append" || receipt.constraint.owner !== first.owner)
    return;
  const saved = receipt.constraint;
  const raw = saved.data;
  if (
    raw.version !== 1 ||
    raw.status !== "ReservedNotBuilt" ||
    typeof raw.partition !== "string" ||
    !partitionId.test(raw.partition) ||
    !canonicalEdge(raw.edge)
  )
    return;
  const body = raw as ClaimDocument;
  let digest: string;
  let address: DurableId;
  try {
    digest = await canonicalHash(body);
    address = await regionalClaimAddress(body);
  } catch (error) {
    if (error instanceof ContractFault || error instanceof TypeError) return;
    throw error;
  }
  if (
    body.id !== id ||
    digest !== first.witness ||
    digest !== saved.digest ||
    body.world !== head.world ||
    body.seed !== head.seed ||
    body.catalog !== head.catalog ||
    body.owner !== first.owner ||
    body.frame !== first.frame ||
    !Array.isArray(body.rectangles) ||
    body.rectangles.length < 1 ||
    body.rectangles.length > 64 ||
    address !== id
  )
    return;
  const claims = regionalClaims(body, digest, batch.revision);
  if (
    batch.events.length !== claims.length + 1 ||
    batch.outcome.hash !== saved.intent ||
    !claims.every((claim, i) => {
      const event = batch.events[i + 1],
        active = view.reservation(claim.id);
      return (
        event?.kind === "Reservation.Claim" &&
        active !== undefined &&
        canonicalJson(event.reservation) === canonicalJson(claim) &&
        canonicalJson(active) === canonicalJson(claim)
      );
    }) ||
    journal.head() !== head ||
    journal.read() !== view
  )
    return;
  return { kind: "ReservedNotBuilt" as const, edge: id, digest, claims, proof: body.evidence };
}
