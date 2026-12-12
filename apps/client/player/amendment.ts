import type {
  PlayerAmendment,
  PlayerDelivery,
  PlayerView,
  ReviewedPlayerRequest,
} from "@scenurgy/player-sdk";

/** The player shell, not an installed generator, owns save, flight and display handoff. */
interface Owner {
  readonly signal: AbortSignal;
  readonly parent: HTMLElement;
  /** @returns Whether the live view can exclusively enter a delivery outside a checkpoint write. */
  reserve(): boolean;
  /** Hide and dispose the old view once; no canvas ownership survives a publication. */
  retire(): void;
  /** @returns A verified read-only projection of the same writer, never a generation request. */
  project(): Promise<PlayerView>;
  /** @param view - Verified published replacement. @param request - Its admitted command. */
  install(view: PlayerView, request: ReviewedPlayerRequest): void;
}

/** @param port - Optional capability of the fresh visible root only.
 * @param owner - UI and activation lifetime of that root.
 * Input changes retire proposals. Once execution starts, the only retry action available
 * comes from the holder of the exact original bytes or the committed display fence. */
export function bindAmendment(port: PlayerAmendment, owner: Owner) {
  const panel = document.createElement("details"),
    title = document.createElement("summary"),
    fields = document.createElement("fieldset"),
    preview = document.createElement("pre"),
    message = document.createElement("p");
  panel.className = "world-amendment";
  title.textContent = port.title;
  const read = port.controls(fields);
  const action = (text: string) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = text;
    return b;
  };
  const review = action("Review addition"),
    apply = action("Apply reviewed addition"),
    stop = action("Stop attempt"),
    again = action("Retry same addition"),
    show = action("Retry display only");
  message.setAttribute("role", "status");
  message.setAttribute("aria-label", "Addition status");
  panel.append(title, fields, review, preview, apply, stop, again, show, message);
  owner.parent.append(panel);
  const { signal } = owner;
  const retired = () => signal.aborted;
  const remove = () => {
    panel.remove();
  };
  signal.addEventListener("abort", remove, { once: true });
  let epoch = 0,
    approved: ReviewedPlayerRequest | undefined,
    running: AbortController | undefined;
  const reset = () => {
    if (fields.disabled) return;
    epoch++;
    approved = undefined;
    preview.textContent = message.textContent = "";
    apply.hidden = preview.hidden = again.hidden = show.hidden = stop.hidden = true;
    review.disabled = false;
  };
  reset();
  fields.addEventListener("input", reset);
  fields.addEventListener("change", reset);
  review.onclick = () => {
    if (fields.disabled || review.disabled) return;
    reset();
    const started = epoch;
    review.disabled = true;
    message.textContent = "Checking this request…";
    void port
      .review(read())
      .then((request) => {
        if (signal.aborted || started !== epoch) return;
        approved = request;
        preview.textContent = request.command;
        preview.hidden = apply.hidden = false;
        message.textContent =
          "Review this request before applying it. Save first if you want to keep this version.";
      })
      .catch(() => {
        if (signal.aborted || started !== epoch) return;
        message.textContent = "Check the parcel and both coordinates. No changes made.";
        review.disabled = false;
      });
  };
  stop.onclick = () => {
    running?.abort();
    stop.disabled = true;
  };
  apply.onclick = () => {
    if (signal.aborted || !approved || !owner.reserve()) return;
    const request = approved;
    approved = undefined;
    epoch++;
    fields.disabled = true;
    review.hidden = apply.hidden = true;
    // Capture the request once. A stopped solver can offer only an exact retry. After
    // commitment even loss of the entire canvas cannot re-enable this delivery.
    const dispatch = async (run: (attempt: AbortSignal) => Promise<PlayerDelivery>) => {
      if (signal.aborted || running) return;
      running = new AbortController();
      again.hidden = true;
      again.onclick = null;
      stop.hidden = stop.disabled = false;
      message.textContent = "Planning the addition…";
      const result = await run(running.signal);
      running = undefined;
      if (retired()) return;
      stop.hidden = true;
      if (result.kind === "Unresolved") {
        message.textContent =
          result.reason +
          ". No change committed. Saving is paused; retry this exact request or close without saving.";
        again.hidden = false;
        again.onclick = () => {
          void dispatch((attempt) => result.retry(attempt));
        };
        return;
      }
      owner.retire();
      if (result.kind === "Stale") {
        message.textContent = "This review no longer matches the World. Close without saving.";
        return;
      }
      const activate = async () => {
        show.hidden = true;
        show.onclick = null;
        message.textContent = "Addition committed. Opening the updated view…";
        const fresh = await result.display(() => owner.project()).catch(() => undefined);
        if (signal.aborted) {
          fresh?.dispose();
          return;
        }
        if (fresh) {
          signal.removeEventListener("abort", remove);
          remove();
          owner.install(fresh, request);
          return;
        }
        owner.retire();
        show.hidden = false;
        message.textContent =
          "Committed but not displayed. Retry the view before saving. This will not add another parcel.";
        show.onclick = () => {
          void activate();
        };
      };
      await activate();
    };
    void dispatch((attempt) => port.submit(request, attempt));
  };
}
