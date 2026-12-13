import { useLayoutEffect, useRef, useState } from "react";
import type { FlightSession } from "@scenurgy/player-sdk";
import type {
  FlightRegionReview,
  QualifiedFlightRegion,
} from "../composition/site/flight-region-review";
import type {
  FlightRegionalHold,
  RegionalBuildResult,
  RegionalHoldResult,
} from "../composition/site/flight-region-author";
import type { ScopedFlightReleaseResult } from "../composition/site/flight-window-release";
import type { FlightRegionControl } from "./flight-region-control";

const refusals: Readonly<Record<string, string>> = {
  Scope: "This position and its neighboring region are outside the saved continuation scope.",
  SplitScope:
    "This region and its paired neighbor have different saved requirements. Move farther inside one region and review again.",
  Stale: "The World or camera region changed. Review the region again.",
  UnsupportedRole: "No compatible installed provider could serve the saved requirement.",
  NeedsEarthworks: "The saved construction limits cannot support this terrain.",
  BudgetExceeded: "The regional search reached its work or memory limit.",
  OverlapsPriorReservation: "This region overlaps a prior reservation. Review another region.",
  ReadOnlySequence: "This saved sequence is read-only. Continue does not reopen authoring.",
  SequenceAlreadyHeld: "Land is already reserved. Use the recorded reservation in this live World.",
  NoRaisedOpportunity: "No dry edge with the saved retaining limits was found in this review.",
  WindowReleaseComplete:
    "This edition supports only one hold and build approval in the live World.",
  ReleaseBudgetSpent: "The saved regional release budget is fully used.",
  SequenceComplete:
    "Both reviewed regions are already recorded. No third region is supported by this edition.",
};

type Receipt = QualifiedFlightRegion | FlightRegionalHold;
type Reply =
  | FlightRegionReview
  | RegionalHoldResult
  | RegionalBuildResult
  | ScopedFlightReleaseResult;
type Action = "review" | "reserve" | "build" | "renew" | "release";
type Attempt = {
  readonly what: Action;
  readonly lifetime: AbortController;
  readonly region: string | undefined;
};

/** @param result - Verified summary or the exact terminal state.
 * @param previous - Prior approval, if a confirmed reservation must remain disclosed.
 * @returns Truthful status for visible text and screen readers, never an implied render. */
function describe(result: Reply, previous: Receipt | undefined, split: boolean) {
  if (result.kind === "NeedsInput")
    return "No saved regional continuation rule. Nothing was built.";
  if (result.kind === "Held")
    return `Land reserved at revision ${String(result.revision)}. Nothing was built. Building the measured road and premises requires separate approval.`;
  if (result.kind === "Built" && result.sequence === "review-another")
    return "First road and building recorded. Stay in the live World and review another authorized region. Turn off G if the old terrain window blocks movement.";
  if (result.kind === "Built" && result.sequence === "reopen")
    return result.bookmarkReady
      ? "Both pairs are recorded. Save a checkpoint, then Continue and use Free flight → G to view the latest region."
      : "Both pairs are recorded. Save a checkpoint to keep them; the latest camera bookmark was not available.";
  if (result.kind === "Built" && result.bookmarkReady)
    return "Road and building recorded. Save a checkpoint, then Continue and use Free flight → G to view them.";
  if (result.kind === "Reserved")
    return `Land reserved at revision ${String(result.revision)}. No road or building was added. The reservation remains.`;
  if (result.kind === "Built")
    return `Road and building recorded at revision ${String(result.revision)}. This flight shows the earlier survey. Save a checkpoint to keep the new revision.`;
  if (result.kind === "Recorded")
    return `Regional command recorded at revision ${String(result.revision)}, but its result could not be reopened in this view. Do not repeat it blindly.`;
  if (result.kind === "Refused" || result.kind === "Unresolved")
    return (
      (refusals[result.reason] ?? "No complete compatible plan was verified here.") +
      (previous?.kind === "Held"
        ? " Your reservation remains; no assets were added."
        : " Nothing was built.")
    );
  const { measured, planned, region, type, provider } = result;
  if (result.window) {
    const cross = result.window.crossingMm.map((n) => (n / 1000).toFixed(3));
    const next = split
      ? "First reserve this land. Building the verified road and premises requires separate approval."
      : "Approval reserves land, then builds one road and one building.";
    return `Region ${region.join(", ")} · ${type} via ${provider}. Crossing (metres): ${cross.join(", ")}; station ${String(result.window.station)}. ${next} Nothing was built yet.`;
  }
  return `Region ${region.join(", ")} · ${type}: ${String(planned)} planned, ${String(measured)} measured with ${provider}. Nothing was built.`;
}

/** @param props - Active flight over the same World. The author port exists
 * only on a live root and remains unable to widen the selected scope.
 * @returns Explicit review, optional reserve/build controls and truthful status. */
export function FlightRegionReviewControl({
  control,
  session,
}: {
  readonly control: FlightRegionControl;
  readonly session: FlightSession;
}) {
  const active = useRef<Attempt | undefined>(undefined);
  const [text, announce] = useState("");
  const [busy, setBusy] = useState<Action>();
  const [receipt, store] = useState<Receipt>();
  const [recorded, remember] = useState<FlightRegionalHold>();
  const { author, release } = control;
  const renew = author?.renew;
  const eligible = (approval: Receipt, point: ReturnType<FlightSession["position"]>) =>
    approval.kind === "Qualified" && approval.window && release
      ? release.current(approval, point)
      : author?.current(approval, point);
  const camera = () => session.position();
  useLayoutEffect(() => {
    setBusy(undefined);
    store(undefined);
    remember(undefined);
    announce("");
    return () => {
      const prior = active.current;
      active.current = undefined;
      prior?.lifetime.abort();
    };
  }, [control, session]);
  useLayoutEffect(() => {
    if (!control.positionKey || (!busy && !receipt)) return;
    let frame = 0;
    const poll = () => {
      const point = session.position();
      const job = active.current;
      if (job && job.region !== control.positionKey?.(point)) {
        // Record a sticky retirement at the first observed changed frame.
        // The F11 host also checks the actual live position before publish.
        job.lifetime.abort();
        if (job.what === "review") {
          active.current = undefined;
          setBusy(undefined);
          store(undefined);
          announce("The camera region changed. Review it again. Nothing was built.");
        }
      }
      if (!active.current && receipt && !eligible(receipt, point)) {
        store(undefined);
        announce(
          receipt.kind === "Held"
            ? "Building approval cleared. Your recorded reservation remains."
            : "The World or camera region changed. Review it again. Nothing was built.",
        );
      }
      frame = requestAnimationFrame(poll);
    };
    frame = requestAnimationFrame(poll);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [author, busy, control, receipt, release, session]);

  function stop() {
    const prior = active.current;
    if (!prior) return;
    prior.lifetime.abort();
    if (prior.what === "review") {
      active.current = undefined;
      setBusy(undefined);
      announce("Regional review cancelled. Nothing was built.");
    } else {
      // A synchronous World commit may already be recorded. Wait for its
      // terminal response instead of promising a rollback of real facts.
      announce("Cancelling and checking what was recorded…");
    }
  }

  /** @param what - One deliberate user action. @param run - Its exact authorized recipient.
   * Snapshot the original camera before delivering any asynchronous source work. */
  function start(what: Action, run: (signal: AbortSignal) => Promise<Reply>) {
    if (active.current) return;
    const attempt = {
      what,
      lifetime: new AbortController(),
      region: control.positionKey?.(camera()),
    };
    active.current = attempt;
    setBusy(what);
    announce(
      what === "review"
        ? "Checking the saved requirements against this region…"
        : what === "reserve"
          ? "Checking and recording the exclusive land reservation…"
          : what === "renew"
            ? "Reopening the already recorded reservation…"
            : what === "release"
              ? "Rechecking the approved crossing, reservation and native pair…"
              : "Rechecking the reserved road, foundation and entrance…",
    );
    void run(attempt.lifetime.signal)
      .then((result) => {
        if (active.current !== attempt) return;
        if (result.kind === "Held") remember(result);
        if (result.kind === "Built") remember(undefined);
        if (result.kind === "Qualified" || result.kind === "Held")
          store(eligible(result, camera()) ? result : undefined);
        else if (
          result.kind === "Built" ||
          result.kind === "Recorded" ||
          result.kind === "Reserved" ||
          (receipt && !eligible(receipt, camera()))
        )
          store(undefined);
        announce(describe(result, receipt ?? recorded, !!author && !release));
      })
      .catch(() => {
        if (active.current !== attempt) return;
        const cancelled = attempt.lifetime.signal.aborted;
        announce(
          (cancelled ? "Regional action cancelled." : "The regional action did not finish.") +
            (what === "release"
              ? " Check the saved revision; any recorded reservation remains."
              : receipt?.kind === "Held" || recorded
                ? " Your recorded reservation remains."
                : " No assets were added."),
        );
      })
      .finally(() => {
        if (active.current !== attempt) return;
        active.current = undefined;
        setBusy(undefined);
      });
  }

  return (
    <div className="flight-region-review">
      <button
        type="button"
        onClick={() => {
          if (busy) {
            stop();
            return;
          }
          store(undefined);
          const eye = camera();
          start("review", (signal) => control.review(eye, signal));
        }}
      >
        {busy === "review"
          ? "Cancel regional review"
          : busy
            ? "Cancel regional action"
            : "Review next region"}
      </button>
      {release && receipt?.kind === "Qualified" && receipt.window && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => {
            start("release", (signal) => release.approve(receipt, camera, signal));
          }}
        >
          Approve reserve and build
        </button>
      )}
      {author && receipt?.kind === "Qualified" && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => {
            start("reserve", (signal) => author.reserve(receipt, camera, signal));
          }}
        >
          Reserve this land
        </button>
      )}
      {author && receipt?.kind === "Held" && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => {
            start("build", (signal) => author.build(receipt, camera, signal));
          }}
        >
          Build verified road and building
        </button>
      )}
      {renew && recorded && !receipt && (
        <button
          type="button"
          disabled={!!busy}
          onClick={() => {
            start("renew", (signal) => renew(recorded, camera, signal));
          }}
        >
          Review recorded reservation
        </button>
      )}
      <p role="status" aria-label="Regional review" hidden={!text}>
        {text}
      </p>
    </div>
  );
}
