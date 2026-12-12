import { useLayoutEffect, useRef, useState } from "react";
import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { ContractFault, parseWorldSeed } from "@scenurgy/contracts";
import type { PlayerCapability } from "./capabilities/contract";
import { promptCapabilities } from "./capabilities/registry";
import type { WorldOffer } from "./prompt-world";
import { Icon } from "../ui/Icon";
import "./prompt.css";

/** Connection to the existing editor owner. No command, seed or grant is kept globally. */
export interface PromptBridge {
  invalidate?: (selectType?: boolean) => void;
  editor?: {
    current: () => PlayerCapability;
    seed: () => string;
    pending: (value: boolean) => void;
    accept: (offer: WorldOffer, generate: boolean) => void;
  };
}

/** @param props - Route-local editor connection. @returns A detached preview of the admitted
 * intent. No change reaches the basic form, the JSON editor or World until explicit handoff. */
export function WorldPrompt({ bridge }: { readonly bridge: PromptBridge }) {
  const section = useRef<HTMLDetailsElement>(null),
    field = useRef<HTMLTextAreaElement>(null);
  const current = useRef<AbortController | undefined>(undefined);
  const [message, status] = useState(""),
    [pending, busy] = useState(false),
    [offer, show] = useState<WorldOffer>();
  const scope = useRef<HTMLSelectElement>(null);
  function clear() {
    current.current?.abort();
    current.current = undefined;
    busy(false);
    status("");
    show(undefined);
  }
  function sync() {
    bridge.editor?.pending(Boolean(section.current?.open && field.current?.value.trim()));
  }
  useLayoutEffect(() => {
    bridge.invalidate = (selectType) => {
      clear();
      if (selectType && scope.current) scope.current.value = "selected";
    };
    return () => {
      current.current?.abort();
      delete bridge.invalidate;
    };
  }, [bridge]);

  async function review() {
    const text = field.current?.value ?? "",
      editor = bridge.editor,
      mode = scope.current?.value;
    if (!editor || (mode !== "auto" && mode !== "selected" && mode !== "director")) return;
    clear();
    if (!text.trim()) {
      status("Describe the world you want to create.");
      field.current?.focus();
      return;
    }
    if (new TextEncoder().encode(text).length > 4096) {
      status("Shorten the description to 4 KiB of UTF-8 text.");
      return;
    }
    const attempt = new AbortController();
    current.current = attempt;
    busy(true);
    const selected = editor.current(),
      started = performance.now();
    let deadline = AbortSignal.timeout(15000);
    let telemetry: Telemetry | undefined, span: OperationObservation | undefined;
    let result = "unavailable";
    try {
      const seed = parseWorldSeed(editor.seed());
      status("Preparing a new draft…");
      const [client, engine, observe, settings] = await Promise.all([
        import("@scenurgy/world-host/director-translation/browser"),
        import("./prompt-world"),
        import("@scenurgy/telemetry"),
        import("../diagnostics/telemetry-config"),
      ]);
      attempt.signal.throwIfAborted();
      telemetry = new observe.Telemetry(
        "scenurgy.player",
        import.meta.env.DEV,
        settings.telemetryOptions(),
      );
      span = telemetry.observe("director.world-prompt");
      const transport = await client.browserTranslationTransport(
        AbortSignal.any([attempt.signal, deadline]),
      );
      attempt.signal.throwIfAborted();
      if (!transport) {
        result = "disabled";
        status(
          "AI is disabled on this host. Configure the server .env and restart it, or use the manual controls below.",
        );
        return;
      }
      const remaining = transport.timeoutMs - (performance.now() - started);
      deadline = AbortSignal.timeout(Math.max(1, Math.ceil(remaining)));
      if (remaining <= 0) throw new DOMException("Timeout", "TimeoutError");
      const signal = AbortSignal.any([attempt.signal, deadline]);
      status("Interpreting the description…");
      const response = await engine.promptWorld(
        text,
        seed,
        mode,
        promptCapabilities(selected),
        selected,
        transport,
        signal,
        () => {
          if (!signal.aborted) status("Checking the selected Director catalog…");
        },
      );
      signal.throwIfAborted();
      if (response.kind === "diagnosis") {
        result = response.reason;
        const labels = {
          clarification: "Clarification needed",
          unsupported: "Unsupported requirement",
          contradiction: "Conflicting requirements",
        };
        status(labels[response.reason] + " · " + response.message);
        return;
      }
      result = "offer";
      show(response);
      status("");
    } catch (error) {
      if (attempt.signal.aborted) return;
      if (deadline.aborted || (error instanceof DOMException && error.name === "TimeoutError")) {
        result = "timeout";
        status("Time limit reached. Try a shorter description or increase the host timeout.");
      } else if (error instanceof ContractFault) {
        result = error.code;
        status(
          error.code === "BudgetExceeded"
            ? "This draft exceeds the request budget. Reduce the number of requirements."
            : "Could not validate the draft (" +
                error.code +
                " at " +
                (error.path || "/") +
                "). Check the description and seed.",
        );
      } else status("No usable draft returned. Check the host settings and try again.");
    } finally {
      span?.finish(
        attempt.signal.aborted ? "cancelled" : result === "offer" ? "ok" : "error",
        result,
      );
      if (telemetry) void telemetry.shutdown();
      if (current.current === attempt) busy(false);
    }
  }
  /** @param generate - Explicit launch versus editor handoff. Invalidate synchronously on consumption. */
  function accept(generate: boolean) {
    if (!offer || !current.current || !section.current?.open || !bridge.editor) return;
    const editor = bridge.editor;
    clear();
    section.current.open = false;
    sync();
    editor.accept(offer, generate);
  }
  return (
    <details
      ref={section}
      className="world-prompt"
      name="description-mode"
      onToggle={(e) => {
        if (!e.currentTarget.open) clear();
        sync();
      }}
    >
      <summary>
        <Icon name="spark" size={19} />
        Create from a prompt
        <Icon name="down" size={15} />
      </summary>
      <div className="world-prompt-body">
        <textarea
          aria-label="Describe your world"
          aria-describedby="prompt-policy"
          ref={field}
          maxLength={4096}
          onKeyDown={(event) => {
            if (!pending && (event.ctrlKey || event.metaKey) && event.key === "Enter") {
              event.preventDefault();
              void review();
            }
          }}
          rows={3}
          onInput={() => {
            clear();
            sync();
          }}
          placeholder="A riverside town with three timber houses, a well and a path to the market…"
        />
        <div className="prompt-actions">
          <select aria-label="Prompt scope" defaultValue="auto" ref={scope} onChange={clear}>
            <option value="auto">Auto · all world types</option>
            <option value="selected">Selected world type</option>
            <option value="director">Director · selected type</option>
          </select>
          {pending ? (
            <button type="button" onClick={clear}>
              Cancel request
            </button>
          ) : (
            <button type="button" className="workspace-primary" onClick={() => void review()}>
              <Icon name="spark" size={16} />
              Review world
            </button>
          )}
        </div>
        <p id="prompt-policy">
          Start fresh with this seed. Review sends your text and available controls to the
          configured AI. Complex requests may need a second call.
        </p>
        <p role="status" aria-label="World prompt status">
          {message}
        </p>
        {offer && (
          <section aria-label="Proposed world" className="prompt-proposal">
            <h2>
              {offer.capability.title}
              <small>Seed {offer.request.seed}</small>
            </h2>
            {offer.summary && (
              <dl>
                {Object.entries(offer.summary).map(([name, value]) => (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {offer.assumptions.length > 0 && (
              <>
                <strong>Assumptions</strong>
                <ul>
                  {offer.assumptions.map((note, i) => (
                    <li key={i}>{note}</li>
                  ))}
                </ul>
              </>
            )}
            <details open={!offer.values}>
              <summary>Review Director requirements</summary>
              <pre>{offer.intent}</pre>
            </details>
            <div className="prompt-actions">
              <button
                type="button"
                onClick={() => {
                  accept(false);
                }}
              >
                {offer.values ? "Use in editor" : "Edit Director JSON"}
              </button>
              <button
                className="workspace-primary"
                type="button"
                onClick={() => {
                  accept(true);
                }}
              >
                Generate proposed world
                <Icon name="arrow" size={17} />
              </button>
            </div>
          </section>
        )}
      </div>
    </details>
  );
}
