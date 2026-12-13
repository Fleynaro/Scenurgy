import {
  canonicalJson,
  freezeData,
  parseDurableId,
  type DurableId,
  type Vec3,
} from "@scenurgy/contracts";
import type { Cell } from "@scenurgy/settlement-pack";
import type { centeredSiteClaimChart } from "@scenurgy/settlement-pack/frontier";
import { regionAtSiteCamera, type SiteInstallation } from "@scenurgy/settlement-pack/specialists";
import type { WorldJournal } from "@scenurgy/world";
import type { FlightRegionalBuilt } from "./flight-region-author";
import type { FlightRegionReview, QualifiedFlightRegion } from "./flight-region-review";
import type { RegionalSelectionServices } from "./regional-selection";
import { planPortableRegionalWindows, type SignedRegionalWindowPlan } from "./regional-window";
import { measureRegionalWindowCandidate } from "./regional-window-candidate";
import { createScopedWindowReleaseHost } from "./regional-window-write";
import {
  hasScopedWindowWrite,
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
 * @returns The existing Flight panel's optional one-shot author. Only approve
 * makes a current typed write intent; a review alone cannot mint a hold. */
export function createScopedFlightWindowAuthor(
  journal: WorldJournal,
  kit: SiteInstallation,
  chart: NonNullable<ReturnType<typeof centeredSiteClaimChart>>,
  services: () => RegionalSelectionServices,
  ownsWriter: () => boolean,
) {
  if (!hasScopedWindowWrite(kit.metadata) || journal.head().parent || !ownsWriter()) return;
  const pending = new WeakMap<
    QualifiedFlightRegion,
    {
      readonly head: ReturnType<typeof journal.head>;
      readonly view: ReturnType<typeof journal.read>;
      readonly report: SignedRegionalWindowPlan;
      readonly matches: (eye: Vec3) => boolean;
      readonly focus: Cell;
      readonly output: string;
      readonly stop: AbortSignal;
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

  return {
    current,
    /** @param eye - Position recorded by the explicit review click, not an ambient demand.
     * @param signal - Review lifetime. @returns Read-only native evidence or a classified stop. */
    async review(eye: Vec3, signal: AbortSignal): Promise<FlightRegionReview> {
      signal.throwIfAborted();
      if (completed) return { kind: "Refused", reason: "WindowReleaseComplete" };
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
      const native = await measureRegionalWindowCandidate(
        journal,
        kit,
        report,
        row.id,
        reader,
        signal,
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
      signal.throwIfAborted();
      const original = pending.get(receipt);
      if (!original || !receipt.window || !current(receipt, camera())) return stale;
      pending.delete(receipt);
      let active = true;
      const allowed = () =>
        (active &&= !signal.aborted && ownsWriter() && original.matches(camera()));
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
        return { kind: "Unresolved", reason: reviewed.reason };
      // Same station and provider are necessary but not sufficient. A changed
      // bearing/threshold fit must be reviewed again, not silently substituted.
      if (reviewed.output !== original.output)
        return { kind: "Unresolved", reason: "OfferChanged" };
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
