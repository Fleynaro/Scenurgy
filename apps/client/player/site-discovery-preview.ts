import type { WorldJournal } from "@scenurgy/world";
import type {
  ComputeCrossingPreview,
  CrossingPreviewInput,
  CrossingPreviewReview,
} from "../composition/site-preview";
import { suspendPresentation } from "../rendering/presentation";
import { button, choices, element, labeled, numberInput } from "./site-editor/controls";
import "./site-discovery-preview.css";

const failure: Readonly<Record<string, string>> = {
  Scope: "The entrance and boundary are not in the reviewed region pair.",
  Closed: "The proposed straight approach conflicts with protected land or an existing road.",
  Grade: "The exact entrance and banks cannot meet this grade without changing the terrain.",
  NoCrossing: "No transverse crossing was verified within those two regions.",
  WaterClearance: "The verified river level leaves insufficient clearance for this deck.",
  BudgetExceeded: "The bounded preview did not fit its work or memory limit.",
  Stale: "The World has changed. Review the request again.",
};

/** @param journal - Live ordinary viewport. @param host - Existing world
 * action area. @param ordinaryCanvas - Presentation is held, never replaced.
 * @param signal - Closing or replacing the world retires all review resources.
 * @param compute - The same bounded compute ledger as ordinary Site pages. */
export function bindSiteDiscoveryPreview(
  journal: WorldJournal,
  host: HTMLElement,
  ordinaryCanvas: HTMLCanvasElement,
  signal: AbortSignal,
  compute: ComputeCrossingPreview,
) {
  const { head, view } = journal.snapshot();
  const live = () => !signal.aborted && journal.head() === head && journal.read() === view;
  const panel = element("details", undefined, "regional-review");
  const title = element("summary", "Preview a regional crossing");
  const explanation = element(
    "p",
    "Review an exact entrance and shared region boundary. The engine may propose a crossing of the existing river here. A preview cannot add a road to your World.",
  );
  const fields = element("fieldset");
  const coord = (step = 1) => {
    const out = numberInput(-(2 ** 31 - 32), 2 ** 31 - 32, step, 0);
    out.value = "";
    return out;
  };
  const x = coord(),
    z = coord(),
    cut = coord(16),
    axis = choices({ x: "X", z: "Z" }),
    grade = numberInput(0, 1000, 1, 0);
  grade.value = "";
  fields.append(
    element("legend", "Scoped application requirement"),
    labeled("Entrance X station", x),
    labeled("Entrance Z station", z),
    labeled("Boundary axis", axis),
    labeled("Boundary station", cut),
    labeled("Maximum grade (‰, optional)", grade),
  );
  const output = element("pre");
  output.hidden = true;
  const status = element("p");
  status.setAttribute("role", "status");
  status.setAttribute("aria-label", "Regional preview result");
  const modal = element("dialog", undefined, "regional-preview");
  modal.setAttribute("aria-label", "Regional crossing preview");
  const canvas = element("canvas");
  canvas.setAttribute("aria-label", "Read-only regional crossing");
  canvas.hidden = true;
  const progress = element("p");
  progress.setAttribute("role", "status");
  const modals = new AbortController();
  let approval: CrossingPreviewReview | undefined,
    job: AbortController | undefined,
    release: (() => void) | undefined,
    watchdog: number | undefined,
    display: { dispose(): void } | undefined;
  const stop = (restoreFocus = false) => {
    job?.abort();
    job = undefined;
    window.clearInterval(watchdog);
    watchdog = undefined;
    display?.dispose();
    display = undefined;
    release?.();
    release = undefined;
    delete modal.dataset["nativeTicks"];
    delete modal.dataset["mesh"];
    delete modal.dataset["pages"];
    canvas.hidden = true;
    preview.disabled = !approval || !live();
    review.disabled = !live();
    if (modal.open) modal.close();
    if (restoreFocus && panel.open && !preview.disabled) preview.focus();
  };
  const invalidate = () => {
    approval = undefined;
    stop();
    output.textContent = status.textContent = "";
    output.hidden = preview.hidden = true;
  };
  const read = (): CrossingPreviewInput => ({
    entrance: [x.valueAsNumber, z.valueAsNumber],
    axis: axis.value === "x" ? 0 : 1,
    cut: cut.valueAsNumber,
    ...(grade.value !== "" && { gradePermille: grade.valueAsNumber }),
  });
  const review = button("Review regional request", () => {
    if (!live() || job) return;
    invalidate();
    const input = read();
    const attempt = new AbortController();
    job = attempt;
    const current = () => live() && job === attempt && !attempt.signal.aborted;
    review.disabled = true;
    status.textContent = "Reviewing regional scope…";
    void import("../composition/site-preview")
      .then(({ reviewCrossingPreview }) =>
        reviewCrossingPreview(journal, input, AbortSignal.any([signal, attempt.signal])),
      )
      .then((accepted) => {
        if (!current()) return;
        if (!accepted) {
          status.textContent =
            "Enter both signed entrance coordinates inside the adjacent regions and a boundary station divisible by 16.";
          return;
        }
        approval = accepted;
        const content: unknown = JSON.parse(accepted.command);
        output.textContent =
          "Reviewed · " + accepted.hash + "\n" + JSON.stringify(content, null, 2);
        output.hidden = preview.hidden = preview.disabled = false;
        status.textContent = "Scope reviewed. Nothing has been built or saved.";
      })
      .catch(() => {
        if (current()) status.textContent = "The requested scope could not be reviewed.";
      })
      .finally(() => {
        if (job !== attempt) return;
        job = undefined;
        review.disabled = !live();
      });
  });
  const preview = button("Open reviewed preview", () => {
    const reviewed = approval;
    if (!reviewed || job || !live()) return;
    const attempt = new AbortController(),
      signalForPreview = AbortSignal.any([signal, attempt.signal]);
    job = attempt;
    const current = () => live() && modal.open && job === attempt && !signalForPreview.aborted;
    preview.disabled = review.disabled = true;
    canvas.hidden = true;
    progress.textContent = "Preparing and checking the crossing…";
    modal.showModal();
    release = suspendPresentation(ordinaryCanvas);
    watchdog = window.setInterval(() => {
      if (!live()) {
        invalidate();
        status.textContent = "The World changed. Review a new request.";
      }
    }, 250);
    void (async () => {
      const { prepareCrossingPreview, crossingPreviewCurrent } = await import(
        "../composition/site-preview"
      );
      const proof = () => current() && crossingPreviewCurrent(journal, reviewed);
      const candidate = await prepareCrossingPreview(journal, reviewed, signalForPreview, compute);
      if (!current()) return;
      if (candidate.kind === "Refused") {
        progress.textContent =
          (failure[candidate.reason] ?? "The retained terrain did not verify.") +
          " World unchanged.";
        return;
      }
      const { openCrossingPreview } = await import("../rendering/site/discovery-preview");
      if (!proof()) return;
      const lease = await openCrossingPreview(
        canvas,
        candidate,
        head.seed,
        proof,
        signalForPreview,
      );
      if (!proof()) {
        lease.display.dispose();
        return;
      }
      display = lease.display;
      modal.dataset["nativeTicks"] = String(lease.nativeTicks);
      modal.dataset["mesh"] = lease.mesh;
      modal.dataset["pages"] = String(lease.pages);
      progress.textContent =
        "Native walk verified both ways · " +
        lease.metres.toFixed(2) +
        " m each way. Preview only. World unchanged.";
    })().catch(() => {
      if (!current()) return;
      canvas.hidden = true;
      progress.textContent =
        "The crossing was not fully verified or could not be shown. World unchanged.";
    });
  });
  preview.hidden = true;
  const close = button("Close crossing preview", () => {
    stop(true);
  });
  close.autofocus = true;
  modal.append(element("h2", "Regional crossing preview"), progress, canvas, close);
  panel.append(title, explanation, fields, review, preview, status, output, modal);
  host.append(panel);
  fields.addEventListener("input", invalidate, { signal });
  fields.addEventListener("change", invalidate, { signal });
  panel.addEventListener(
    "toggle",
    () => {
      if (!panel.open) invalidate();
    },
    { signal },
  );
  modal.addEventListener(
    "cancel",
    (event) => {
      // Abort now, not on the deferred close notification: a pending solve
      // or Babylon frame is never allowed to acquire the closed canvas.
      event.preventDefault();
      stop(true);
    },
    { signal: modals.signal },
  );
  modal.addEventListener(
    "close",
    () => {
      // An asynchronously dispatched close event may belong to an old dialog run.
      if (!modal.open) stop();
    },
    { signal: modals.signal },
  );
  signal.addEventListener(
    "abort",
    () => {
      modals.abort();
      stop();
      panel.remove();
    },
    { once: true },
  );
}
