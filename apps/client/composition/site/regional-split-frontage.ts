import {
  canonicalHash,
  canonicalJson,
  freezeData,
  GenerationGateway,
  parseDurableId,
  parseLocalId,
  parseSymbol,
  planarOverlaps,
  planarTicks,
  type DurableId,
} from "@scenurgy/contracts";
import type { GenerationSnapshot } from "@scenurgy/generation";
import { siteRoot } from "@scenurgy/settlement-pack";
import {
  siteAuthority,
  type SiteInstallation,
  type SiteProviderPack,
} from "@scenurgy/settlement-pack/specialists";
import {
  occupiedAssetBounds,
  type AssetBinding,
  type PlanarReservation,
  type PlanarReservationUse,
  type Proposal,
  type WorldJournal,
} from "@scenurgy/world";
import { routeConnect } from "../transport/native-connect-contract";
import { bindNativeConnection } from "../transport/native-connect-stock";
import {
  inspectHeldSplitBearing,
  regionalStripBounds,
  type RegionalBearingServices,
} from "./regional-bearing";
import {
  regionalFrontageDraft,
  reviewVerifiedRegionalRoad,
  type PreparedRegionalRoad,
} from "./regional-frontage";
import { neighborRoadWitnessType, readNeighborRoadGrants } from "./regional-neighbor-grants";
import type { RegionalSelectionPolicy } from "./regional-selection";
import type { Cell } from "@scenurgy/settlement-pack";
import { regionalThroughSeamSitePack, type RegionalRoadHalf } from "./regional-seam";

const namespace = "regionsplit";
const version = "1.0.0";
const edition = "site:held-split-frontage/v1";
const separateEdition = "site:separately-granted-frontage/v1";
const closedProfile = "site:held-frontage/v1";
const marker = parseSymbol(namespace + ":TwoOwners", "");
const evidenceType = parseSymbol(namespace + ":ExactHalf", "");
const carrierRole = parseLocalId("carrier", "");
const pavement = parseLocalId("pavement", "");
const sides = ["lower", "upper"] as const;
const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const occupied = { kind: "Unresolved", reason: "RejectedAssignment" } as const;
const current = (world: WorldJournal, before: GenerationSnapshot, signal: AbortSignal) =>
  !signal.aborted && world.head() === before.head && world.read() === before.view;

const pinned = (kit: SiteInstallation, pack: SiteProviderPack) =>
  kit.metadata.packPin(pack.namespace)?.version.startsWith(pack.version + "-") === true;

/** Opt-in split ownership; the same held-road review capability owns
 * publication. Installing metadata does not place two objects. */
export const regionalSplitFrontageSitePack: SiteProviderPack = freezeData({
  namespace,
  version,
  recipes: [],
  symbols: [
    {
      id: marker,
      kind: "value",
      label: "Separate exclusive road half-uses at one measured terminal cut",
    },
    { id: evidenceType, kind: "type", label: "Independently bound half of a common regional road" },
  ],
});

type SplitBearing = NonNullable<Awaited<ReturnType<typeof inspectHeldSplitBearing>>>;
interface Custody {
  readonly source: AssetBinding;
  readonly owners: Readonly<Record<RegionalRoadHalf, DurableId>>;
  readonly previous: Readonly<Record<RegionalRoadHalf, AssetBinding | undefined>>;
  readonly priorWhole: boolean;
}

/** @param before - Exact World view. @param hold - Selected original scope.
 * @returns Stable logical identities and physically present known siblings.
 * Catalog capture prevents an archived whole road from being reinterpreted. */
async function identities(
  before: GenerationSnapshot,
  hold: DurableId,
): Promise<Custody | undefined> {
  const [root, extra] = before.view.byType(siteRoot, undefined, 2);
  const source = root && before.view.asset(root.id);
  if (!root || extra || !source || root.status !== "live") return undefined;
  const key = { catalog: before.head.catalog, tract: source.owner, hold };
  const hash = (half: RegionalRoadHalf) => canonicalHash({ ...key, edition, half });
  const [lower, upper, old] = await Promise.all([
    hash("lower"),
    hash("upper"),
    canonicalHash({ ...key, edition: closedProfile }),
  ]);
  const owners = {
    lower: parseDurableId(namespace + ":" + lower, ""),
    upper: parseDurableId(namespace + ":" + upper, ""),
  };
  const previous = {
    lower: before.view.asset(owners.lower),
    upper: before.view.asset(owners.upper),
  };
  return {
    source,
    owners,
    previous,
    priorWhole: !!before.view.entity(parseDurableId("regionfrontage:" + old, "")),
  };
}

type LocalHalf = Pick<SplitBearing["lower"], "layouts" | "digest"> & {
  readonly evidence: Pick<
    SplitBearing["lower"]["evidence"],
    "fromMm" | "toMm" | "edge" | "originMm"
  >;
};
interface PhysicalHalves extends Pick<SplitBearing, "seam" | "source"> {
  readonly lower: LocalHalf;
  readonly upper: LocalHalf;
}
interface HalfGrant {
  readonly hold: DurableId;
  readonly digest: string;
  readonly claims: readonly PlanarReservation[];
  readonly profile?: typeof separateEdition;
}

/** @param checked - Both actual half-road profiles and independently paired cut.
 * @param custody - Exact World owners. @param grant - This side's independently captured obligation.
 * @param widthMm - Shared measured width. @param mode - One independently authorized side.
 * @param kit - Current native providers. @returns Shape and ordinary event recipe for one side. */
async function physical(
  checked: PhysicalHalves,
  custody: Pick<Custody, "source" | "owners" | "previous">,
  grant: HalfGrant,
  widthMm: number,
  mode: RegionalRoadHalf,
  kit: SiteInstallation,
): Promise<PreparedRegionalRoad | undefined> {
  const { source, owners } = custody;
  const { hold, profile = edition } = grant;
  const { seam } = checked;
  const stock = checked[mode],
    [near, far] = stock.layouts;
  const side = seam.sides[mode === "lower" ? 0 : 1];
  const owner = owners[mode],
    opposite = owners[mode === "lower" ? "upper" : "lower"];
  const pin = kit.metadata.packPin(routeConnect.namespace);
  if (!near || !far || !pin || !seam.separatelyTerminated || source !== checked.source)
    return undefined;
  const { fromMm, toMm, edge, originMm } = stock.evidence;
  // Exact metre presentation of copied integral World bounds. Only one open
  // half is consumed; a face at the cut contributes zero horizontal area.
  const bounds = regionalStripBounds(fromMm, toMm, edge.axis, widthMm);
  const ticks = planarTicks(bounds, "/region/separate/bounds");
  const claims = grant.claims
    .filter(({ bounds }) => planarOverlaps(ticks, planarTicks(bounds, "/region/separate/claim")))
    .map(({ id }) => id)
    .sort();
  if (!claims.length || claims.length > 8) return undefined;
  const proof = await canonicalHash({
    edition: profile,
    hold,
    half: mode,
    seam: seam.shared,
    actual: stock.digest,
    bounds,
    claims,
    mate: opposite,
  });
  return {
    owner,
    source,
    bounds,
    claims,
    proof,
    protect: sides.flatMap((other) => {
      const existing = custody.previous[other];
      return existing ? [existing] : [];
    }),
    async assemble(head, intent) {
      const baked = await bindNativeConnection(
        head,
        intent,
        pin.digest,
        owner,
        { parts: { [pavement]: { id: owner, ...near.stock.layer } }, fingerprint: stock.digest },
        {
          version: 1,
          source: source.owner,
          sourceRecipe: source.recipe.digest,
          demand: {
            edition: profile,
            hold,
            mode,
            widthMm,
            cut: seam.shared,
            expectedOpposite: opposite,
          },
          witness: proof,
        },
        routeConnect,
        {
          coarse: {
            parts: { [pavement]: { id: owner, ...far.stock.layer } },
            fingerprint: stock.digest,
          },
          ports: [side.port],
        },
      );
      const [a, b] = originMm;
      const asset: AssetBinding = {
        ...baked.asset,
        pose: { position: [a / 1000, 0, b / 1000], rotation: [0, 0, 0, 1] },
      };
      const actual = occupiedAssetBounds(asset);
      // A loose request cannot buy additional ground or clone the existing
      // road. Check the native emitted signed rectangle, not a profile label.
      if (
        actual.min[0] !== bounds.min[0] ||
        actual.max[0] !== bounds.max[0] ||
        actual.min[2] !== bounds.min[1] ||
        actual.max[2] !== bounds.max[1]
      )
        return undefined;
      const used: PlanarReservationUse = {
        id: owner,
        obligation: hold,
        frame: source.frame,
        bounds,
        claims,
        witness: grant.digest,
        recipe: asset.recipe.digest,
        catalog: head.catalog,
        verifiedRevision: head.revision + 1,
      };
      const data = freezeData({
        edition: profile,
        hold,
        owner,
        mode,
        road: asset.recipe.digest,
        expectedOpposite: opposite,
        seam,
        proof,
      });
      const witness = {
        schemaVersion: 1 as const,
        owner: source.owner,
        type: grant.profile ? neighborRoadWitnessType : evidenceType,
        catalog: head.catalog,
        revision: used.verifiedRevision,
        intent,
        data,
        digest: await canonicalHash(data),
      };
      const proposal: Proposal = {
        bindings: { [carrierRole]: source.owner, [routeConnect.role]: owner },
        events: [
          { kind: "Reservation.Use", use: used },
          { kind: "Entity.Genesis", entity: { id: owner, types: [routeConnect.type] } },
          { kind: "Asset.Bind", binding: asset },
          { kind: "Constraint.Append", constraint: witness },
        ],
      };
      return { ...baked, asset, used, proposal, witness, pin };
    },
  };
}

/** @param journal - Current World. @param kit - Exact installation. @param before - Scope fence.
 * @param hold - Original declaration. @param side - Reprepared native evidence for an existing owner.
 * @param old - The exact current projected binding. @returns Proof of predecessor ownership, not a grant. */
async function reopenSide(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  hold: DurableId,
  side: PreparedRegionalRoad,
  old: AssetBinding,
) {
  const born = journal.birthBatch(old.owner),
    used = before.view.reservationUse(old.owner);
  if (
    !born ||
    !used ||
    old.owner !== side.owner ||
    used.obligation !== hold ||
    used.recipe !== old.recipe.digest ||
    used.verifiedRevision !== born.revision ||
    before.view.entity(old.owner)?.status !== "live" ||
    before.view.asset(old.owner) !== old
  )
    return undefined;
  const prior = { ...before.head, revision: born.priorRevision };
  const request = regionalFrontageDraft(prior, born.outcome.commandId, hold, side);
  const accepted = await new GenerationGateway(kit.metadata, siteAuthority(prior, kit)).admit(
    request,
  );
  if (accepted.kind !== "Admitted" || accepted.hash !== born.outcome.hash) return undefined;
  const replay = await side.assemble(prior, accepted.hash);
  return replay &&
    canonicalJson(replay.proposal.events) === canonicalJson(born.events) &&
    canonicalJson(replay.proposal.bindings) === canonicalJson(born.outcome.bindings) &&
    canonicalJson(replay.asset) === canonicalJson(old)
    ? replay
    : undefined;
}

/** Prepare committed and tentative owners together, but authorize neither.
 * In the presence of a real other half, it must deterministically cold-reopen
 * from its own birth batch and exact authored contract. Runtime opening order
 * or a provider assertion cannot manufacture an existing mate. */
async function checkedSides(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  hold: DurableId,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  if (
    before.head.parent ||
    before.head.catalog !== kit.metadata.lock ||
    !pinned(kit, regionalSplitFrontageSitePack) ||
    !pinned(kit, regionalThroughSeamSitePack)
  )
    return undefined;
  const custody = await identities(before, hold);
  if (!custody || custody.priorWhole || !current(journal, before, signal)) return undefined;
  const first = custody.previous.lower ?? custody.previous.upper;
  const second =
    custody.previous.lower && custody.previous.upper ? custody.previous.upper : undefined;
  const checked = await inspectHeldSplitBearing(journal, kit, hold, widthMm, services, signal, [
    first,
    second,
  ]);
  if (!checked || !current(journal, before, signal)) return undefined;
  const grant = { hold, digest: checked.lower.evidence.claimDigest, claims: checked.claims };
  const lower = await physical(checked, custody, grant, widthMm, "lower", kit);
  const upper = await physical(checked, custody, grant, widthMm, "upper", kit);
  if (
    !lower ||
    !upper ||
    planarOverlaps(planarTicks(lower.bounds, ""), planarTicks(upper.bounds, ""))
  )
    return undefined;
  const retained = [];
  for (const side of [lower, upper]) {
    const old = before.view.asset(side.owner);
    if (old) {
      const replay = await reopenSide(journal, kit, before, hold, side, old);
      if (!replay) return undefined;
      retained.push(replay);
    }
  }
  return current(journal, before, signal)
    ? { lower, upper, retained, seam: checked.seam }
    : undefined;
}

/** @param value - Untyped construction metadata from one current World binding.
 * @returns Only its already saved split width, for inexpensive negative checks.
 * A match never replaces independently rebuilding the historical event. */
function savedSplitWidth(value: unknown): number | undefined {
  const object = (v: unknown): v is Record<string, unknown> =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  if (!object(value) || !object(value.routeConnect) || !object(value.routeConnect.demand))
    return undefined;
  const { edition: shape, widthMm } = value.routeConnect.demand;
  return shape === edition && typeof widthMm === "number" && Number.isSafeInteger(widthMm)
    ? widthMm
    : undefined;
}

/** Explicit independent proposals for either half. An old through port
 * cannot be consumed: its whole owner already occupies both positive-area
 * rectangles. The same held writer reviews each separate use at its own head.
 * @param journal - Live World. @param kit - Opt-in exact edition.
 * @param hold - Previously held regional scope. @param mode - One actual half.
 * @param widthMm - Exact common width. @param commandId - Unique reviewed command.
 * @param services - Existing single World ComputePool. @param signal - Review lifetime. */
export async function reviewRegionalSplitFrontage(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  mode: RegionalRoadHalf,
  widthMm: number,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  if (!pinned(kit, regionalSplitFrontageSitePack) || !sides.includes(mode)) return unsupported;
  const before = journal.snapshot();
  const custody = await identities(before, hold);
  signal.throwIfAborted();
  if (!current(journal, before, signal)) return stale;
  if (
    custody?.priorWhole ||
    custody?.previous[mode] ||
    (custody && before.view.entity(custody.owners[mode]))
  )
    return occupied;
  const other = mode === "lower" ? custody?.previous.upper : custody?.previous.lower;
  if (other && savedSplitWidth(other.recipe.construction) !== widthMm) return occupied;
  return reviewVerifiedRegionalRoad(
    journal,
    kit,
    hold,
    commandId,
    async (snapshot, lifetime) => {
      const result = await checkedSides(journal, kit, snapshot, hold, widthMm, services, lifetime);
      return result?.[mode];
    },
    signal,
  );
}

/** @param journal - Cold or live authoritative journal. @param kit - Exact installed stock.
 * @param hold - Corresponding old original common declaration. @param widthMm - Exact section.
 * @param services - Same World worker. @param signal - Scope lifetime.
 * @returns Durable split mate only if both independently authored half receipts
 * reappear with identical bytes. A single paid-looking hold is never a road. */
export async function readRegionalSplitPair(
  journal: WorldJournal,
  kit: SiteInstallation,
  hold: DurableId,
  widthMm: number,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const before = journal.snapshot();
  const custody = await identities(before, hold);
  if (!custody?.previous.lower || !custody.previous.upper || !current(journal, before, signal))
    return undefined;
  const checked = await checkedSides(journal, kit, before, hold, widthMm, services, signal);
  const [lower, upper] = checked?.retained ?? [];
  return checked && lower && upper ? { lower, upper, seam: checked.seam } : undefined;
}

/** Prepare the native halves against two unrelated *actual* reservation
 * records, never substitute a full held settlement. Both branch command
 * envelopes still use the ordinary held-road F11 driver.
 * @param journal - Original World. @param kit - Exact dormant installation.
 * @param before - Current frame. @param policy - Prior typed region restrictions.
 * @param region - Either incident member. @param services - Shared pool.
 * @param signal - Lifetime. @returns Reprepared pair and verified earlier bodies. */
async function independentlyGrantedSides(
  journal: WorldJournal,
  kit: SiteInstallation,
  before: GenerationSnapshot,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  if (!current(journal, before, signal)) return undefined;
  const prepared = await readNeighborRoadGrants(journal, kit, policy, region, services, signal);
  if (!prepared || !current(journal, before, signal) || prepared.lower.edge === prepared.upper.edge)
    return undefined;
  const custody = {
    source: prepared.physical.source,
    owners: prepared.owners,
    previous: prepared.previous,
  };
  const compile = (side: RegionalRoadHalf) =>
    physical(
      prepared.physical,
      custody,
      {
        hold: prepared[side].edge,
        digest: prepared[side].digest,
        claims: prepared[side].claims,
        profile: separateEdition,
      },
      policy.pavementWidthMm,
      side,
      kit,
    );
  const [lower, upper] = await Promise.all([compile("lower"), compile("upper")]);
  if (
    !lower ||
    !upper ||
    planarOverlaps(planarTicks(lower.bounds, ""), planarTicks(upper.bounds, ""))
  )
    return undefined;
  const retained = [];
  for (const [half, side] of [
    ["lower", lower],
    ["upper", upper],
  ] as const) {
    const old = prepared.previous[half];
    if (old) {
      // Verify the real native/cold body with its own actual claim before
      // trusting the claimed port. Nothing from the counterpart's grant
      // can silently authorize this side's footprint.
      const replay = await reopenSide(journal, kit, before, prepared[half].edge, side, old);
      if (!replay) return undefined;
      retained.push(replay);
    }
  }
  const own = prepared.requested === "lower" ? lower : upper;
  const frames = (half: RegionalRoadHalf) => {
    const { originMm, pages } = prepared.physical[half].evidence;
    return { originMm, pages };
  };
  return current(journal, before, signal)
    ? {
        own,
        hold: prepared[prepared.requested].edge,
        retained,
        seam: prepared.seam,
        source: prepared.physical.source.owner,
        pages: {
          lower: frames("lower"),
          upper: frames("upper"),
        },
        claims: [...prepared.lower.claims, ...prepared.upper.claims],
      }
    : undefined;
}

/** @param journal - Exact World. @param kit - Producing opt-in kit.
 * @param policy - Original captured bounded region requirements. @param region - This owner.
 * @param commandId - Requested real route command identity. @param services - Existing pool.
 * @param signal - Lifetime. @returns Standard reviewed frontage receipt for one exact grant. */
export async function reviewIndependentlyGrantedRoad(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  commandId: DurableId,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  signal.throwIfAborted();
  const before = journal.snapshot();
  // Snapshot the explicit host input; it cannot silently widen between
  // the preliminary measure, review and the causal second F11 read.
  const request = freezeData(structuredClone({ policy, region }));
  const initial = await independentlyGrantedSides(
    journal,
    kit,
    before,
    request.policy,
    request.region,
    services,
    signal,
  );
  if (!current(journal, before, signal)) return stale;
  if (!initial) return { kind: "Unresolved", reason: "IncompleteContext" } as const;
  if (before.view.entity(initial.own.owner)) return occupied;
  const obligation = initial.hold;
  let staged: PreparedRegionalRoad | undefined = initial.own;
  return reviewVerifiedRegionalRoad(
    journal,
    kit,
    obligation,
    commandId,
    async (snapshot, lifetime) => {
      // Only the very first review stage may borrow the unchanged
      // preparation. F11 must independently read both claims and geometry.
      const ready = staged;
      staged = undefined;
      if (ready && snapshot.head === before.head && snapshot.view === before.view) return ready;
      return (
        await independentlyGrantedSides(
          journal,
          kit,
          snapshot,
          request.policy,
          request.region,
          services,
          lifetime,
        )
      )?.own;
    },
    signal,
  );
}

/** @param journal - Cold or live exact World. @param kit - Matching installation.
 * @param policy - Original scoped requirement. @param region - Either side.
 * @param services - Existing Worker. @param signal - Capture lifetime.
 * @returns Native pair only after both distinct grants and owner births reappear. */
export async function readIndependentlyGrantedRoadPair(
  journal: WorldJournal,
  kit: SiteInstallation,
  policy: RegionalSelectionPolicy,
  region: Cell,
  services: RegionalBearingServices,
  signal: AbortSignal,
) {
  const before = journal.snapshot();
  const known = await independentlyGrantedSides(
    journal,
    kit,
    before,
    policy,
    region,
    services,
    signal,
  );
  const [lower, upper] = known?.retained ?? [];
  return known && lower && upper && lower.used.obligation !== upper.used.obligation
    ? {
        lower,
        upper,
        seam: known.seam,
        source: known.source,
        pages: known.pages,
        claims: known.claims,
      }
    : undefined;
}
