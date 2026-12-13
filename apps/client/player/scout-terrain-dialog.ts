import type { RetainedScoutControl, RetainedScoutRequest } from "./retained-scout-control";

const addressLimit = 2 ** 27;
export const scoutExtent = 8;
const keys = ["x", "z", "width", "depth", "grade"] as const;
type ScoutFields = Record<(typeof keys)[number], string>;
type Reply = Awaited<ReturnType<RetainedScoutControl["read"]>>;

function integer(text: string) {
  if (text.length > 10 || !/^-?[0-9]+$/.test(text)) return undefined;
  return Number(text) || 0;
}

/** @param fields - Exactly one swath of coarse addresses, never camera coordinates.
 * @returns A one-probe observation request or a correction before borrowing the pool. */
export function scoutRectangle({
  x,
  z,
  width,
  depth,
  grade,
}: ScoutFields): RetainedScoutRequest | string {
  const i = integer(x),
    j = integer(z),
    w = integer(width),
    d = integer(depth),
    g = integer(grade);
  if (i === undefined || j === undefined)
    return "Enter whole numbers for the X and Z region indices.";
  if (w === undefined || d === undefined || w < 1 || d < 1 || w * d > scoutExtent)
    return "Enter a positive width and depth covering at most eight regions in total.";
  // The read includes every incident edge. Validate the outside neighbor
  // as well as the rectangle itself, including at the negative limit.
  if (
    i - 1 <= -addressLimit ||
    j - 1 <= -addressLimit ||
    i + w >= addressLimit ||
    j + d >= addressLimit
  )
    return "The rectangle and its neighboring edges must fit in the signed region range.";
  if (g === undefined || g < 0 || g > 1000)
    return "Sampled grade must be a whole number from 0 to 1000 mm/m.";
  // A rectangle with <=8 cells has <=25 incident edges; one probe costs
  // four signed stations per edge and stays within the existing 128-sample cap.
  return {
    windows: [{ min: [i, j], end: [i + w, j + d] }],
    policy: { kind: "site:terrain-reconnaissance/v1", transverseProbes: 1, gradePermille: g },
  };
}

const refusals = {
  Stale: "That saved view changed. Open Continue again to scout it.",
  Scope: "This request or saved survey does not support a terrain scout.",
  NeedsInput: "This saved survey does not support a terrain scout.",
  IncompleteContext: "The original signed survey could not be verified. No terrain was checked.",
  BudgetExceeded: "The scout exceeded its read budget. Try a smaller rectangle.",
} satisfies Record<Extract<Reply, { kind: "Refused" }>["reason"], string>;

/** @param reply - Independently verified Scout result, not a placement certificate. */
export function scoutTerrainReport(reply: Reply) {
  if (reply.kind === "Refused") return { summary: refusals[reply.reason], rows: "" };
  const counts = { dry: 0, wet: 0, grade: 0, retained: 0, unknown: 0 };
  const rows: string[] = [];
  for (const { edge, runs } of reply.edges)
    for (const run of runs) {
      if (run.status === "DrySample" && run.gradePermille !== null) {
        counts.dry++;
        if (rows.length < 4)
          rows.push(
            `[${edge.lower.join(", ")}] to [${edge.upper.join(", ")}]: ${String(run.gradePermille)} mm/m at the sampled strip.`,
          );
      } else if (run.status === "Wet") counts.wet++;
      else if (run.status === "Grade") counts.grade++;
      else if (run.status === "Preserve") counts.retained++;
      else counts.unknown++;
    }
  return {
    summary: `Checked ${String(reply.usage.cells)} coarse regions and ${String(reply.usage.edges)} boundaries. Dry within limit: ${String(counts.dry)}; wet: ${String(counts.wet)}; above grade limit: ${String(counts.grade)}; retained: ${String(counts.retained)}; unknown: ${String(counts.unknown)}.`,
    rows: rows.join("\n"),
  };
}

/** @param opener - Existing selected Player viewer toolbar.
 * @param dialog - Native, focus-isolating modal; no camera or charter action.
 * @param control - Exact view's read port, not the view's journal or writer.
 * @returns Retire just this panel's selection on view replacement/unmount. */
export function bindScoutTerrain(
  opener: HTMLButtonElement,
  dialog: HTMLDialogElement,
  control: RetainedScoutControl,
) {
  function required<T extends Element>(value: T | null) {
    if (!value) throw Error("Missing terrain Scout control");
    return value;
  }
  const form = required(dialog.querySelector("form")),
    fields = Object.fromEntries(
      keys.map((key) => [
        key,
        required(dialog.querySelector<HTMLInputElement>('input[name="' + key + '"]')),
      ]),
    ) as Record<(typeof keys)[number], HTMLInputElement>,
    run = required(dialog.querySelector<HTMLButtonElement>('[type="submit"]')),
    cancel = required(dialog.querySelector<HTMLButtonElement>("[data-scout-cancel]")),
    close = required(dialog.querySelector<HTMLButtonElement>("[data-scout-close]")),
    status = required(dialog.querySelector<HTMLElement>("[role=status]")),
    samples = required(dialog.querySelector<HTMLElement>("[data-scout-samples]"));
  const events = new AbortController(),
    { signal } = events;
  let attempt: AbortController | undefined;
  const show = (message: string, rows = "") => {
    status.textContent = message;
    samples.textContent = rows;
    samples.hidden = !rows;
  };
  const busy = (pending: boolean, retainFocus: boolean) => {
    run.setAttribute("aria-disabled", String(pending));
    if (!pending && retainFocus && dialog.ownerDocument.activeElement === cancel)
      run.focus({ preventScroll: true });
    cancel.disabled = !pending;
  };
  const retire = (retainFocus = false) => {
    const prior = attempt;
    attempt = undefined;
    // Abort only our request, never a newer owner of the shared read port.
    prior?.abort();
    busy(false, retainFocus);
    return prior !== undefined;
  };
  const reset = () => {
    retire();
    show("");
  };
  const returnFocus = () => {
    if (opener.isConnected) opener.focus({ preventScroll: true });
  };
  const dismiss = () => {
    reset();
    if (dialog.open) dialog.close();
    returnFocus();
  };
  opener.addEventListener(
    "click",
    () => {
      if (dialog.open) return;
      // An external native close can queue its event behind this click.
      // Never make that previous attempt current again by reopening.
      reset();
      dialog.showModal();
      fields.x.focus();
    },
    { signal },
  );
  close.addEventListener("click", dismiss, { signal });
  dialog.addEventListener(
    "cancel",
    (event) => {
      // Native modal Escape follows the same immediate retirement path.
      event.preventDefault();
      dismiss();
    },
    { signal },
  );
  dialog.addEventListener(
    "close",
    () => {
      // A queued native close event must not retire a freshly opened modal.
      if (dialog.open) return;
      reset();
      returnFocus();
    },
    { signal },
  );
  cancel.addEventListener(
    "click",
    () => {
      if (retire(true)) show("Scout cancelled.");
    },
    { signal },
  );
  form.addEventListener(
    "input",
    () => {
      if (retire() || status.textContent) show("Selection changed. Run Scout to check it.");
    },
    { signal },
  );
  form.addEventListener(
    "submit",
    (event) => {
      event.preventDefault();
      if (!dialog.open || attempt) return;
      const request = scoutRectangle({
        x: fields.x.value,
        z: fields.z.value,
        width: fields.width.value,
        depth: fields.depth.value,
        grade: fields.grade.value,
      });
      if (typeof request === "string") {
        show(request);
        return;
      }
      const selected = new AbortController();
      attempt = selected;
      const current = () => attempt === selected && dialog.open && !signal.aborted;
      busy(true, false);
      show("Checking the signed terrain samples…");
      void control
        .read(request, selected.signal)
        .then((reply) => {
          if (!current()) return;
          const { summary, rows } = scoutTerrainReport(reply);
          show(summary, rows);
        })
        .catch(() => {
          if (current()) show("The terrain scout did not finish. Try again.");
        })
        .finally(() => {
          if (!current()) return;
          attempt = undefined;
          busy(false, true);
        });
    },
    { signal },
  );
  return () => {
    events.abort();
    reset();
    form.reset();
    if (dialog.open) dialog.close();
  };
}
