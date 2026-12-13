import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { FlightExpansion } from "@scenurgy/player-sdk";
import type { ExtensionChoice } from "../rendering/flight/extension-choice";

/** @param props - Optional installed projection control and keyboard focus owner.
 * @returns One touch and keyboard action. Do not let an auto-repeated G key cycle workers. */
export function Expand({
  control,
  focus,
  choice,
  children,
}: {
  readonly control: FlightExpansion;
  readonly focus: () => void;
  readonly choice: ExtensionChoice | undefined;
  readonly children?: ReactNode;
}) {
  const [state, change] = useState(() => control.status());
  const preference = useRef<HTMLInputElement>(null);
  const [checked, update] = useState(() => choice?.read());
  useLayoutEffect(() => {
    const timer = window.setInterval(() => {
      change(control.status());
    }, 200);
    const toggle = (event: KeyboardEvent) => {
      if (event.code !== "KeyG" || event.ctrlKey || event.altKey || event.metaKey || event.repeat)
        return;
      event.preventDefault();
      control.toggle();
      change(control.status());
      // G from the checkbox must return focus to the camera before the row
      // disappears. Space on the checkbox must not move the camera up.
      if (event.target === preference.current) focus();
    };
    document.addEventListener("keydown", toggle);
    return () => {
      document.removeEventListener("keydown", toggle);
      window.clearInterval(timer);
    };
  }, [control, focus]);
  const labels = {
    off: "Extend terrain",
    loading: "Loading terrain…",
    streaming: "Streaming terrain",
    blocked: "Terrain unavailable",
  };
  return (
    <div className="flight-expand flight-glass">
      <button
        type="button"
        aria-label="Extend terrain"
        aria-pressed={state !== "off"}
        data-expansion={state}
        title={
          state === "off"
            ? "Generate terrain in your direction of travel"
            : "Stop and return to the entry view"
        }
        onClick={() => {
          control.toggle();
          change(control.status());
          focus();
        }}
      >
        <kbd>G</kbd>{" "}
        <span aria-live="polite">
          {state === "blocked" ? (control.reason?.() ?? labels.blocked) : labels[state]}
        </span>
      </button>
      {children}
      {state === "off" && choice && choice.read() !== undefined && (
        <label className="flight-detail-choice">
          <input
            ref={preference}
            type="checkbox"
            aria-label={choice.label}
            aria-description={choice.hint}
            checked={checked ?? false}
            onChange={(event) => {
              update(choice.set(event.currentTarget.checked));
            }}
          />
          <span>
            {choice.label}
            <small>{choice.hint}</small>
          </span>
        </label>
      )}
    </div>
  );
}
