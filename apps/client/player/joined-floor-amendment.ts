import type { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  PlayerRefusal,
  type PlayerAmendment,
  type ReviewedPlayerRequest,
} from "@scenurgy/player-sdk";
import type { WorldJournal } from "@scenurgy/world";
import type { JoinedFloorReview } from "../composition/site/floor-recipient";
import { completeSiteAmendment } from "./amendment-delivery";
import { element, labeled } from "./site-editor/controls";

const maxCommand = 16_384;

/** Exposed only by the exact fresh installed reader. Capture the displayed
 * revision and let the ordinary World.Generate gateway handle the author’s
 * entire command, without replacing any roles, authority or numeric lexemes.
 * @param journal - Already displayed native root.
 * @param delivery - Same installed coordinator that created this root.
 * @param session - Original Player root lifetime.
 * @param lifetime - Retirable current viewport.
 * @param inspect - Exact registered review; no writing authority is returned.
 * @returns An explicit review/apply action, never an archive edit affordance. */
export function joinedFloorAmendment(
  journal: WorldJournal,
  delivery: InstalledLayoutRegistry,
  session: AbortSignal,
  lifetime: AbortSignal,
  inspect: (command: string, signal: AbortSignal) => Promise<JoinedFloorReview | undefined>,
): PlayerAmendment | undefined {
  const before = journal.snapshot();
  const { head, view } = before;
  const current = () =>
    !head.parent &&
    !session.aborted &&
    !lifetime.aborted &&
    journal.head() === head &&
    journal.read() === view;
  if (!current() || head.revision < 1) return;
  const refusal = "The joined object or its clearance could not be verified at this revision.";
  let issued:
    | { readonly request: ReviewedPlayerRequest; readonly proof: JoinedFloorReview }
    | undefined;
  let epoch = 0;
  let submitted = false;
  return {
    title: "Add a supported furnishing",
    subject: "furnishing",
    controls(container) {
      const field = element("textarea");
      field.rows = 8;
      field.maxLength = maxCommand;
      field.spellcheck = false;
      container.append(
        element(
          "p",
          "Paste one World.Generate command for this live root. Choose an existing support owner, a new object, its body box and at least one keep-clear box.",
        ),
        element(
          "p",
          "World: " +
            head.world +
            " · timeline: " +
            head.timeline +
            " · revision: " +
            String(head.revision),
        ),
        labeled("Joined furnishing JSON", field),
      );
      return () => new Map([["command", field.value]]);
    },
    async review(fields, signal) {
      if (!current() || submitted) throw Error("Retired joined-floor amendment");
      const attempt = ++epoch;
      issued = undefined;
      const command = fields.get("command");
      if (!command?.trim() || command.length > maxCommand)
        throw new PlayerRefusal("Paste one bounded World.Generate JSON command. No changes made.");
      const stop = AbortSignal.any([session, lifetime, ...(signal ? [signal] : [])]);
      let proof: JoinedFloorReview | undefined;
      try {
        proof = await inspect(command, stop);
      } catch {
        stop.throwIfAborted();
        throw new PlayerRefusal(refusal + " No changes made.");
      }
      stop.throwIfAborted();
      if (!proof || !current() || proof.head !== head || proof.view !== view || attempt !== epoch)
        throw new PlayerRefusal(refusal + " No changes made.");
      const request = Object.freeze({
        command,
        hash: proof.hash,
        ir: proof.ir,
        seed: head.seed,
        identity: Object.freeze({ world: head.world, timeline: head.timeline }),
      });
      issued = { proof, request };
      return request;
    },
    describeReview(request) {
      const proof = issued?.request === request ? issued.proof : undefined;
      return proof
        ? "Verified " +
            proof.outputLabel +
            " with incoming support from " +
            proof.edge.from +
            " and " +
            String(proof.contacts.length) +
            " measured contacts. The reserved use volume is clear. Nothing has changed."
        : undefined;
    },
    async submit(request, stop) {
      const approved = issued;
      if (!current() || submitted || !approved || request !== approved.request)
        return { kind: "Stale" };
      submitted = true;
      issued = undefined;
      const signal = AbortSignal.any([session, lifetime, stop]);
      let message = refusal;
      try {
        const result = await delivery.handle(journal, request.command, signal, approved.proof);
        if (result.kind === "Unresolved" && result.reason === "Stale") return { kind: "Stale" };
      } catch {
        if (signal.aborted) message = "The furnishing amendment was stopped.";
      }
      return completeSiteAmendment(
        journal,
        before,
        session,
        approved.proof.ir.commandId,
        request,
        message,
      );
    },
  };
}
