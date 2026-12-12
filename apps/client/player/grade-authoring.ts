import { parseDurableId, type DurableId } from "@scenurgy/contracts";
import {
  PlayerRefusal,
  type PlayerAmendment,
  type ReviewedPlayerRequest,
} from "@scenurgy/player-sdk";
import type { Telemetry } from "@scenurgy/telemetry";
import type { WorldJournal } from "@scenurgy/world";
import { gradeReplayCatalog } from "../composition/site/grade-replay.edition";
import {
  applyReviewedIndexedLiteralGrade,
  reviewIndexedLiteralGrade,
} from "../composition/transport/grade-author";
import {
  applyReviewedIndexedLiteralTerminal,
  reviewIndexedLiteralTerminal,
} from "../composition/transport/literal-site";
import { completeSiteAmendment } from "./amendment-delivery";
import { choices, element, labeled, numberInput } from "./site-editor/controls";

const metres = (millimetres: number) => String(millimetres / 1000) + " m";
const mm = (value?: string) => (value?.trim() ? Number(value) * 1000 : undefined);

const refusal =
  "The signed road did not verify this change. The bounded review does not rule out another layout.";

/** Wire the same verified root into two consecutive proposals, never both at
 * once. The independently rendered approach is the sole input to the second
 * phase. An archive never receives this port. */
export function gradedRoadAmendment(
  journal: WorldJournal,
  session: AbortSignal,
  lifetime: AbortSignal,
  telemetry: Telemetry,
  wedge?: DurableId,
): PlayerAmendment | undefined {
  const snapshot = journal.snapshot();
  const { head, view } = snapshot;
  const live = () =>
    !lifetime.aborted && !session.aborted && journal.head() === head && journal.read() === view;
  if (head.parent || head.catalog !== gradeReplayCatalog || !live()) return;
  const tracing = { observe: (name: string) => telemetry.observe(name) };
  type Approval = {
    readonly id: DurableId;
    readonly request: ReviewedPlayerRequest;
    readonly description: string;
    readonly apply: (signal: AbortSignal) => ReturnType<typeof applyReviewedIndexedLiteralGrade>;
  };
  let reviewed: Approval | undefined,
    epoch = 0,
    consumed = false;

  return {
    title: wedge ? "Plan an elevated approach" : "Plan a free road terminal",
    subject: wedge ? "grade" : "terminal",
    controls(fields) {
      const grade = numberInput(1, 1000, 1, 140);
      if (wedge) {
        const rise = numberInput(2.5, 8, 0.125, 3.25);
        const ramp = numberInput(12, 36, 0.125, 12);
        const upper = numberInput(5, 12, 0.125, 8);
        ramp.value = upper.value = "";
        const lowerRoad = choices({
          separate: "No lower-road crossing",
          protect: "Cross above an existing lower road",
        });
        fields.append(
          element(
            "p",
            "Set the rise and maximum grade. Leave lengths blank to let the engine choose them. A protected crossing must leave the existing lower road clear, including between supports.",
          ),
          labeled("Rise (m)", rise),
          labeled("Maximum grade (‰)", grade),
          labeled("Ramp length (m, optional)", ramp),
          labeled("Upper length (m, optional)", upper),
          labeled("Lower road", lowerRoad),
        );
        return () =>
          new Map([
            ["grade", grade.value],
            ["rise", rise.value],
            ["ramp", ramp.value],
            ["upper", upper.value],
            ["lowerRoad", lowerRoad.value],
          ]);
      }
      const column = numberInput(0, 63, 1, 0);
      const row = numberInput(0, 63, 1, 0);
      column.value = row.value = "";
      fields.append(
        element(
          "p",
          "Use the one free interior end of a dry road, or pin both grid coordinates. A boundary outlet or busy junction is not a free terminal.",
        ),
        labeled("Maximum grade (‰)", grade),
        labeled("Terminal column (optional)", column),
        labeled("Terminal row (optional)", row),
      );
      return () =>
        new Map([
          ["grade", grade.value],
          ["column", column.value],
          ["row", row.value],
        ]);
    },
    describeReview(request) {
      return reviewed?.request === request ? reviewed.description : undefined;
    },
    async review(fields, signal) {
      if (!live() || consumed) throw Error("Retired grade view");
      const version = ++epoch;
      reviewed = undefined;
      const gradePermille = Number(fields.get("grade"));
      const stop = signal ? AbortSignal.any([signal, lifetime]) : lifetime;
      const id = parseDurableId(
        "player:" + (wedge ? "grade-" : "terminal-") + crypto.randomUUID(),
        "",
      );
      let command: string, hash: string, description: string, apply: Approval["apply"];
      if (wedge) {
        const rampRunMm = mm(fields.get("ramp"));
        const upperRunMm = mm(fields.get("upper"));
        const protect = fields.get("lowerRoad") === "protect";
        const candidate = await reviewIndexedLiteralGrade(
          journal,
          id,
          wedge,
          {
            gradePermille,
            riseMm: mm(fields.get("rise")) ?? 0,
            ...(rampRunMm !== undefined && { rampRunMm }),
            ...(upperRunMm !== undefined && { upperRunMm }),
            ...(protect && { protectRetainedCrossing: true }),
          },
          stop,
        );
        if (!candidate)
          throw new PlayerRefusal(
            protect && upperRunMm !== undefined
              ? "The protected crossing did not verify with the pinned dimensions. Leave the upper length blank to try measured alternatives. No changes made."
              : refusal + " No changes made.",
          );
        ({ command, hash } = candidate);
        description =
          "Verified " +
          metres(candidate.riseMm) +
          " rise, " +
          metres(candidate.rampRunMm) +
          " ramp, " +
          metres(candidate.upperRunMm) +
          " upper road and four supports. " +
          (protect ? "Lower road clearance verified. " : "") +
          "No changes made. Save first if you want to keep the approach alone.";
        apply = (stopped) => applyReviewedIndexedLiteralGrade(journal, candidate, stopped, tracing);
      } else {
        const x = fields.get("column") ?? "";
        const z = fields.get("row") ?? "";
        if (!!x !== !!z) throw new PlayerRefusal("Pin both terminal coordinates, or neither.");
        const candidate = await reviewIndexedLiteralTerminal(
          journal,
          id,
          {
            gradePermille,
            ...(x && { station: [Number(x), Number(z)] as const }),
          },
          stop,
        );
        if (!candidate)
          throw new PlayerRefusal(
            "No free interior terminal was verified. Try pinning an eligible end. No changes made.",
          );
        ({ command, hash } = candidate);
        description =
          "Verified terminal " +
          candidate.station.join(", ") +
          " and supported landing. No changes made. Save first if you want to keep the original survey.";
        apply = (stopped) =>
          applyReviewedIndexedLiteralTerminal(journal, candidate, stopped, tracing);
      }
      stop.throwIfAborted();
      if (version !== epoch || !live()) throw Error("Retired road review");
      const request = Object.freeze({
        seed: head.seed,
        identity: Object.freeze({ world: head.world, timeline: head.timeline }),
        command,
        hash,
      });
      reviewed = { id, description, request, apply };
      return request;
    },
    async submit(request, signal) {
      const approval = reviewed;
      if (!live() || consumed || approval?.request !== request) return { kind: "Stale" };
      consumed = true;
      reviewed = undefined;
      let reason = refusal;
      try {
        const result = await approval.apply(AbortSignal.any([signal, lifetime]));
        if (result.kind === "Unresolved" && result.reason === "Stale") return { kind: "Stale" };
      } catch {
        if (signal.aborted) reason = (wedge ? "Grade" : "Terminal") + " attempt stopped.";
      }
      return completeSiteAmendment(journal, snapshot, session, approval.id, request, reason);
    },
  };
}
