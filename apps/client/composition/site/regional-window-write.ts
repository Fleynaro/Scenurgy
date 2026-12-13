import {
  canonicalJson,
  ContractFault,
  freezeData,
  parseDurableId,
  type DurableId,
} from "@scenurgy/contracts";
import type { DiscoveryEdgeInput } from "@scenurgy/settlement-pack/regional-discovery";
import {
  selectSiteRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldHistoryReader, WorldJournal } from "@scenurgy/world";
import { reserveReviewedSettlement, reviewScopedWindowHold } from "../settlement-hold";
import { reviewRegionalRaisedPair, submitRegionalRaisedPair } from "./regional-pair";
import type {
  QualifiedRegionalSettlement,
  RegionalSelectionPolicy,
  RegionalSelectionServices,
} from "./regional-selection";
import { measureRegionalWindowCandidate } from "./regional-window-candidate";
import { exactNativeWindowPolicy } from "./regional-window-hold";
import { readRegionalWindowSource, type SignedRegionalWindowPlan } from "./regional-window";
import {
  hasScopedReleaseWriter,
  hasScopedRepeatWrite,
  readScopedWindowHoldWitness,
  windowWriteHead,
  type ScopedWindowHoldWitness,
  type ScopedWindowReleaseIntent,
} from "./regional-window-write-contract";

import type { ReviewedRepeat } from "./regional-repeat-write-proof";

const stale = { kind: "Unresolved", reason: "Stale" } as const;
const unsupported = { kind: "Unresolved", reason: "Unsupported" } as const;
const incomplete = { kind: "Unresolved", reason: "IncompleteContext" } as const;

/** Review result from an explicit author action, not a detached preview. */
export interface ScopedWindowReleaseApproval {
  readonly kind: "ScopedWindowReleaseApproval";
  readonly edge: string;
  readonly qualification: string;
  /** Hash of physical output independent of the qualification's pin provenance. */
  readonly output: string;
  readonly transverseStation: number;
}
interface Prepared {
  readonly owner: WorldJournal;
  readonly kit: SiteInstallation;
  readonly witness: ScopedWindowHoldWitness;
  readonly policy: RegionalSelectionPolicy;
  readonly edge: DiscoveryEdgeInput;
  readonly native: QualifiedRegionalSettlement;
  readonly current: () => boolean;
  readonly repeat?: ReviewedRepeat;
  readonly services: RegionalSelectionServices;
}
const live = new WeakMap<ScopedWindowReleaseApproval, Prepared>();
type PairFence = () => boolean;
const retainedFences = new WeakMap<
  PairFence,
  {
    readonly owner: WorldJournal;
    readonly kit: SiteInstallation;
    readonly held: DurableId;
    readonly command: DurableId;
    readonly qualification: string;
  }
>();

export function readScopedWindowApproval(
  world: WorldJournal,
  kit: SiteInstallation,
  review: ScopedWindowReleaseApproval,
) {
  const entry = live.get(review);
  return entry?.owner === world && entry.kit === kit && entry.current() ? entry : undefined;
}

/** Both native F11 preparations require the same still-owned post-hold
 * lease. Saved bytes can prove an old birth, not resurface a live permission. */
export function activeWindowPairRelease(
  world: WorldHistoryReader,
  kit: SiteInstallation,
  held: DurableId,
  command: DurableId,
  qualification: string,
  fence: PairFence,
) {
  const entry = retainedFences.get(fence);
  return (
    !!entry &&
    entry.owner === world &&
    entry.kit === kit &&
    entry.held === held &&
    entry.command === command &&
    entry.qualification === qualification &&
    fence()
  );
}

/** Optional one-shot application author. Bind only to the already-owned
 * ordinary World writer and a distinct explicit Director action, never to a
 * streaming or camera callback. Immediate mode is two existing transactions;
 * cancelling after Reserve retains that exact hold without birth permission. */
export function createScopedWindowReleaseHost(
  world: WorldJournal,
  kit: SiteInstallation,
  services: RegionalSelectionServices,
  ownsWriter: () => boolean,
) {
  const owned = new WeakMap<
    ScopedWindowReleaseApproval,
    {
      initial: Prepared;
      reserve: Extract<Awaited<ReturnType<typeof reviewScopedWindowHold>>, { kind: "Review" }>;
      pair: DurableId;
    }
  >();
  return {
    async review(
      plan: SignedRegionalWindowPlan,
      intent: ScopedWindowReleaseIntent,
      signal: AbortSignal,
    ) {
      signal.throwIfAborted();
      if (
        !hasScopedReleaseWriter(kit.metadata) ||
        Object.hasOwn(intent, "repeat") ||
        world.head().catalog !== kit.metadata.lock ||
        world.head().parent
      )
        return unsupported;
      const before = world.snapshot(),
        source = readRegionalWindowSource(world, kit, plan);
      let active = true;
      const current = () =>
        (active &&=
          !signal.aborted &&
          ownsWriter() &&
          world.head() === before.head &&
          world.read() === before.view &&
          (source?.current() ?? false));
      if (
        !source ||
        !current() ||
        canonicalJson(intent.source) !== canonicalJson(windowWriteHead(before.head))
      )
        return stale;
      const row = plan.plan.find(({ id }) => id === intent.edge);
      if (row?.kind !== "Opportunity") return unsupported;
      const edge = [row.edge.lower, row.edge.upper] as const;
      const exact = selectSiteRegionalContinuation(source.typed, edge);
      if (exact.kind !== "Selected" || exact.id !== row.clause || !exact.policy.retaining)
        return unsupported;
      const policy = exactNativeWindowPolicy(exact, source.style);
      const repeat = hasScopedRepeatWrite(kit.metadata)
        ? await (
            await import("./regional-repeat-write-proof")
          ).reviewScopedRepeatBudget(world, kit, edge, policy, services, signal)
        : undefined;
      if (!current()) return stale;
      if (repeat && repeat.kind !== "ReviewedRepeat") return repeat;
      const witness = readScopedWindowHoldWitness({
        ...intent,
        clause: row.clause,
        observation: row.digest,
        ...(repeat && { repeat: repeat.witness }),
      });
      if (!witness) return unsupported;
      let reserveId: DurableId, pair: DurableId;
      try {
        reserveId = parseDurableId(witness.command + ":reserve", "/reserve");
        pair = parseDurableId(witness.command + ":pair", "/pair");
      } catch (error) {
        if (!(error instanceof ContractFault)) throw error;
        return unsupported;
      }
      if (world.receipt(reserveId) || world.receipt(pair)) return stale;
      const measured = await measureRegionalWindowCandidate(
        world,
        kit,
        plan,
        row.id,
        services,
        signal,
        witness.transverseStation,
        repeat?.census,
      );
      if (!current()) return stale;
      if (measured.kind !== "NativeWindowCandidate") return measured;
      if (measured.native.venue.provider !== witness.provider)
        return { kind: "Refused", reason: "HardProviderPin" } as const;
      const output = measured.native.retaining?.output;
      if (!output) return incomplete;
      const receipt = freezeData({
        kind: "ScopedWindowReleaseApproval" as const,
        edge: row.id,
        qualification: measured.native.digest,
        output,
        transverseStation: witness.transverseStation,
      });
      const initial = {
        owner: world,
        kit,
        witness,
        policy,
        edge,
        native: measured.native,
        current,
        services,
        ...(repeat && { repeat }),
      };
      live.set(receipt, initial);
      // The ingress capability exists only inside this host's review. The
      // eventual caller sees a one-shot publish handle, not a Reserve mint.
      const reserve = await reviewScopedWindowHold(world, kit, receipt, reserveId, signal).finally(
        () => live.delete(receipt),
      );
      if (reserve.kind !== "Review" || !current())
        return reserve.kind === "Review" ? stale : reserve;
      owned.set(receipt, { initial, reserve, pair });
      return receipt;
    },
    async publish(approval: ScopedWindowReleaseApproval, signal: AbortSignal) {
      signal.throwIfAborted();
      const run = owned.get(approval);
      owned.delete(approval);
      if (!run?.initial.current()) return stale;
      const { reserve, pair, initial } = run;
      const held = await reserveReviewedSettlement(world, reserve, signal, initial.current);
      if (held.kind !== "Committed") return held;
      const revision = held.outcome.revision,
        after = world.snapshot();
      const stop = (reason: string) => ({
        kind: "Reserved" as const,
        hold: reserve.edge,
        revision,
        reason,
      });
      let active = true;
      const current = () =>
        (active &&=
          !signal.aborted &&
          ownsWriter() &&
          world.head() === after.head &&
          world.read() === after.view);
      if (
        after.head.revision !== revision ||
        after.view.reservation(reserve.edge)?.verifiedRevision !== revision ||
        world.batchAtRevision(revision)?.outcome.hash !== reserve.hash ||
        !current()
      )
        return stop(signal.aborted ? "Cancelled" : "Stale");
      retainedFences.set(current, {
        owner: world,
        kit,
        held: reserve.edge,
        command: pair,
        qualification: approval.qualification,
      });
      try {
        const checked = await reviewRegionalRaisedPair(
          world,
          kit,
          reserve.edge,
          approval.qualification,
          pair,
          services,
          signal,
          current,
        );
        if (!current()) return stop(signal.aborted ? "Cancelled" : "Stale");
        if (checked.kind !== "Review") return stop(checked.reason);
        const [dwelling] = checked.companions ?? [];
        if (!dwelling) return stop(incomplete.reason);
        const built = await submitRegionalRaisedPair(world, checked, signal);
        if (built.kind !== "Committed")
          return stop(built.kind === "Unresolved" ? built.reason : built.kind);
        const revision = built.outcome.revision,
          batch = world.batchAtRevision(revision);
        if (
          !batch ||
          batch.outcome.hash !== checked.hash ||
          world.birthBatch(checked.owner) !== batch ||
          world.birthBatch(dwelling) !== batch ||
          world.read().reservationUse(checked.owner)?.obligation !== reserve.edge ||
          world.read().reservationUse(dwelling)?.obligation !== reserve.edge
        )
          return { kind: "Recorded" as const, revision };
        return {
          kind: "Built" as const,
          revision,
          road: checked.owner,
          dwelling,
          hold: reserve.edge,
        };
      } catch (error) {
        if (signal.aborted || !ownsWriter()) return stop("Cancelled");
        throw error;
      } finally {
        retainedFences.delete(current);
      }
    },
  };
}
