import type { Telemetry } from "@scenurgy/telemetry";
import { ContractFault } from "@scenurgy/contracts";
import type {
  IntentReview,
  TranslationResult,
  TranslationSession,
} from "@scenurgy/world-host/director-translation";
import type { EditablePlayerRequest } from "./capabilities/contract";

/** UI lifetime includes lazy loading and availability discovery before the host session starts. */
interface ReviewAttempt {
  /** Aborts availability discovery and any upstream request on edits or teardown. */
  readonly cancel: AbortController;
  /** Installed only after lazy loading and independent grant resolution. */
  session?: TranslationSession;
  /** Owned exclusively by the current edit until explicit handoff or generation. */
  offer?: { readonly draft: EditablePlayerRequest; readonly candidate: IntentReview };
}

/** @param result - A typed host refusal. @param prompt - Original text for exact source quoting.
 * @returns Localized-in-the-player explanation, with bounded untrusted data rendered as text. */
function explanation(result: Exclude<TranslationResult, IntentReview>, prompt: string): string {
  switch (result.kind) {
    case "clarification":
    case "contradiction":
    case "unsupported": {
      const labels = {
        clarification: "Clarification needed",
        contradiction: "Possible conflict",
        unsupported: "Unsupported requirement",
      };
      return (
        labels[result.kind] +
        " — “" +
        prompt.slice(result.source.start, result.source.end) +
        "”. " +
        result.message
      );
    }
    case "disabled":
      return "Text interpretation is disabled on this host. You can generate with the form or Director JSON.";
    case "unavailable":
      return "The translator is unavailable. Your requirements are still here.";
    case "timeout":
      return "The interpretation timed out. You can retry or edit your requirements.";
    case "rejected":
      return "Interpretation rejected (" + result.code + ") at " + (result.path || "/") + ".";
    case "cancelled":
    case "stale":
      return "Interpretation discarded.";
  }
}

/** @param readDraft - Freeze the active form or validate the exact Director editor bytes.
 * @param setPending - Protect form submission until visible free text is reviewed or closed.
 * @param generate - Explicit user launch, through the same re-admitting player entry as edited JSON.
 * @param edit - Transfer reviewed bytes into the ordinary editable Director draft.
 * @returns Synchronous invalidation for form edits, source changes, navigation and teardown. */
export function bindTextReview(
  readDraft: () => Promise<EditablePlayerRequest>,
  setPending: (pending: boolean) => void,
  generate: (draft: EditablePlayerRequest, command: string) => void,
  edit: (draft: EditablePlayerRequest, command: string) => void,
): () => void {
  const prompt = document.querySelector("#intent-prompt"),
    start = document.querySelector("#intent-review"),
    cancel = document.querySelector("#intent-cancel"),
    status = document.querySelector("#intent-status"),
    resultPanel = document.querySelector("#intent-result"),
    items = document.querySelector("#intent-items"),
    assumptions = document.querySelector("#intent-assumptions"),
    accept = document.querySelector("#intent-generate"),
    change = document.querySelector("#intent-edit"),
    section = document.querySelector("#text-tools");
  if (
    !(section instanceof HTMLDetailsElement) ||
    !(prompt instanceof HTMLTextAreaElement) ||
    !(start instanceof HTMLButtonElement) ||
    !(cancel instanceof HTMLButtonElement) ||
    !(status instanceof HTMLElement) ||
    !(resultPanel instanceof HTMLElement) ||
    !(items instanceof HTMLUListElement) ||
    !(assumptions instanceof HTMLUListElement) ||
    !(accept instanceof HTMLButtonElement) ||
    !(change instanceof HTMLButtonElement)
  )
    throw Error("Missing interpretation controls");
  let active: ReviewAttempt | undefined;

  /** Queued replies, including a late capability probe, cannot repopulate cleared controls. */
  const invalidate = (): void => {
    active?.session?.invalidate();
    active?.cancel.abort();
    active = undefined;
    cancel.hidden = resultPanel.hidden = true;
    start.disabled = false;
    items.replaceChildren();
    assumptions.replaceChildren();
    status.textContent = "";
  };
  const review = async (): Promise<void> => {
    invalidate();
    const text = prompt.value;
    if (!text.trim()) {
      status.textContent = "Describe a requirement first.";
      prompt.focus();
      return;
    }
    const state: ReviewAttempt = { cancel: new AbortController() };
    active = state;
    const started = performance.now();
    let deadline = AbortSignal.timeout(15_000);
    let signal = AbortSignal.any([state.cancel.signal, deadline]);
    start.disabled = true;
    cancel.hidden = false;
    status.textContent = "Interpreting requirements…";
    let telemetry: Telemetry | undefined;
    try {
      const [draft, client, host, observe, settings] = await Promise.all([
        readDraft(),
        import("@scenurgy/world-host/director-translation/browser"),
        import("@scenurgy/world-host/director-translation"),
        import("@scenurgy/telemetry"),
        import("../diagnostics/telemetry-config"),
      ]);
      signal.throwIfAborted();
      const grant = await draft.capability.admission(draft.request);
      signal.throwIfAborted();
      const transport = await client.browserTranslationTransport(signal);
      signal.throwIfAborted();
      const { installedRuleGuide } = await import("../composition/rule-catalog");
      const ruleGuide =
        transport && (await installedRuleGuide(grant.metadata, grant.authority.context.setting));
      signal.throwIfAborted();
      // A slow or unconfigured probe remains bounded by the original deadline.
      // Once the host advertises its policy, count time already spent preparing
      // the draft. A longer inference never gets a second full time allowance.
      const remaining = (transport?.timeoutMs ?? 15_000) - (performance.now() - started);
      if (remaining <= 0) {
        status.textContent = explanation({ kind: "timeout" }, text);
        return;
      }
      const timeoutMs = Math.ceil(remaining);
      deadline = AbortSignal.timeout(timeoutMs);
      signal = AbortSignal.any([state.cancel.signal, deadline]);
      const diagnostic = new observe.Telemetry(
        "scenurgy.player",
        import.meta.env.DEV,
        settings.telemetryOptions(),
      );
      telemetry = diagnostic;
      const session = new host.TranslationSession(grant.metadata, grant.authority, transport, {
        timeoutMs,
        ...(grant.usage && { usage: grant.usage }),
        ...(ruleGuide && { ruleGuide }),
        observe: (name) => diagnostic.observe(name),
      });
      state.session = session;
      const result = await session.review(text, draft.request.command, signal);
      if (active !== state) return;
      if (deadline.aborted) {
        status.textContent = explanation({ kind: "timeout" }, text);
        return;
      }
      if (result.kind !== "review") {
        status.textContent = explanation(result, text);
        return;
      }
      if (!session.isCurrent(result)) return;
      for (const item of client.reviewItems(
        result,
        grant.metadata,
        grant.authority.context,
        grant.usage,
      )) {
        const li = document.createElement("li"),
          title = document.createElement("strong"),
          quote = document.createElement("div"),
          inspect = document.createElement("details"),
          pointer = document.createElement("summary"),
          code = document.createElement("code");
        title.textContent = item.label + " · " + item.title;
        quote.textContent = "From “" + text.slice(item.start, item.end) + "”";
        pointer.textContent = "Inspect " + item.path;
        code.textContent = item.value;
        inspect.append(pointer, code);
        li.append(title, quote);
        if (item.note) {
          const note = document.createElement("p");
          note.textContent = item.note;
          li.append(note);
        }
        li.append(inspect);
        items.append(li);
      }
      for (const note of result.assumptions.length ? result.assumptions : ["None stated."]) {
        const li = document.createElement("li");
        li.textContent = note;
        assumptions.append(li);
      }
      state.offer = { candidate: result, draft };
      status.textContent = "Review the additions and assumptions before generating.";
      resultPanel.hidden = false;
    } catch (error) {
      if (active === state)
        status.textContent = deadline.aborted
          ? explanation({ kind: "timeout" }, text)
          : error instanceof ContractFault
            ? explanation({ kind: "rejected", code: error.code, path: error.path }, text)
            : "Could not review this request. Check the form, draft and translator availability.";
    } finally {
      if (telemetry) void telemetry.shutdown();
      if (active === state) {
        start.disabled = false;
        cancel.hidden = !state.offer;
      }
    }
  };
  /** @param action - Ordinary player command or explicit handoff to the editable JSON view. */
  const consume = (action: typeof generate): void => {
    const offer = active?.offer;
    if (!offer || !active?.session?.isCurrent(offer.candidate)) return;
    invalidate();
    action(offer.draft, offer.candidate.command);
  };
  // While text is part of the visible draft, a default form submit could silently drop
  // a hard clause. Closing this mode explicitly returns to form-only generation.
  const syncFormAction = (): void => {
    setPending(section.open && prompt.value.trim().length > 0);
  };
  section.addEventListener("toggle", () => {
    if (!section.open) invalidate();
    syncFormAction();
  });
  prompt.addEventListener("input", () => {
    invalidate();
    syncFormAction();
  });
  start.addEventListener("click", () => void review());
  cancel.addEventListener("click", () => {
    invalidate();
    status.textContent = "Interpretation discarded.";
    prompt.focus();
  });
  accept.addEventListener("click", () => {
    consume(generate);
  });
  change.addEventListener("click", () => {
    consume(edit);
  });
  return invalidate;
}
