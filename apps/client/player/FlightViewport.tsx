import { lazy, Suspense, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import type { FlightExpansion } from "@scenurgy/player-sdk";
import type { PlayerInspection, PlayerView } from "./capabilities/contract";
import type { FlightAction, FlightSession } from "../rendering/flight";
import { Icon } from "../ui/Icon";
import { expandFlight } from "./flight-mode";
import type { FlightMode } from "./flight-mode";
import { skyFor } from "../rendering/atmosphere/controls";
import "./flight.css";

// Lighting widgets and their pack data stay outside the cold editor bundle.
const SkyPanel = lazy(() => import("./SkyPanel"));

/** @param props - A live, camera-only session. @returns Position in the displayed frame.
 * Sample five times a second, independently of the GPU loop and React's inspector tree. */
function Position({ session }: { readonly session: FlightSession }) {
  const [point, update] = useState(() => session.position());
  useLayoutEffect(() => {
    const timer = window.setInterval(() => {
      const next = session.position();
      update((old) => (old.every((value, i) => value === next[i]) ? old : next));
    }, 200);
    return () => {
      window.clearInterval(timer);
    };
  }, [session]);
  return (
    <span className="flight-position" aria-label="Camera position" data-position={point.join(",")}>
      {point.map((value, i) => (
        <span key={i}>
          {"XYZ"[i]} <b>{value.toFixed(1)}</b>
        </span>
      ))}{" "}
      m
    </span>
  );
}

/** @param props - Optional installed projection control and keyboard focus owner.
 * @returns One touch and keyboard action. Do not let an auto-repeated G key cycle workers. */
function Expand({
  control,
  focus,
}: {
  readonly control: FlightExpansion;
  readonly focus: () => void;
}) {
  const [state, change] = useState(() => control.status());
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
    };
    document.addEventListener("keydown", toggle);
    return () => {
      document.removeEventListener("keydown", toggle);
      window.clearInterval(timer);
    };
  }, [control]);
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
    </div>
  );
}

/** @param props - Only renderer-admitted information from the visible surface.
 * @returns Inspector with a distinct surface hit position, never a guessed object origin. */
function Inspector({
  selection,
  clear,
}: {
  readonly selection: PlayerInspection | null;
  readonly clear: () => void;
}) {
  return (
    <aside className="flight-inspector flight-glass" aria-label="Object inspector">
      <header>
        <Icon name="cube" />
        Inspector
        {selection && (
          <button
            type="button"
            aria-label="Clear selection"
            title="Clear selection"
            onClick={clear}
          >
            <Icon name="close" />
          </button>
        )}
      </header>
      <div className="flight-data" aria-live="polite">
        {selection ? (
          <>
            <h2>{selection.title}</h2>
            <dl>
              {selection.fields.map(({ label, value }, i) => (
                <div key={i}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <div className="hit-heading">Surface point · m</div>
            <dl className="hit-point">
              {selection.point.map((value, index) => (
                <div key={index}>
                  <dt>{"XYZ"[index]}</dt>
                  <dd>{value.toFixed(2)}</dd>
                </div>
              ))}
            </dl>
          </>
        ) : (
          <p>
            <Icon name="cursor" />
            Select a surface to inspect it.
          </p>
        )}
      </div>
    </aside>
  );
}

const directions = [
  ["forward", "up"],
  ["left", "back"],
  ["back", "down"],
  ["right", "arrow"],
  ["up", "up"],
  ["down", "down"],
] as const;

/** @param props - Held touch inputs share the same direction set as keyboard controls.
 * @returns Independent horizontal and vertical pads. Capture guarantees release if
 * a finger drifts away. Focus stays on the canvas so two fingers can steer and look. */
function Pad({ session }: { readonly session: FlightSession }) {
  function release(direction: FlightAction) {
    session.hold(direction, false);
  }
  return (
    <div className="flight-pad" role="group" aria-label="Flight controls">
      {directions.map(([action, icon]) => (
        <button
          type="button"
          key={action}
          className={"fly-" + action}
          aria-label={"Fly " + action}
          onPointerDown={(event) => {
            event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            session.hold(action, true);
          }}
          onPointerUp={() => {
            release(action);
          }}
          onLostPointerCapture={() => {
            release(action);
          }}
          onPointerCancel={() => {
            release(action);
          }}
        >
          <Icon name={icon} />
          {(action === "up" || action === "down") && action}
        </button>
      ))}
    </div>
  );
}

/** @param props - A stable renderer slot, its existing status output and the capability
 * published after activation. @returns The same canvas in orbit, walking and free flight. */
export function FlightViewport({
  flight,
  hidden,
  children,
}: {
  readonly flight: PlayerView["flight"];
  readonly hidden: boolean;
  readonly children: ReactNode;
}) {
  const stage = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const sky = skyFor(flight);
  const current = useRef<FlightMode | null>(null);
  const [mode, change] = useState<FlightMode | null>(null);
  const [selection, select] = useState<PlayerInspection | null>(null);
  const [panel, showPanel] = useState(false);
  const [failed, setFailed] = useState(false);
  useLayoutEffect(() => {
    setFailed(false);
    return () => current.current?.leave();
  }, [flight]);

  function resume(): void {
    canvas.current?.focus({ preventScroll: true });
  }
  /** Capture the view before asking the browser to change the drawing buffer dimensions. */
  function enter(): void {
    if (!stage.current || !flight || current.current) return;
    setFailed(false);
    select(null);
    showPanel(!matchMedia("(max-width: 700px), (max-height: 500px)").matches);
    let session: FlightSession;
    try {
      session = flight.enter((hit) => {
        select(hit);
        if (hit) showPanel(true);
      });
    } catch {
      setFailed(true);
      return;
    }
    const active = expandFlight(stage.current, session, () => {
      current.current = null;
      change(null);
      select(null);
      if (launcher.current?.isConnected) launcher.current.focus({ preventScroll: true });
    });
    current.current = active;
    change(active);
  }

  return (
    <>
      <div className="viewer-bar">
        {children}
        {failed && <span role="alert">Camera busy. Try free flight again.</span>}
        {flight && (
          <button
            type="button"
            ref={launcher}
            className="workspace-primary"
            onClick={enter}
            title="Explore in full screen"
          >
            <Icon name="fly" />
            Free flight
          </button>
        )}
      </div>
      <div
        ref={stage}
        className="flight-stage"
        role={mode ? "dialog" : undefined}
        aria-label={mode ? "Free flight" : undefined}
        aria-modal={mode ? true : undefined}
      >
        <canvas
          id="viewport"
          ref={canvas}
          aria-label={hidden ? "Generated terrain window" : "Physics and PBR reference scene"}
          hidden={hidden}
        />
        {sky && (
          <Suspense fallback={null}>
            <SkyPanel sky={sky} resume={resume} />
          </Suspense>
        )}
        {mode && (
          <>
            <div className="flight-info flight-glass">
              <strong>
                <Icon name="fly" />
                Free flight
              </strong>
              <Position session={mode.session} />
            </div>
            {mode.session.expansion && <Expand control={mode.session.expansion} focus={resume} />}
            <div className="flight-tools flight-glass">
              <button
                type="button"
                title="Reset view"
                aria-label="Reset view"
                onClick={() => {
                  mode.session.reset();
                  resume();
                }}
              >
                <Icon name="reset" />
              </button>
              <button
                type="button"
                aria-label="Toggle inspector"
                title="Toggle inspector"
                aria-pressed={panel}
                onClick={() => {
                  showPanel(!panel);
                  resume();
                }}
              >
                <Icon name="panel" />
              </button>
              <button
                type="button"
                className="flight-leave"
                aria-label="Exit flight"
                onClick={() => {
                  mode.leave();
                }}
              >
                <Icon name="exit" /> Exit flight
              </button>
            </div>
            {panel && (
              <Inspector
                selection={selection}
                clear={() => {
                  mode.session.clearSelection();
                  select(null);
                  resume();
                }}
              />
            )}
            <div className="flight-keys flight-glass">
              <span>
                <kbd>WASD</kbd> Move
              </span>
              <span>
                <kbd>Q</kbd>
                <kbd>E</kbd> Down / up
              </span>
              <span>
                <kbd>Shift</kbd> Boost
              </span>
              <span>Drag to look</span>
              <span>Click to inspect</span>
            </div>
            <Pad session={mode.session} />
          </>
        )}
      </div>
    </>
  );
}
