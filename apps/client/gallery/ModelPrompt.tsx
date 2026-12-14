import { useLayoutEffect, useRef, useState } from "react";
import type { GalleryField, GalleryValues } from "@scenurgy/asset-sdk";
import { ContractFault } from "@scenurgy/contracts";
import {
  browserTranslationTransport,
  translationTimeout,
} from "@scenurgy/world-host/director-translation/browser";
import {
  modelPayload,
  modelPromptBytes,
  readModelReply,
} from "@scenurgy/world-host/director-translation/model";
import { Icon } from "../ui/Icon";
import { checkedValues } from "./catalog";
import type { Card } from "./catalog";
import type { GallerySession } from "./session";

interface Feedback {
  /** Only show feedback while the associated settings still belong to the editor. */
  readonly basis: GalleryValues;
  readonly message: string;
  readonly warning?: boolean;
  /** Present after a successful edit so the user can inspect each changed value. */
  readonly previous?: GalleryValues;
}

/** @param field - Installed field metadata. @param value - One admitted draft value.
 * @returns The same choice label or physical unit as the manual editor. */
function displayValue(field: GalleryField, value: GalleryValues[string] | undefined): string {
  if (field.kind === "select")
    return field.options.find((option) => option.value === value)?.label ?? String(value);
  if (field.kind === "toggle") return value ? "On" : "Off";
  if (field.kind === "json") return "Edited layout JSON";
  return String(value) + (field.unit ? " " + field.unit : "");
}

/** @param props - One open builder, its current workbench draft and the ordinary, undoable build action.
 * @returns A form that sends only on explicit submit. Editing, cancelling, switching tabs and
 * navigating away revoke the in-flight reply before it can replace newer settings. */
export function ModelPrompt({
  item,
  values,
  inputRevision,
  session,
  generate,
}: {
  readonly item: Card;
  readonly values: GalleryValues;
  readonly inputRevision: number;
  readonly session: GallerySession;
  readonly generate: (checked: GalleryValues) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>();
  const active = useRef<AbortController | null>(null);

  /** @param message - Optional author-visible reason for retiring the current request. */
  function cancel(message = "") {
    active.current?.abort();
    active.current = null;
    setBusy(false);
    setFeedback(message ? { basis: values, message } : undefined);
  }
  useLayoutEffect(() => {
    if (active.current)
      cancel("Parameters changed. Send the prompt again to use the new settings.");
  }, [item, values, inputRevision]);
  useLayoutEffect(() => () => active.current?.abort(), []);

  /** One body-free capability check precedes each submission. Both network stages have
   * bounded lifetimes. Only validation against the original, still-current draft can generate. */
  async function interpret() {
    if (active.current || !prompt.trim() || !item.fields.length) return;
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setFeedback(undefined);
    const span = session.observePrompt();
    let outcome = "unavailable";
    try {
      const input = modelPayload(item, values, prompt);
      const probe = AbortSignal.any([controller.signal, AbortSignal.timeout(translationTimeout())]);
      const transport = await browserTranslationTransport(probe);
      probe.throwIfAborted();
      if (!transport) {
        setFeedback({
          basis: values,
          message: "Model translation is disabled on this host. You can edit the parameters below.",
        });
        return;
      }
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(transport.timeoutMs)]);
      const expires = performance.now() + transport.timeoutMs;
      const text = await transport.translate(input, signal);
      signal.throwIfAborted();
      const result = readModelReply(text, values, (merged) => checkedValues(item, merged));
      if (performance.now() >= expires)
        throw new DOMException("Translation timed out", "TimeoutError");
      outcome = result.kind;
      if (result.kind === "patch") {
        const count = item.fields.filter(
          (field) => result.values[field.key] !== values[field.key],
        ).length;
        setFeedback(
          count
            ? {
                basis: result.values,
                previous: values,
                message: `Updated ${String(count)} ${count === 1 ? "parameter" : "parameters"}.`,
              }
            : { basis: values, message: "The current settings already match." },
        );
        generate(result.values);
      } else {
        setFeedback({
          basis: values,
          message:
            (result.kind === "clarification"
              ? "Clarification needed. "
              : "Outside this builder’s controls. ") + result.message,
        });
      }
    } catch (error) {
      if (controller.signal.aborted) return;
      const timeout = error instanceof DOMException && error.name === "TimeoutError";
      outcome = timeout ? "timeout" : error instanceof ContractFault ? "rejected" : "unavailable";
      const message = timeout
        ? "Translation timed out. Try the prompt again."
        : error instanceof ContractFault
          ? error.path === "/prompt"
            ? error.message
            : "Parameter request rejected. " + error.message
          : "Could not reach the model translator. Try again or edit the parameters below.";
      setFeedback({ basis: values, warning: true, message });
    } finally {
      span.finish(
        controller.signal.aborted
          ? "cancelled"
          : outcome === "patch" || outcome === "clarification" || outcome === "unsupported"
            ? "ok"
            : "error",
        controller.signal.aborted ? "cancelled" : outcome,
      );
      if (active.current === controller && !controller.signal.aborted) {
        active.current = null;
        setBusy(false);
      }
    }
  }
  const current = feedback?.basis === values ? feedback : undefined;
  const previous = current?.previous;
  return (
    <form
      className="model-prompt"
      aria-label="Generate model from text"
      onSubmit={(event) => {
        event.preventDefault();
        void interpret();
      }}
    >
      <label htmlFor="model-prompt-text">
        <Icon name="text" size={17} />
        Model prompt
      </label>
      <textarea
        id="model-prompt-text"
        rows={2}
        maxLength={modelPromptBytes}
        value={prompt}
        disabled={!item.fields.length}
        placeholder="Describe the model you want…"
        onChange={(event) => {
          cancel();
          setPrompt(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          }
        }}
      />
      <div className="model-prompt-actions">
        {busy ? (
          <button
            type="button"
            onClick={() => {
              cancel("Request cancelled.");
            }}
          >
            <Icon name="close" size={15} />
            Cancel request
          </button>
        ) : (
          <button type="submit" disabled={!prompt.trim() || !item.fields.length}>
            <Icon name="arrow" size={16} />
            Generate from prompt
          </button>
        )}
      </div>
      <p
        role="status"
        aria-label="Model prompt status"
        className={current?.warning ? "prompt-warning" : undefined}
      >
        {busy
          ? "Choosing parameters…"
          : (current?.message ??
            (!item.fields.length ? "This builder has no editable parameters." : ""))}
      </p>
      {previous && (
        <details className="model-prompt-changes">
          <summary>View parameter changes</summary>
          <dl>
            {item.fields
              .filter((field) => previous[field.key] !== values[field.key])
              .map((field) => (
                <div key={field.key}>
                  <dt>{field.label}</dt>
                  <dd>
                    {displayValue(field, previous[field.key])} →{" "}
                    {displayValue(field, values[field.key])}
                  </dd>
                </div>
              ))}
          </dl>
        </details>
      )}
    </form>
  );
}
