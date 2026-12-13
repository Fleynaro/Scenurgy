import { useLayoutEffect, useRef, useState } from "react";
import type { FlightSession } from "@scenurgy/player-sdk";
import type { FlightRegionReview } from "../composition/site/flight-region-review";
import type { FlightRegionControl } from "./flight-region-control";

const refusals: Readonly<Record<string, string>> = {
  Scope: "This position and its neighboring region are outside the saved continuation scope.",
  Stale: "The World changed. Review the region again.",
  UnsupportedRole: "No compatible installed provider could serve the saved requirement.",
  NeedsEarthworks: "The saved construction limits cannot support this terrain.",
  BudgetExceeded: "The regional search reached its work or memory limit.",
};

/** @param result - Checked summary, never a writer receipt.
 * @returns Plain-language status for visual and screen-reader users. */
function describe(result: FlightRegionReview) {
  if (result.kind === "NeedsInput")
    return "No saved regional continuation rule. Nothing was built.";
  if (result.kind === "Refused")
    return (
      (refusals[result.reason] ?? "No complete compatible plan was verified here.") +
      " Nothing was built."
    );
  const { measured, planned, region, type, provider } = result;
  return `Region ${region.join(", ")} · ${type}: ${String(planned)} planned, ${String(measured)} measured with ${provider}. Nothing was built.`;
}

/** @param props - An active flight session separately bound to an authored reader.
 * @returns One explicit region review button and status; no keyboard shortcuts or passive jobs. */
export function FlightRegionReviewControl({
  control,
  session,
}: {
  readonly control: FlightRegionControl;
  readonly session: FlightSession;
}) {
  const active = useRef<AbortController | undefined>(undefined);
  const [text, announce] = useState("");
  const [busy, setBusy] = useState(false);
  useLayoutEffect(() => {
    setBusy(false);
    announce("");
    return () => {
      const prior = active.current;
      active.current = undefined;
      prior?.abort();
    };
  }, [control, session]);

  function activate() {
    if (active.current) {
      const prior = active.current;
      active.current = undefined;
      prior.abort();
      setBusy(false);
      announce("Regional review cancelled. Nothing was built.");
      return;
    }
    const attempt = new AbortController();
    active.current = attempt;
    setBusy(true);
    announce("Checking the saved requirements against this region…");
    void control
      .review(session.position(), attempt.signal)
      .then((result) => {
        if (active.current === attempt) announce(describe(result));
      })
      .catch(() => {
        if (active.current === attempt)
          announce("The regional review did not finish. Nothing was built.");
      })
      .finally(() => {
        if (active.current !== attempt) return;
        active.current = undefined;
        setBusy(false);
      });
  }

  return (
    <div className="flight-region-review">
      <button type="button" onClick={activate}>
        {busy ? "Cancel regional review" : "Review next region"}
      </button>
      <p role="status" aria-label="Regional review" hidden={!text}>
        {text}
      </p>
    </div>
  );
}
