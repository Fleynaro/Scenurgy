import {
  canonicalJson,
  freezeData,
  parseDurableId,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import {
  regionAtSiteCamera,
  selectSiteRegionalContinuation,
  type SiteInstallation,
} from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import type {
  FlightRegionalAuthor,
  FlightRegionalBuilt,
  FlightRegionalHold,
} from "./flight-region-author";
import type { FlightRegionReview, QualifiedFlightRegion } from "./flight-region-review";
import type { RegionalSelectionServices } from "./regional-selection";
import {
  planPortableRegionalWindows,
  readRegionalWindowSource,
  type SignedRegionalWindowPlan,
} from "./regional-window";
import { measureRegionalWindowCandidate } from "./regional-window-candidate";
import { createScopedWindowReleaseHost, type ScopedWindowHeld } from "./regional-window-write";
import { exactNativeWindowPolicy } from "./regional-window-hold";
import type { ReviewedRepeat } from "./regional-repeat-write-proof";
import {
  hasScopedWindowWrite,
  hasScopedRepeatWrite,
  scopedWindowReleaseEdition,
  windowWriteHead,
} from "./regional-window-write-contract";

/** One coarse window, at most four candidate edges and eight retired terrain
 * samples. Measure just one canonically ordered opportunity per review, on
 * the existing independent native 4-page/3-MiB regional allowance. */
const localScout = freezeData({ cells: 1, edges: 4, samples: 8, bytes: 8 * 1024 });
const stale = { kind: "Unresolved", reason: "Stale" } as const;

export type ScopedFlightReleaseResult =
  | FlightRegionalBuilt
  | {
      readonly kind: "Reserved";
      readonly hold: DurableId;
      readonly revision: number;
      readonly reason: string;
    }
  | { readonly kind: "Recorded"; readonly revision: number }
  | { readonly kind: "Unresolved"; readonly reason: string };

/** @param journal - The original live World, never an archived or privately restored fork.
 * @param kit - Compiled exact Site edition. @param chart - The verified original Site chart.
 * @param services - Lazy borrow from the same bounded compute pool.
 * @param ownsWriter - Live viewport authority, distinct from a camera or scout result.
 * @returns The existing Flight panel's exact author. Only its explicit
 * action makes a typed write intent; a review cannot mint a hold. */
export function createScopedFlightWindowAuthor(
  journal: WorldJournal,
  kit: SiteInstallation,
  chart: NonNullable<ReturnType<typeof centeredSiteClaimChart>>,
  services: () => RegionalSelectionServices,
  ownsWriter: () => boolean,
) {
  const repeated = hasScopedRepeatWrite(kit.metadata);
  if ((!repeated && !hasScopedWindowWrite(kit.metadata)) || journal.head().parent || !ownsWriter())
    return;
  type Observation = {
    readonly head: ReturnType<typeof journal.head>;
    readonly view: ReturnType<typeof journal.read>;
    readonly report: SignedRegionalWindowPlan;
    readonly matches: (eye: Vec3) => boolean;
    readonly focus: Cell;
    readonly output: string;
    readonly stop: AbortSignal;
    readonly progress?: "review-another" | "reopen";
  };
  const pending = new WeakMap<QualifiedFlightRegion, Observation>();
  const held = new WeakMap<
    FlightRegionalHold,
    {
      original: Observation;
      receipt: ScopedWindowHeld;
      split: NonNullable<ReturnType<typeof createScopedWindowReleaseHost>["split"]>;
      setEye: (camera: () => Vec3) => void;
    }
  >();
  let completed = false;
  const same = (proof: {
    head: ReturnType<typeof journal.head>;
    view: ReturnType<typeof journal.read>;
  }) =>
    !completed && ownsWriter() && proof.head === journal.head() && proof.view === journal.read();
  /** @param receipt - Exact original measured offer, not copied text.
   * @param eye - Current logical point. @returns Whether the offer still owns this region. */
  function current(receipt: QualifiedFlightRegion, eye: Vec3): boolean {
    const original = pending.get(receipt);
    if (!original) return false;
    if (!original.stop.aborted && same(original) && original.matches(eye)) return true;
    // Leaving the selected cell retires this exact approval even if the eye
    // returns before the next attempt. A new read must bind the new snapshot.
    pending.delete(receipt);
    return false;
  }

  /** Remove the original preview before any asynchronous approval. The
   * Phase-1 signal must not be treated as the next phase's authorization. */
  async function issue(receipt: QualifiedFlightRegion, camera: () => Vec3, signal: AbortSignal) {
    signal.throwIfAborted();
    const original = pending.get(receipt);
    if (!original || !receipt.window || !current(receipt, camera())) return stale;
    pending.delete(receipt);
    let active = true,
      eye = camera;
    const allowed = () => (active &&= ownsWriter() && original.matches(eye()));
    const recipient = createScopedWindowReleaseHost(journal, kit, services(), allowed);
    const reviewed = await recipient.review(
      original.report,
      {
        edition: scopedWindowReleaseEdition,
        source: windowWriteHead(original.head),
        edge: receipt.window.edge,
        transverseStation: receipt.window.station,
        provider: receipt.provider,
        command: parseDurableId("player:scoped-window-" + crypto.randomUUID(), ""),
      },
      signal,
    );
    if (reviewed.kind !== "ScopedWindowReleaseApproval")
      return { kind: "Unresolved" as const, reason: reviewed.reason };
    // Same station and provider are necessary but not sufficient. Never
    // silently substitute a different bearing or threshold fit on Reserve.
    if (reviewed.output !== original.output)
      return { kind: "Unresolved" as const, reason: "OfferChanged" };
    return {
      kind: "Issue" as const,
      original,
      recipient,
      reviewed,
      setEye: (next: () => Vec3) => {
        eye = next;
      },
    };
  }

  function currentHeld(receipt: FlightRegionalHold, eye: Vec3) {
    const proof = held.get(receipt);
    if (!proof) return false;
    if (proof.original.matches(eye) && proof.split.current(proof.receipt)) return true;
    held.delete(receipt);
    return false;
  }

  // No recovery or auto-resume for an abandoned hold. JSON or archived
  // receipts never convey permission to build in a different live World.
  const author: FlightRegionalAuthor | undefined = repeated
    ? {
        current: (receipt, eye) =>
          receipt.kind === "Held" ? currentHeld(receipt, eye) : current(receipt, eye),
        async reserve(receipt, camera, signal) {
          const issued = await issue(receipt, camera, signal);
          if (issued.kind !== "Issue") return issued;
          const split = issued.recipient.split;
          if (!split) return stale;
          const result = await split.reserve(issued.reviewed, signal);
          if (result.kind !== "ScopedWindowHeld")
            return {
              kind: "Unresolved",
              reason: result.kind === "Unresolved" ? result.reason : result.kind,
            };
          const display = freezeData({
            kind: "Held" as const,
            region: receipt.region,
            proposal: receipt,
            reservation: result.reservation,
            revision: result.revision,
          });
          if (!signal.aborted && issued.original.matches(camera()) && split.current(result))
            held.set(display, {
              original: issued.original,
              receipt: result,
              split,
              setEye: issued.setEye,
            });
          // Even a late cancellation must say that the reservation was recorded.
          return display;
        },
        async build(receipt, camera, signal) {
          const proof = held.get(receipt);
          if (!proof || !currentHeld(receipt, camera())) return stale;
          held.delete(receipt);
          proof.setEye(camera);
          const result = await proof.split.build(proof.receipt, signal);
          if (result.kind === "Built") {
            completed = proof.original.progress !== "review-another";
            return {
              ...result,
              focus: proof.original.focus,
              ...(proof.original.progress && { sequence: proof.original.progress }),
            };
          }
          if (result.kind === "Recorded") {
            completed = true;
            return result;
          }
          return { kind: "Unresolved", reason: result.reason };
        },
      }
    : undefined;

  return {
    current,
    author,
    /** @param eye - Position recorded by the explicit review click, not an ambient demand.
     * @param signal - Review lifetime. @returns Read-only native evidence or a classified stop. */
    async review(eye: Vec3, signal: AbortSignal): Promise<FlightRegionReview> {
      signal.throwIfAborted();
      if (completed)
        return {
          kind: "Refused",
          reason: repeated ? "ReleaseBudgetSpent" : "WindowReleaseComplete",
        };
      const region = regionAtSiteCamera(chart, eye);
      if (!region) return { kind: "Refused", reason: "Scope" };
      const source = journal.snapshot();
      if (!same(source)) return { kind: "Refused", reason: "Stale" };
      const [x, z] = region;
      const reader = services();
      const report = await planPortableRegionalWindows(
        journal,
        kit,
        [{ min: region, end: [x + 1, z + 1] }],
        localScout,
        reader,
        signal,
      );
      signal.throwIfAborted();
      if (!same(source)) return { kind: "Refused", reason: "Stale", region };
      if (report.kind !== "PlanningOnly")
        return report.reason === "NeedsInput"
          ? { kind: "NeedsInput" }
          : { kind: "Refused", reason: report.reason, region };
      // A camera chart only addresses the request. Verify that it is the
      // exact independently reopened signed chart before offering authority.
      if (canonicalJson(report.source.chart) !== canonicalJson(chart))
        return { kind: "Refused", reason: "IncompleteContext", region };
      const row = report.plan.find((r) => r.kind === "Opportunity" && r.requirement.retaining);
      if (!row || row.kind !== "Opportunity")
        return { kind: "Refused", reason: "NoRaisedOpportunity", region };
      let repeat: ReviewedRepeat | undefined;
      if (repeated) {
        const typed = readRegionalWindowSource(journal, kit, report);
        const edge = [row.edge.lower, row.edge.upper] as const;
        const scope = typed && selectSiteRegionalContinuation(typed.typed, edge);
        if (!typed || scope?.kind !== "Selected" || scope.id !== row.clause)
          return { kind: "Refused", reason: "IncompleteContext", region };
        const { reviewScopedRepeatBudget } = await import("./regional-repeat-write-proof");
        const counted = await reviewScopedRepeatBudget(
          journal,
          kit,
          edge,
          exactNativeWindowPolicy(scope, typed.style),
          reader,
          signal,
        );
        if (!same(source)) return { kind: "Refused", reason: "Stale", region };
        if (counted.kind !== "ReviewedRepeat")
          return { kind: "Refused", reason: counted.reason, region };
        repeat = counted;
      }
      const native = await measureRegionalWindowCandidate(
        journal,
        kit,
        report,
        row.id,
        reader,
        signal,
        undefined,
        repeat?.census,
      );
      signal.throwIfAborted();
      if (!same(source)) return { kind: "Refused", reason: "Stale", region };
      if (native.kind !== "NativeWindowCandidate")
        return { kind: "Refused", reason: native.reason, region };
      const fit = native.native;
      if (!fit.window || !fit.retaining)
        return { kind: "Refused", reason: "IncompleteContext", region };
      const receipt: QualifiedFlightRegion = freezeData({
        kind: "Qualified",
        region,
        type: row.requirement.demand.type,
        provider: fit.venue.provider,
        planned: fit.plannedPlots,
        measured: fit.measuredVenues,
        scope: { clause: row.clause, edge: [row.edge.lower, row.edge.upper] },
        window: {
          edge: row.id,
          station: fit.window.station,
          crossingMm: fit.window.crossing.worldMm,
        },
      });
      pending.set(receipt, {
        ...source,
        report,
        focus: fit.retaining.lot.sourcePage,
        output: fit.retaining.output,
        stop: signal,
        ...(repeat?.witness.prior
          ? { progress: "reopen" as const }
          : repeat?.witness.maxEdges === 2
            ? { progress: "review-another" as const }
            : {}),
        matches(eye) {
          const here = regionAtSiteCamera(chart, eye);
          return here?.[0] === x && here[1] === z;
        },
      });
      return receipt;
    },
    /** @param receipt - The original measured text/position shown for approval.
     * @param camera - Live eye; changing region permanently retires this click.
     * @param signal - Explicit approval lifetime. @returns Durable status as
     * known: no change, only a retained hold, or the whole native pair. */
    async approve(
      receipt: QualifiedFlightRegion,
      camera: () => Vec3,
      signal: AbortSignal,
    ): Promise<ScopedFlightReleaseResult> {
      if (repeated) return stale;
      const issued = await issue(receipt, camera, signal);
      if (issued.kind !== "Issue") return issued;
      const { recipient, reviewed, original } = issued;
      const result = await recipient.publish(reviewed, signal);
      if (result.kind === "Built" || result.kind === "Recorded" || result.kind === "Reserved")
        completed = true;
      if (result.kind === "Built") return { ...result, focus: original.focus };
      if (result.kind === "Reserved" || result.kind === "Recorded") return result;
      return {
        kind: "Unresolved",
        reason: result.kind === "Unresolved" ? result.reason : result.kind,
      };
    },
  };
}

export type ScopedFlightWindowAuthor = NonNullable<
  ReturnType<typeof createScopedFlightWindowAuthor>
>;
