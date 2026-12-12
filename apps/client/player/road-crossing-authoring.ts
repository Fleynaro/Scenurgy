import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import type { PlayerAmendment, PlayerDelivery, ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import { discoverInstalledRoadOutlets, openInstalledRoadOutlet } from "../composition/road-sources";
import { roadPageCatalog } from "../composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
  type ReviewedLayeredRoadCrossing,
} from "../composition/transport/road-crossing";
import { choices, element, labeled, numberInput } from "./site-editor/controls";

const stale = { kind: "Stale" } as const;
const refusalText: Readonly<Record<string, string>> = {
  SearchExhausted: "No verified crossing was found within the search bounds.",
  IncompleteContext: "The selected outlet or page is unavailable.",
  BudgetExceeded: "The crossing check reached its resource limit.",
  RejectedAssignment: "The proposed crossing did not pass independent verification.",
  stopped: "Crossing attempt stopped.",
};

/** Retain authority identity but allow a new terminal cursor. View identity
 * and event coordinates are checked separately when proving a no-change result. */
function sameWriter(a: WorldHead, b: WorldHead): boolean {
  return (
    !a.parent &&
    !b.parent &&
    a.world === b.world &&
    a.timeline === b.timeline &&
    a.catalog === b.catalog &&
    a.writerEpoch === b.writerEpoch
  );
}

/** @param journal - The selected tool's own fresh rooted journal.
 * @param session - The outer new-World route; may activate a replacement view.
 * @param lifetime - The exact displayed survey; retiring it destroys every approval it issued.
 * @param telemetry - Same bounded Player instrumentation, handed into the installed coordinator.
 * @returns A deliberate one-shot amendment only when there is an actual signed option.
 * The only writer is the installed transport host. This adapter has no mutation grant. */
export async function roadCrossingAmendment(
  journal: WorldJournal,
  session: AbortSignal,
  lifetime: AbortSignal,
  telemetry: Telemetry,
): Promise<PlayerAmendment | undefined> {
  const { head, view } = journal.snapshot();
  if (head.parent || head.catalog !== roadPageCatalog || head.revision < 1) return;
  const live = () =>
    !lifetime.aborted && !session.aborted && journal.head() === head && journal.read() === view;
  const found = await discoverInstalledRoadOutlets(journal, lifetime);
  if (!live() || found.kind !== "Discovered" || !found.outlets.length) return;
  const outlets = new Map(found.outlets.map((outlet) => [outlet.port, outlet]));
  let consumed = false,
    generation = 0,
    issued:
      | {
          readonly request: ReviewedPlayerRequest;
          readonly review: ReviewedLayeredRoadCrossing;
          readonly commandId: DurableId;
        }
      | undefined;

  return {
    title: "Plan an upper road crossing",
    subject: "crossing",
    controls(container) {
      const outlet = choices(
        Object.fromEntries(
          found.outlets.map((row) => {
            const [x, z] = row.out;
            const direction = x < 0 ? "West" : x > 0 ? "East" : z < 0 ? "North" : "South";
            return [row.port, direction + " · station " + row.at.join(", ")];
          }),
        ),
      );
      const grade = numberInput(1, 1000, 1, 40);
      container.append(
        element(
          "p",
          "Select a signed boundary road. Review the exact request, then apply once. " +
            "The solver checks the clearance and support. This is a visual span, not a route between levels.",
        ),
        labeled("Road outlet", outlet),
        labeled("Maximum grade (‰)", grade),
      );
      return () =>
        new Map([
          ["outlet", outlet.value],
          ["grade", grade.value],
        ]);
    },
    async review(fields, signal) {
      if (!live() || consumed) throw Error("Retired signed survey");
      const id = ++generation;
      issued = undefined;
      const selected = outlets.get(fields.get("outlet") ?? "");
      const value = fields.get("grade") ?? "";
      const grade = Number(value);
      if (!selected || !/^[1-9][0-9]{0,3}$/u.test(value) || grade > 1000)
        throw Error("Invalid crossing request");
      const reading = new AbortController();
      const reviewLife = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
      try {
        const pavement = await openInstalledRoadOutlet(
          journal,
          selected,
          AbortSignal.any([reviewLife, reading.signal]),
        );
        if (pavement.kind !== "Ready") throw Error("Unavailable signed pavement");
      } finally {
        reading.abort();
      }
      if (id !== generation || !live() || reviewLife.aborted)
        throw Error("Retired crossing review");
      const commandId = parseDurableId("player:crossing-" + crypto.randomUUID(), "");
      const draft = roadCrossingDraft(journal, selected, commandId, grade);
      if (!draft) throw Error("Missing exact crossing draft");
      const review = await reviewLayeredRoadCrossing(
        journal,
        selected,
        canonicalJson(draft),
        reviewLife,
      );
      reviewLife.throwIfAborted();
      if (review.kind !== "Reviewed" || id !== generation || !live())
        throw Error("Crossing admission refused");
      const request = Object.freeze({
        seed: head.seed,
        identity: Object.freeze({ world: head.world, timeline: head.timeline }),
        command: review.command,
        hash: review.hash,
      });
      issued = { request, review, commandId };
      return request;
    },
    async submit(request, signal): Promise<PlayerDelivery> {
      const approval = issued;
      if (!live() || consumed || approval?.request !== request) return stale;
      consumed = true;
      issued = undefined;
      let reason = "The crossing could not be verified.";
      try {
        const result = await applyReviewedLayeredRoadCrossing(
          journal,
          approval.review,
          AbortSignal.any([signal, lifetime]),
          {
            observe: (name) => telemetry.observe(name),
          },
        );
        if (result.kind === "Unresolved") {
          if (result.reason === "Stale") return stale;
          reason = refusalText[result.reason] ?? reason;
        }
      } catch {
        if (signal.aborted) reason = refusalText.stopped ?? reason;
      }

      // The host's exact terminal wins even if the UI Stop arrived during
      // publication. Never mark a busy/retired claim saveable by inference.
      const bound = journal.snapshot();
      const receipt = journal.receipt(approval.commandId);
      if (session.aborted || !sameWriter(head, bound.head)) return stale;
      if (
        receipt &&
        (receipt.world !== head.world ||
          receipt.timeline !== head.timeline ||
          receipt.catalog !== head.catalog ||
          receipt.writerEpoch !== head.writerEpoch ||
          receipt.outcome.hash !== request.hash ||
          receipt.cursor !== head.commandCursor + 1 ||
          receipt.cursor !== bound.head.commandCursor)
      )
        return stale;
      if (receipt?.kind === "Committed") {
        if (
          receipt.outcome.revision !== head.revision + 1 ||
          receipt.outcome.revision !== bound.head.revision ||
          !receipt.firstSequence
        )
          return stale;
      } else if (
        bound.view !== view ||
        bound.head.revision !== head.revision ||
        bound.head.nextSequence !== head.nextSequence ||
        (!receipt && bound.head !== head)
      )
        return stale;
      try {
        // The root slot already defines this bounded, authoritative checkpoint
        // barrier. Even an undefined receipt might hide a retired open claim.
        journal.captureRootCheckpoint();
      } catch {
        return stale;
      }
      const current = () =>
        !session.aborted &&
        journal.head() === bound.head &&
        journal.read() === bound.view &&
        journal.receipt(approval.commandId) === receipt;
      let opening = false,
        installed = false;
      /** The old views are disposed before this is called. Only the outer
       * session still owns activation; it cannot re-use the approval. */
      const display: Extract<PlayerDelivery, { kind: "Committed" }>["display"] = async (open) => {
        if (opening || installed || !current()) throw Error("Retired crossing delivery");
        opening = true;
        try {
          const next = await open();
          if (next.journal !== journal || !current()) {
            next.dispose();
            throw Error("Crossing changed during native activation");
          }
          installed = true;
          return next;
        } finally {
          opening = false;
        }
      };
      return receipt?.kind === "Committed"
        ? { kind: "Committed", display }
        : { kind: "Refused", reason, display };
    },
  };
}
