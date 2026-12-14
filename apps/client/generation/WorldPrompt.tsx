import { useEffect, useRef, useState } from "react";
import { decodeStrictJson } from "@scenurgy/contracts";
import { validateMap } from "@scenurgy/generation-pack/authoring";
import type { VectorMap } from "@scenurgy/generation-pack";
import {
  browserModelPromptTransport,
  translationTimeout,
  worldPromptPath,
} from "@scenurgy/world-host/model-prompt/browser";
import { Icon } from "../ui/Icon";

const replyLimits = Object.freeze({
  maxBytes: 65_536,
  maxDepth: 32,
  maxNodes: 16_384,
  maxArrayItems: 2_048,
  maxObjectFields: 256,
});

/** Requests create a proposal, never a live map replacement or a geometry job.
 * The native modal fences editor shortcuts. Closing it revokes late replies. */
export function WorldPrompt({
  seed,
  disabled,
  apply,
}: {
  readonly seed: number;
  readonly disabled: boolean;
  readonly apply: (map: VectorMap) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const promptBox = useRef<HTMLTextAreaElement>(null);
  const active = useRef<AbortController | undefined>(undefined);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<VectorMap>();
  const [notice, setNotice] = useState("");
  const [error, setError] = useState(false);

  useEffect(() => () => active.current?.abort(), []);

  function reset() {
    active.current?.abort();
    active.current = undefined;
    setBusy(false);
    setDraft(undefined);
    setNotice("");
    setError(false);
  }

  function close() {
    reset();
    dialog.current?.close();
  }

  async function translate() {
    const text = prompt.trim();
    if (!text || active.current) return;
    if (new TextEncoder().encode(text).byteLength > 4096) {
      setError(true);
      setNotice("The description exceeds 4 KiB. Shorten it before sending.");
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy(true);
    setError(false);
    setDraft(undefined);
    setNotice("Drafting the vector map…");
    const current = () => active.current === controller && !controller.signal.aborted;
    try {
      const probe = AbortSignal.any([controller.signal, AbortSignal.timeout(translationTimeout())]);
      const transport = await browserModelPromptTransport(probe, fetch, worldPromptPath);
      probe.throwIfAborted();
      if (!transport) {
        if (current()) {
          setError(true);
          setNotice(
            "The world prompt relay is not enabled on this host. You can still draw or import a JSON map.",
          );
        }
        return;
      }
      const requestSignal = AbortSignal.any([
        controller.signal,
        AbortSignal.timeout(transport.timeoutMs),
      ]);
      const reply = await transport.translate(
        JSON.stringify({ prompt: text, seed: Number.isSafeInteger(seed) ? seed : 321 }),
        requestSignal,
      );
      requestSignal.throwIfAborted();
      if (!current()) return;
      const decoded: unknown = decodeStrictJson(reply, replyLimits);
      if (!decoded || typeof decoded !== "object" || Array.isArray(decoded) || !("kind" in decoded))
        throw Error("Not a world prompt reply");
      if (
        (decoded.kind === "clarification" || decoded.kind === "unsupported") &&
        "message" in decoded &&
        typeof decoded.message === "string" &&
        decoded.message.length > 0 &&
        decoded.message.length <= 512
      ) {
        setNotice(
          (decoded.kind === "clarification" ? "Clarification needed: " : "Not supported: ") +
            decoded.message,
        );
        setError(true);
        return;
      }
      if (decoded.kind !== "map" || !("map" in decoded)) throw Error("No proposed map");
      const result = validateMap(decoded.map);
      if (!result.map) {
        setNotice(
          "The proposed map did not pass validation. " +
            result.issues
              .slice(0, 2)
              .map((issue) => issue.message)
              .join(" "),
        );
        setError(true);
        return;
      }
      setDraft(result.map);
      setNotice(
        `Validated ${String(result.map.features.length)} features. Review the JSON or choose Use draft.`,
      );
    } catch (cause) {
      if (!current()) return;
      setError(true);
      setNotice(
        cause instanceof DOMException && cause.name === "TimeoutError"
          ? "The translator timed out. Your map has not changed."
          : "Could not get a valid world plan. Try a shorter or more specific prompt.",
      );
    } finally {
      if (current()) {
        active.current = undefined;
        setBusy(false);
      }
    }
  }

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          dialog.current?.showModal();
          promptBox.current?.focus();
        }}
      >
        <Icon name="seed" size={16} /> Prompt to map
      </button>
      <dialog
        ref={dialog}
        className="world-prompt"
        aria-labelledby="world-prompt-title"
        onClose={reset}
        onCancel={reset}
      >
        <h2 id="world-prompt-title">Prompt to map</h2>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void translate();
          }}
        >
          <p>
            Describe the places, routes and constraints that matter. Only this prompt and the
            fallback seed go to the configured translator.
          </p>
          <label>
            World description
            <textarea
              ref={promptBox}
              value={prompt}
              maxLength={4000}
              disabled={busy}
              placeholder="Example: A hillside town with a river running east to west, a bridge, and a quiet district north of the river."
              onChange={(event) => {
                setPrompt(event.currentTarget.value);
                setDraft(undefined);
                setNotice("");
                setError(false);
              }}
            />
          </label>
          {notice && <p role={error ? "alert" : "status"}>{notice}</p>}
          {draft && (
            <label>
              Proposed vector JSON
              <textarea readOnly value={JSON.stringify(draft, null, 2)} />
            </label>
          )}
          <div className="prompt-actions">
            <button type="button" onClick={close}>
              {busy ? "Cancel request" : "Close"}
            </button>
            <button type="submit" disabled={busy || !prompt.trim()}>
              Draft map
            </button>
            {draft && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  apply(draft);
                  close();
                }}
              >
                Use draft
              </button>
            )}
          </div>
        </form>
      </dialog>
    </>
  );
}
