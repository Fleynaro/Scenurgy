import type { GenerationDecision } from "@scenurgy/generation";
import { entityKey, inputKey, symbolKey } from "./indexes";
import type { InspectionIndex, Item } from "./indexes";
import { Links, Raw } from "./Records";
import type { Navigation } from "./Records";
import { Measurements } from "./Measurements";

type Offer = NonNullable<GenerationDecision["offers"]>[number];

/** @param model - A single inspected delivery. @param matches - Exact operand association.
 * @returns Events that actually named an offer for this record. Compatibility lists and
 * similarly spelled symbols never produce synthetic search events. */
export function decisionKeys(model: InspectionIndex, matches: (offer: Offer) => boolean) {
  return model.lists.decisions.filter(({ offers }) => offers.some(matches)).map((row) => row.key);
}

/** @param event - One recorded transition. @returns What can be inferred from this event
 * in isolation. Only a successful terminal receipt establishes publication. */
function explanation(event: GenerationDecision): string {
  switch (event.reason) {
    case "BudgetExceeded":
      return "The attempt ran out of work budget. Other options may remain.";
    case "SearchExhausted":
      return "The bounded search ended without a verified solution.";
    case "IncompleteContext":
      return "A required observation or prerequisite was missing.";
    case "Unsupported":
      return "This installation could not satisfy the requested capability.";
    case "GenesisDenied":
      return "The attempt lacked permission to create a required role.";
    case "Stale":
      return "The inputs changed. This proposal could no longer be used.";
    case "RejectedAssignment":
      return "The proposed assignment failed a check. Other assignments may still work.";
  }
  switch (event.outcome) {
    case "considered":
      return "The solver considered this alternative. Its feasibility was still open.";
    case "started":
      return "The coordinator requested work from this specialist.";
    case "accepted":
      return event.phase === "resolution"
        ? "The coordinator received a commitment receipt."
        : "This stage accepted the proposal. Publication requires joint verification.";
    case "rejected":
      return event.phase === "resolution"
        ? "This attempt ended without a new commitment."
        : "This step failed for the current proposal. Other alternatives may still work.";
    case "unresolved":
      return "The search stopped without a verified answer. Feasibility remains unknown.";
    case "verified":
      return "The verifier checked the proposed plan as a whole. See the resolution for the publication outcome.";
    case "truncated":
      return "The report reached its observation limit. Further steps may be missing.";
  }
}

/** @param props - One event with the trace owner's catalog and links.
 * @returns Candidate identities and specialist evidence. A rejected or still tentative
 * offer cannot become a selected entity by sharing a role with the winning branch. */
export function Decision({
  nav,
  item,
}: {
  readonly nav: Navigation;
  readonly item: Extract<Item, { kind: "decision" }>;
}) {
  const { event, offers } = item;
  const { run, installations, index } = nav.model;
  const installation = run?.installation ?? "";
  const selected =
    run?.phase === "Committed" && (event.outcome === "accepted" || event.outcome === "verified");
  const catalogKeys = (offer: Offer) =>
    [offer.provider, offer.type]
      .map((id) => symbolKey(installation, id))
      .filter((key) => {
        const item = index.get(key);
        return (
          item?.kind === "symbol" &&
          (item.symbol.editionLock ?? installations.get(installation)?.lock) === run?.lock
        );
      });
  return (
    <>
      <p>{explanation(event)}</p>
      {event.reason && <p className="gx-note">{event.reason}</p>}
      <Links nav={nav} title="Same branch" keys={item.related.filter((key) => key !== item.key)} />
      <Measurements data={event.detail} title="Recorded checks & parameters" />
      {offers.length > 0 && (
        <section aria-label="Provider offers">
          <h4>Provider offers · {offers.length}</h4>
          {offers.map((offer, i) => {
            const candidate = index.get(entityKey(offer.role));
            const same =
              selected &&
              candidate?.kind === "entity" &&
              candidate.entity.provider === offer.provider &&
              candidate.entity.type === offer.type;
            return (
              <div className="gx-effect" key={i} data-outcome={event.outcome}>
                <strong>
                  {offer.role} → {offer.provider}
                </strong>
                <div>{offer.type}</div>
                <Links nav={nav} title="Catalog" keys={catalogKeys(offer)} />
                <Links nav={nav} title="Declared role" keys={[inputKey("role", offer.role)]} />
                {same && (
                  <Links nav={nav} title="Matching published binding" keys={[candidate.key]} />
                )}
              </div>
            );
          })}
        </section>
      )}
      <Raw label="Trace record" data={event} />
    </>
  );
}
