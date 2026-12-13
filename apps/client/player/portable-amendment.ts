import {
  canonicalJson,
  parseDurableId,
  type DurableId,
  type GenerationDraft,
  type GenerationIR,
} from "@scenurgy/contracts";
import type { InstalledLayoutRegistry } from "@scenurgy/generation";
import {
  PlayerRefusal,
  type PlayerAmendment,
  type ReviewedPlayerRequest,
} from "@scenurgy/player-sdk";
import type { WorldHead, WorldJournal } from "@scenurgy/world";
import { completeSiteAmendment } from "./amendment-delivery";
import { element, labeled } from "./site-editor/controls";

const maxRow = 2048;
type ReviewedConstraint = NonNullable<Parameters<InstalledLayoutRegistry["handle"]>[3]> & {
  readonly command: string;
  readonly ir: GenerationIR;
};

interface PortableConstraintPort {
  readonly help: string;
  /** Empty constraints; the live host owns every other part of the command. */
  draft(head: WorldHead, commandId: DurableId): GenerationDraft;
  /** Authoritative, nonmutating admission and independently measured preview. */
  review(
    journal: WorldJournal,
    command: string,
    signal: AbortSignal,
  ): Promise<ReviewedConstraint | undefined>;
}

/** Preserve the authored numeric lexemes and duplicate names so the common
 * gateway still sees them. JSON.parse here checks framing only: the value
 * must be exactly one object, unable to inject another row or envelope. */
function bindRequirement(base: GenerationDraft, text: string): string {
  if (text.length > maxRow || base.constraints.length) throw Error("Invalid portable row boundary");
  const value: unknown = JSON.parse(text);
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw Error("Expected one requirement object");
  const root = Object.fromEntries(Object.entries(base).filter(([key]) => key !== "constraints"));
  return canonicalJson(root).slice(0, -1) + ',"constraints":[' + text + "]}";
}

/** Same standard review/approve/stop controls, one operation capability at
 * the live pinned revision. A portable row never carries imported authority
 * and an archive never receives this port. */
export function portableSiteAmendment(
  journal: WorldJournal,
  delivery: InstalledLayoutRegistry,
  session: AbortSignal,
  lifetime: AbortSignal,
  port: PortableConstraintPort,
): PlayerAmendment | undefined {
  const before = journal.snapshot();
  const { head, view } = before;
  const current = () =>
    !session.aborted && !lifetime.aborted && journal.head() === head && journal.read() === view;
  if (head.parent || !current()) return;
  const refusal = "The requirement did not verify at this revision.";
  let issued:
    | { readonly request: ReviewedPlayerRequest; readonly proof: ReviewedConstraint }
    | undefined;
  let epoch = 0;
  let consumed = false;
  return {
    title: "Apply a portable requirement",
    subject: "requirement",
    controls(container) {
      const text = element("textarea");
      text.rows = 4;
      text.maxLength = maxRow;
      text.spellcheck = false;
      container.append(element("p", port.help), labeled("Portable requirement JSON", text));
      return () => new Map([["requirement", text.value]]);
    },
    async review(fields, signal) {
      if (!current() || consumed) throw Error("Retired amendment");
      const requestEpoch = ++epoch;
      issued = undefined;
      let command: string;
      try {
        const row = fields.get("requirement");
        if (!row) throw Error("Missing requirement");
        command = bindRequirement(
          port.draft(head, parseDurableId("player:require-" + crypto.randomUUID(), "")),
          row,
        );
      } catch {
        throw new PlayerRefusal("Paste one JSON requirement object. No changes made.");
      }
      const stop = AbortSignal.any([session, lifetime, ...(signal ? [signal] : [])]);
      let proof: ReviewedConstraint | undefined;
      try {
        proof = await port.review(journal, command, stop);
      } catch {
        stop.throwIfAborted();
        throw new PlayerRefusal(refusal + " No changes made.");
      }
      stop.throwIfAborted();
      if (
        !proof ||
        proof.command !== command ||
        proof.head !== head ||
        proof.view !== view ||
        !current() ||
        requestEpoch !== epoch
      )
        throw new PlayerRefusal(refusal + " No changes made.");
      const request = Object.freeze({
        command,
        hash: proof.hash,
        ir: proof.ir,
        seed: head.seed,
        identity: Object.freeze({ world: head.world, timeline: head.timeline }),
      });
      issued = { request, proof };
      return request;
    },
    describeReview(request) {
      if (request === issued?.request)
        return "The actual surfaces verified. Nothing has changed. Check the exact requirement before applying.";
      return undefined;
    },
    async submit(request, stop) {
      const approval = issued;
      if (!current() || consumed || !approval || approval.request !== request)
        return { kind: "Stale" };
      consumed = true;
      issued = undefined;
      const signal = AbortSignal.any([session, lifetime, stop]);
      let message = refusal;
      try {
        const answer = await delivery.handle(journal, request.command, signal, approval.proof);
        if (answer.kind === "Unresolved" && answer.reason === "Stale") return { kind: "Stale" };
      } catch {
        if (stop.aborted) message = "The requirement was stopped.";
      }
      return completeSiteAmendment(
        journal,
        before,
        session,
        approval.proof.ir.commandId,
        request,
        message,
      );
    },
  };
}
