import { hashAssetRecipe, validatePreparedAsset, type PreparedAsset } from "@scenurgy/asset-sdk";
import type { BondWear, FlatFractureState } from "@scenurgy/asset-runtime";
import {
  canonicalHash,
  canonicalJson,
  parseLocalId,
  parseSymbol,
  type DurableId,
} from "@scenurgy/contracts";
import {
  WorldFault,
  type AssetBinding,
  type ConstraintWitness,
  type WorldJournal,
} from "@scenurgy/world";

/** Explicit host-installed constraint language. Not a registration in World.Generate. */
export const joineryWearLanguage = parseSymbol("asset:JoineryWear.v1", "");

/** Last receipt location for this owner and language; exact World revision alone is not a state token. */
export interface WearPredecessor {
  readonly revision: number;
  readonly digest: string;
}

/** Cumulative wear only. A broken bond is precisely a row saturated to 1; do not persist it twice. */
export interface JoineryWearRecord {
  readonly version: 1;
  readonly provider: string;
  readonly packageDigest: string;
  readonly assetRecipe: string;
  readonly fractureRecipe: string;
  readonly prior: WearPredecessor | null;
  readonly wear: readonly BondWear[];
}

export type WearSnapshot = ReturnType<WorldJournal["snapshot"]>;

export interface RetainedJoineryWear {
  readonly binding: AssetBinding;
  readonly prepared: PreparedAsset;
  readonly predecessor: WearPredecessor | null;
  /** Undefined only for a verified intact owner with no wear witness since genesis. */
  readonly state?: FlatFractureState;
}

/** @param raw - Bounded detached input. @param names - Closed key set. @returns Readable record if all keys match. */
export function exactRecord(
  raw: unknown,
  names: readonly string[],
): Readonly<Record<string, unknown>> | undefined {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return;
  const object = raw as Readonly<Record<string, unknown>>;
  if (
    Object.keys(object).length !== names.length ||
    !names.every((name) => Object.hasOwn(object, name))
  )
    return;
  return object;
}

/** @param value - Untrusted stored value. @returns Canonical SHA-256 spelling. */
export const wearDigest = (value: unknown): value is string =>
  typeof value === "string" && value.length === 64 && /^[a-f0-9]{64}$/u.test(value);

/** @param data - Prior witness token, not an approval. @returns Null for an intact owner. */
export function readWearPredecessor(data: unknown): WearPredecessor | null | undefined {
  if (data === null) return null;
  const row = exactRecord(data, ["revision", "digest"]);
  if (
    !row ||
    !wearDigest(row.digest) ||
    typeof row.revision !== "number" ||
    !Number.isSafeInteger(row.revision) ||
    row.revision < 1
  )
    return;
  return { revision: row.revision, digest: row.digest };
}

/** @param e - Archived subject envelope. @param recipe - Unchanged original binding.
 * @returns Only canonical sparse rows referring to actual provider bonds. */
function decodeRecord(e: ConstraintWitness, recipe: PreparedAsset): JoineryWearRecord | undefined {
  const graph = recipe.construction.fracture;
  const row = exactRecord(e.data, [
    "version",
    "provider",
    "packageDigest",
    "assetRecipe",
    "fractureRecipe",
    "prior",
    "wear",
  ]);
  if (
    !row ||
    row.version !== 1 ||
    graph.kind !== "local" ||
    row.provider !== recipe.provider ||
    row.packageDigest !== recipe.packageDigest ||
    row.assetRecipe !== recipe.digest ||
    row.fractureRecipe !== graph.recipe ||
    !Array.isArray(row.wear)
  )
    return;
  const candidate: readonly unknown[] = row.wear;
  const prior = readWearPredecessor(row.prior);
  if (
    prior === undefined ||
    (prior !== null && prior.revision >= e.revision) ||
    candidate.length === 0 ||
    candidate.length > graph.bonds.length ||
    candidate.length > 256
  )
    return;
  const keys = new Set<string>(graph.bonds.map((b) => b.id));
  const wear: BondWear[] = [];
  let last = "";
  for (const value of candidate) {
    const r = exactRecord(value, ["bond", "wear"]);
    if (
      !r ||
      typeof r.bond !== "string" ||
      r.bond <= last ||
      !keys.has(r.bond) ||
      typeof r.wear !== "number" ||
      !Number.isFinite(r.wear) ||
      r.wear <= 0 ||
      r.wear > 1
    )
      return;
    const bond = parseLocalId(r.bond, "/joineryWear/bond");
    last = bond;
    wear.push(Object.freeze({ bond, wear: r.wear }));
  }
  return Object.freeze({
    version: 1,
    provider: recipe.provider,
    packageDigest: recipe.packageDigest,
    assetRecipe: recipe.digest,
    fractureRecipe: graph.recipe,
    prior,
    wear: Object.freeze(wear),
  });
}

/** @param journal - Ordinary authoritative replay index. @param snapshot - Immutable read cut.
 * @param owner - Instance that must still own its original asset. @param stamp - Exact wear revision.
 * @returns The uniquely paired append; no scan across World history or unrelated actions. */
function linkedAppend(
  journal: WorldJournal,
  snapshot: WearSnapshot,
  owner: DurableId,
  stamp: WearPredecessor,
): ConstraintWitness | undefined {
  const head = snapshot.head;
  if (stamp.revision > head.revision) return;
  const batch = journal.batchAtRevision(stamp.revision);
  const event = batch?.events[0];
  if (
    !batch ||
    batch.world !== head.world ||
    batch.catalog !== head.catalog ||
    batch.events.length !== 1 ||
    event?.kind !== "Constraint.Append"
  )
    return;
  const e = event.constraint;
  if (
    e.owner !== owner ||
    e.type !== joineryWearLanguage ||
    e.catalog !== head.catalog ||
    e.revision !== stamp.revision ||
    e.digest !== stamp.digest ||
    e.intent !== batch.outcome.hash ||
    canonicalJson(batch.outcome.bindings) !== canonicalJson({ stock: owner })
  )
    return;
  const receipt =
    batch.timeline === head.timeline
      ? journal.receipt(batch.outcome.commandId)
      : journal.inheritedReceipt(batch.timeline, batch.outcome.commandId);
  return receipt?.kind === "Committed" &&
    receipt.admission &&
    receipt.cursor <= head.commandCursor &&
    receipt.world === head.world &&
    receipt.catalog === head.catalog &&
    receipt.timeline === batch.timeline &&
    receipt.firstSequence === batch.firstSequence &&
    canonicalJson(receipt.outcome) === canonicalJson(batch.outcome)
    ? e
    : undefined;
}

/**
 * Read trusted archive data at an exact in-process cut, then independently check the retained
 * recipe, latest body, paired receipt, and immediate monotonic predecessor. The storage
 * adapter still owns whole archive integrity; a receipt is not a signature. No action is
 * re-executed, no new poses assumed, and no unrelated World history is scanned.
 * @param journal - Ordinary Journal persistence/replay owner.
 * @param snapshot - Current, paired immutable head and view captured by that Journal.
 * @param owner - An existing live asset owner in the authorized scope.
 * @returns Verified original binding and known wear, or unavailable for unsupported stock.
 */
export async function readRetainedJoineryWear(
  journal: WorldJournal,
  snapshot: WearSnapshot,
  owner: DurableId,
): Promise<RetainedJoineryWear | undefined> {
  if (journal.head() !== snapshot.head || journal.read() !== snapshot.view) return;
  const binding = snapshot.view.asset(owner);
  if (
    !binding ||
    snapshot.view.entity(owner)?.status !== "live" ||
    binding.recipe.catalog !== snapshot.head.catalog
  )
    return;
  const prepared = validatePreparedAsset(binding.recipe);
  const graph = prepared.construction.fracture;
  if (graph.kind !== "local" || graph.pieces.length > 128 || graph.bonds.length > 256) return;
  const { digest, ...asset } = prepared;
  if ((await hashAssetRecipe(asset)) !== digest)
    throw new WorldFault("InvalidProposal", "Corrupt retained joinery asset digest");
  const latest = snapshot.view.lastConstraint(owner, joineryWearLanguage);
  if (latest === undefined) return { binding, prepared, predecessor: null };
  const stamp = Object.freeze({ revision: latest.revision, digest: latest.digest });
  const e = linkedAppend(journal, snapshot, owner, stamp);
  const data = e && decodeRecord(e, prepared);
  if (
    !e ||
    !data ||
    e.digest !== (await canonicalHash(e.data)) ||
    canonicalJson(e) !== canonicalJson(latest)
  )
    throw new WorldFault("InvalidProposal", "Corrupt retained joinery wear witness");
  if (data.prior !== null) {
    const older = linkedAppend(journal, snapshot, owner, data.prior);
    const previous = older && decodeRecord(older, prepared);
    const latestWear = new Map(data.wear.map((r) => [r.bond, r.wear]));
    if (
      !older ||
      !previous ||
      older.digest !== (await canonicalHash(older.data)) ||
      previous.wear.some((r) => (latestWear.get(r.bond) ?? 0) < r.wear) ||
      canonicalJson(previous.wear) === canonicalJson(data.wear)
    )
      throw new WorldFault("InvalidProposal", "Corrupt joinery wear predecessor");
  }
  return {
    binding,
    prepared,
    predecessor: stamp,
    state: Object.freeze({
      version: 1,
      owner,
      assetRecipe: digest,
      fractureRecipe: graph.recipe,
      wear: data.wear,
    }),
  };
}
