import { placedFloorSupportQuery } from "@scenurgy/asset-sdk";
import type {
  PlacedFloorEvidence,
  PlacedFloorSource,
  ProviderInput,
  ProviderRead,
} from "@scenurgy/asset-sdk";
import {
  canonicalHash,
  canonicalJson,
  freezeData,
  type Catalog,
  type CatalogScope,
  type DurableId,
  type QualifiedSymbol,
} from "@scenurgy/contracts";
import type { AssetBinding, WorldJournal } from "@scenurgy/world";
import type { GenerationSnapshot } from "../execution/coordinator";
import type { FramedEvidenceScope } from "./framed-planar-evidence";

/** A trusted host may narrow an existing geometric plane, never change its datum. */
export interface PlacedFloorDemand {
  /** The single provisional or retained consumer identity authorized by the host. */
  readonly recipient: DurableId;
  /** Expected authorized source, rejoined to the actual live binding before issue. */
  readonly source: PlacedFloorSource;
  /** Exact authorized dependency volume in the same frame. Only its XZ rectangle is support. */
  readonly scope: FramedEvidenceScope;
}

type Job = Pick<
  ProviderInput<unknown>,
  "catalog" | "seed" | "token" | "feature" | "frame" | "scope" | "reads"
>;

/** Projection of one manifest-resolved operation. Never take this declaration from a recipe. */
export interface PlacedFloorReader {
  /** Selected installed operation identity. */
  readonly provider: QualifiedSymbol;
  /** Exact concrete output, not merely an eligible abstract type. */
  readonly outputType: QualifiedSymbol;
  /** Read contracts taken from the operation’s verified manifest. */
  readonly planReads: readonly string[];
}

/** Read-only in-process evidence. Structured-cloned data alone cannot mint a new lease. */
export interface PlacedFloorLease {
  /** Original, immutable bearing projection for deriving a proposed pose. */
  readonly evidence: PlacedFloorEvidence;
  /** @returns Whether this exact live World view still owns the observation. */
  current(): boolean;
  /** @param job - Receiver's current scoped operation, with no injected reads.
   * @param reader - Manifest-resolved receiver.
   * @param requests - Exact local plan query; a retained recipe may only recheck this same known query.
   * @returns Scoped dependency input and its durable recipe fingerprint, or classified lack of evidence. */
  bind(
    job: Job,
    reader: PlacedFloorReader,
    requests: unknown,
  ): Promise<
    | {
        readonly kind: "Witness";
        readonly read: ProviderRead;
        readonly fingerprint: string;
      }
    | { readonly kind: "Unknown"; readonly reason: "IncompleteContext" | "Unsupported" | "Stale" }
  >;
}

/** @param binding - Independently resolved original owner.
 * @param surface - Exact named, physically verified native slot.
 * @returns A detached source selector, not itself an observation or proof. */
export function placedFloorSource(binding: AssetBinding, surface: string): PlacedFloorSource {
  const { owner, frame, pose, recipe } = binding;
  return freezeData({
    owner,
    frame,
    pose: structuredClone(pose),
    provider: recipe.provider,
    packageDigest: recipe.packageDigest,
    recipeVersion: recipe.recipeVersion,
    recipeDigest: recipe.digest,
    surface,
  });
}

/** @param requests - Dependency requests from the selected installed operation.
 * @returns True only for one parameterless granted query. Lists with duplicates, extra authority
 * or a caller-supplied owner or room must not acquire the observation. */
function asksForPlacedFloor(requests: unknown): boolean {
  if (!Array.isArray(requests) || requests.length !== 1) return false;
  const entry: unknown = requests[0];
  return (
    typeof entry === "object" &&
    entry !== null &&
    Object.keys(entry).length === 3 &&
    "key" in entry &&
    entry.key === placedFloorSupportQuery.key &&
    "contract" in entry &&
    entry.contract === placedFloorSupportQuery.contract &&
    "request" in entry &&
    entry.request === null
  );
}

/**
 * Seal a bounded plane proved by an installed physical issuer. This is not a geometry validator
 * and must never be called with a claimed floor from Director input, a raw worker proposal or an
 * unverified archive. The issuer proves complete native coverage first. This seam additionally
 * checks live ownership, recipe/pose, world, exact frame and operation scope.
 * @param journal - Authoritative owning journal; no writes are issued by this API.
 * @param snapshot - The exact view used by the physical verification, not a reconstructed token.
 * @param installation - Original authenticated catalog and active setting for both roles.
 * @param demand - Trusted recipient, source and authorized window independently matched by the issuer.
 * @param height - Observed native Y in the common metre frame.
 * @returns A frozen read lease or no authority; there is no unchecked whole-room fallback.
 */
export function sealPlacedFloor(
  journal: WorldJournal,
  snapshot: GenerationSnapshot,
  installation: { readonly metadata: Catalog; readonly context: CatalogScope },
  demand: PlacedFloorDemand,
  height: number,
): PlacedFloorLease | undefined {
  const { head, view } = snapshot;
  const { source, recipient } = demand;
  const { metadata } = installation;
  const context = freezeData({ ...installation.context });
  const scope = freezeData(structuredClone(demand.scope));
  /** @returns Whether a live dependency can still use the original author's evidence.
   * A receipt-only cursor advance cannot change the physical view. */
  function current() {
    const live = journal.head();
    return (
      journal.read() === view &&
      live.world === head.world &&
      live.timeline === head.timeline &&
      live.catalog === head.catalog &&
      live.revision === head.revision &&
      live.writerEpoch === head.writerEpoch
    );
  }
  const owner = view.asset(source.owner);
  if (
    !current() ||
    metadata.lock !== head.catalog ||
    !owner ||
    recipient === source.owner ||
    metadata.packPin(owner.recipe.provider.split(":")[0] ?? "")?.digest !==
      owner.recipe.packageDigest ||
    view.entity(source.owner)?.status !== "live" ||
    owner.recipe.catalog !== head.catalog ||
    source.frame !== scope.frame ||
    !source.surface ||
    source.surface.length > 128 ||
    canonicalJson(placedFloorSource(owner, source.surface)) !== canonicalJson(source) ||
    ![...scope.min, ...scope.max, height].every(Number.isFinite) ||
    !(scope.min[1] <= height && height < scope.max[1]) ||
    !(scope.min[0] < scope.max[0] && scope.min[2] < scope.max[2])
  )
    return;
  const evidence: PlacedFloorEvidence = freezeData({
    source: placedFloorSource(owner, source.surface),
    floor: {
      frame: scope.frame,
      height,
      min: [scope.min[0], scope.min[2]],
      max: [scope.max[0], scope.max[2]],
    },
  });
  const read: ProviderRead = freezeData({
    key: placedFloorSupportQuery.key,
    contract: placedFloorSupportQuery.contract,
    coverage: "complete",
    value: evidence,
  });
  return Object.freeze({
    evidence,
    current,
    async bind(job: Job, reader: PlacedFloorReader, requests: unknown) {
      if (!current()) return { kind: "Unknown", reason: "Stale" } as const;
      if (
        !reader.planReads.includes(placedFloorSupportQuery.contract) ||
        !metadata.hasActiveProviderOutput(reader.provider, reader.outputType, context) ||
        !metadata
          .resolve(reader.provider, "provider", context, "/floor/recipient")
          .planReads?.includes(placedFloorSupportQuery.contract)
      )
        return { kind: "Unknown", reason: "Unsupported" } as const;
      const { token, catalog, seed, feature, frame } = job;
      if (
        !asksForPlacedFloor(requests) ||
        job.reads.length ||
        frame !== scope.frame ||
        catalog !== head.catalog ||
        seed !== head.seed ||
        token.world !== head.world ||
        token.timeline !== head.timeline ||
        token.revision !== head.revision ||
        token.writerEpoch !== head.writerEpoch ||
        token.session !== recipient ||
        feature !== recipient ||
        canonicalJson(job.scope) !== canonicalJson({ min: scope.min, max: scope.max })
      )
        return { kind: "Unknown", reason: "IncompleteContext" } as const;
      // Reopen the same binding after cold recovery, never an old live lease.
      // Scheduling fence coordinates are checked above but not recipe content;
      // a valid cold rebuild may be scheduled under a different writer epoch.
      const fingerprint = await canonicalHash([
        placedFloorSupportQuery.contract,
        catalog,
        head.world,
        seed,
        feature,
        reader.provider,
        reader.outputType,
        scope,
        evidence,
      ]);
      if (!current()) return { kind: "Unknown", reason: "Stale" } as const;
      return { kind: "Witness", read, fingerprint } as const;
    },
  });
}
