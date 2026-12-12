import { canonicalJson, parseDurableId } from "@scenurgy/contracts";
import type { DurableId } from "@scenurgy/contracts";
import { PlayerRefusal } from "@scenurgy/player-sdk";
import type { PlayerAmendment, PlayerDelivery, ReviewedPlayerRequest } from "@scenurgy/player-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import type { PrepareRoadSeats } from "../compute/road-seats";
import {
  discoverInstalledRoadOutlets,
  openInstalledRoadOutlet,
  type InstalledRoadOutlet,
} from "../composition/road-sources";
import { roadPageCatalog } from "../composition/site-installation";
import {
  applyReviewedLayeredRoadCrossing,
  hasInstalledCrossingAperture,
  probeReviewedLayeredRoadCrossing,
  reviewLayeredRoadCrossing,
  roadCrossingDraft,
  type ReviewedLayeredRoadCrossing,
} from "../composition/transport/road-crossing";
import { choices, element, labeled, numberInput } from "./site-editor/controls";

const stale = { kind: "Stale" } as const;
// The trusted list already has a hard bound. Charge expensive reads only
// for options within the installed one-page aperture, in stable port order.
const maxAutomaticChecks = 4;
const automatic = "automatic";
function outletLabel(row: InstalledRoadOutlet): string {
  const [x, z] = row.out;
  const direction = x < 0 ? "West" : x > 0 ? "East" : z < 0 ? "North" : "South";
  return direction + " · station " + row.at.join(", ");
}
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
 * @param prepareSeats - Pure footing preparation using the active view's existing queue.
 * @returns A deliberate one-shot amendment only when there is an actual signed option.
 * The only writer is the installed transport host. This adapter has no mutation grant. */
export async function roadCrossingAmendment(
  journal: WorldJournal,
  session: AbortSignal,
  lifetime: AbortSignal,
  telemetry: Telemetry,
  prepareSeats: PrepareRoadSeats,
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
          readonly outlet: InstalledRoadOutlet;
          readonly automatic: boolean;
        }
      | undefined;

  /** Admit one potential exact request without assigning authority or a
   * World revision. Only the selected review is exposed to the Player. */
  async function admit(selected: InstalledRoadOutlet, grade: number, signal: AbortSignal) {
    const commandId = parseDurableId("player:crossing-" + crypto.randomUUID(), "");
    const draft = roadCrossingDraft(journal, selected, commandId, grade);
    if (!draft) return;
    const review = await reviewLayeredRoadCrossing(journal, selected, canonicalJson(draft), signal);
    if (review.kind !== "Reviewed") return;
    return { review, commandId, outlet: selected };
  }

  return {
    title: "Plan an upper road crossing",
    subject: "crossing",
    controls(container) {
      const outlet = choices(
        Object.fromEntries<string>([
          [automatic, "Choose a verified outlet automatically"],
          ...found.outlets.map((row) => [row.port, outletLabel(row)] as const),
        ]),
      );
      const grade = numberInput(1, 1000, 1, 40);
      container.append(
        element(
          "p",
          "Leave the outlet automatic or pin one boundary road. Review the exact selected outlet, then apply once. " +
            "This is a visual span, not a route between levels.",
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
    describeReview(request) {
      if (issued?.request !== request) return;
      return (
        (issued.automatic ? "Verified option: " : "Pinned outlet: ") +
        outletLabel(issued.outlet) +
        ". Review the exact request before applying. No change made."
      );
    },
    async review(fields, signal) {
      if (!live() || consumed) throw Error("Retired signed survey");
      const id = ++generation;
      issued = undefined;
      const option = fields.get("outlet") ?? automatic;
      const value = fields.get("grade") ?? "";
      const grade = Number(value);
      if (!/^[1-9][0-9]{0,3}$/u.test(value) || grade > 1000)
        throw Error("Invalid crossing request");
      const reviewLife = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
      const current = () => {
        reviewLife.throwIfAborted();
        if (id !== generation || !live()) throw Error("Retired crossing review");
      };
      let approval: Awaited<ReturnType<typeof admit>>;
      if (option === automatic) {
        let checked = 0;
        for (const candidate of found.outlets) {
          if (checked >= maxAutomaticChecks) break;
          current();
          // The original projector cannot place this profile inside the page.
          // Do not let such a nomination displace an actual physical trial.
          if (!hasInstalledCrossingAperture(journal, candidate)) continue;
          checked++;
          const trial = new AbortController();
          const trialLife = AbortSignal.any([reviewLife, trial.signal]);
          let chosen = false;
          try {
            const admitted = await admit(candidate, grade, trialLife);
            current();
            if (!admitted) continue;
            const measured = await probeReviewedLayeredRoadCrossing(
              journal,
              admitted.review,
              trialLife,
              prepareSeats,
            );
            current();
            if (measured.kind === "Feasible") {
              approval = admitted;
              chosen = true;
              break;
            }
            if (measured.reason === "Stale") throw Error("Expired transport measurement");
          } finally {
            // Every rejected option loses its private review before the next one
            // is considered. The winner remains valid only for this exact review.
            if (!chosen) trial.abort();
          }
        }
        if (!approval) {
          throw new PlayerRefusal(
            (checked === 0
              ? "No signed outlet fits this one-page crossing profile."
              : "No crossing was verified after checking " +
                (checked === 1 ? "one signed outlet" : String(checked) + " signed outlets") +
                ".") + " This bounded review did not rule out a crossing.",
          );
        }
      } else {
        const selected = outlets.get(option);
        if (!selected) throw Error("Unknown crossing outlet");
        const reading = new AbortController();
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
        current();
        approval = await admit(selected, grade, reviewLife);
        if (!approval) throw Error("Crossing admission refused");
      }
      current();
      const request = Object.freeze({
        seed: head.seed,
        identity: Object.freeze({ world: head.world, timeline: head.timeline }),
        command: approval.review.command,
        hash: approval.review.hash,
      });
      issued = { ...approval, request, automatic: option === automatic };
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
            prepareSeats,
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
