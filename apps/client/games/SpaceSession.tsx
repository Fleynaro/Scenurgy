import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "../ui/Icon";
import { releaseDriveLock, requestDriveLock } from "./drive/lock";
import type { SpaceAction, SpaceHandle } from "./space/host";
import type { GameDescriptor } from "./registry";
import type { SpaceRequest } from "./space-launch";
import { broadcastHints } from "./space/broadcast/keys";
import { flightHints } from "./space/scheme";

const touchCommands: readonly [SpaceAction, string, string][] = [
  ["forward", "Accelerate", "▲"],
  ["brake", "Brake", "▼"],
  ["rollLeft", "Roll left", "↶"],
  ["rollRight", "Roll right", "↷"],
  ["boost", "Hold to boost", "⇈"],
  ["autoRoll", "Powered roll · hold to repeat, double-tap to turn", "⟳"],
  ["fire", "Fire fictional blaster", "Fire"],
];

function TouchFlight({ handle }: { handle: SpaceHandle }) {
  const active = useRef(new Map<number, SpaceAction>());
  useEffect(() => {
    const held = active.current;
    return () => {
      for (const action of held.values()) handle.press(action, false);
      held.clear();
    };
  }, [handle]);
  function finish(pointer: number) {
    const action = active.current.get(pointer);
    active.current.delete(pointer);
    if (action && ![...active.current.values()].includes(action)) handle.press(action, false);
  }
  return (
    <div className="game-touch space-touch" aria-label="Touch flight controls">
      {touchCommands.map(([action, name, mark]) => (
        <button
          key={action}
          aria-label={name}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            active.current.set(e.pointerId, action);
            handle.press(action, true);
          }}
          onPointerUp={(e) => {
            finish(e.pointerId);
          }}
          onPointerCancel={(e) => {
            finish(e.pointerId);
          }}
          onLostPointerCapture={(e) => {
            finish(e.pointerId);
          }}
        >
          {mark}
        </button>
      ))}
    </div>
  );
}

/** The session owns its abort boundary, pointer and one viewport; telemetry
 * updates text directly, not the React tree or the fixed simulation clock. */
export function SpaceSession({
  game,
  request,
  back,
}: {
  game: GameDescriptor;
  request: SpaceRequest;
  back: () => void;
}) {
  const observe = request.battle?.observe;
  const [aboard, setAboard] = useState(false);
  const hints = observe ? broadcastHints : aboard ? ["WASD or arrows: walk", "Mouse: look", "R: restart from space"] : flightHints();
  const canvas = useRef<HTMLCanvasElement>(null);
  const speed = useRef<HTMLSpanElement>(null);
  const drive = useRef<HTMLDivElement>(null);
  const throttle = useRef<HTMLSpanElement>(null);
  const charge = useRef<HTMLSpanElement>(null);
  const boostMeter = useRef<HTMLElement>(null);
  const phase = useRef<HTMLSpanElement>(null);
  const health = useRef<HTMLSpanElement>(null);
  const camera = useRef<HTMLSpanElement>(null);
  const sight = useRef<HTMLDivElement>(null);
  const emitter = useRef<HTMLButtonElement>(null);
  const targetStatus = useRef<HTMLSpanElement>(null);
  const continueButton = useRef<HTMLButtonElement>(null);
  const [handle, setHandle] = useState<SpaceHandle>();
  const [status, progress] = useState("Preparing spacecraft…");
  const [error, fail] = useState("");
  const [paused, setPaused] = useState(false);
  function focus() {
    canvas.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const stop = new AbortController();
    const { signal } = stop;
    let running: SpaceHandle | undefined;
    focus();
    if (!observe) requestDriveLock(target);
    void import("./space/host")
      .then(async ({ startSpace }) => {
        signal.throwIfAborted();
        const ready = await startSpace(target, {
          request,
          signal,
          onStatus(message) {
            if (!signal.aborted) progress(message);
          },
          onObservePause(value) {
            if (!signal.aborted) setPaused(value);
          },
          onFrame(data) {
            if (signal.aborted) return;
            if (speed.current) speed.current.textContent = data.speed > 0 && data.speed < 3
              ? Math.max(0.1, data.speed).toFixed(1) : String(Math.round(data.speed));
            const { mode, throttle: pedal, charge: energy, autoRoll } = data.drive;
            const gas = Math.round(pedal * 100) + "%", reserve = Math.ceil(energy * 100) + "%";
            drive.current?.style.setProperty("--pedal", gas);
            drive.current?.style.setProperty("--reserve", reserve);
            if (throttle.current) throttle.current.textContent = gas;
            if (charge.current) charge.current.textContent = reserve;
            boostMeter.current?.setAttribute("aria-valuenow", String(Math.ceil(energy * 100)));
            if (phase.current) {
              phase.current.textContent = data.health <= 0 ? "disabled" : autoRoll
                ? mode === "boost" ? "boost + roll" : "powered roll" : mode;
              phase.current.dataset.mode = autoRoll ? "boost" : mode;
            }
            if (health.current) health.current.textContent = String(Math.round(data.health * 100));
            if (camera.current) camera.current.textContent = data.camera;
            if (targetStatus.current) {
              const text =
                data.targetName && data.targetHealth !== undefined
                  ? data.targetName + " · " + String(Math.round(data.targetHealth * 100)) + "%"
                  : "";
              const label = targetStatus.current;
              label.hidden = !text;
              label.textContent = text;
            }
            if (sight.current) {
              const p = data.sight;
              sight.current.style.setProperty(
                "--sight-x",
                p ? (100 * p.x).toFixed(2) + "%" : "50%",
              );
              sight.current.style.setProperty(
                "--sight-y",
                p ? (100 * p.y).toFixed(2) + "%" : "50%",
              );
              sight.current.hidden = !p || data.paused;
            }
            if (emitter.current) {
              emitter.current.textContent =
                data.emitter.label + (data.emitter.count > 1 ? " · B" : "");
              emitter.current.disabled = data.emitter.count < 2;
              emitter.current.style.setProperty("--bolt", data.emitter.tint);
            }
            setAboard(!!data.aboard);
            setPaused(data.paused);
          },
        });
        if (signal.aborted) {
          ready.dispose();
          return;
        }
        running = ready;
        setHandle(ready);
        progress("");
        if (document.hidden) ready.pause(true);
        else if (!document.pointerLockElement) focus();
      })
      .catch((reason: unknown) => {
        if (signal.aborted) return;
        releaseDriveLock(target);
        fail(reason instanceof Error ? reason.message : "Could not start space flight.");
      });
    return () => {
      releaseDriveLock(target);
      stop.abort();
      running?.dispose();
    };
  }, [request, observe]);

  useEffect(() => {
    if (paused) continueButton.current?.focus({ preventScroll: true });
  }, [paused]);

  function resume() {
    if (!handle) return;
    focus();
    const target = canvas.current;
    if (target && !observe) requestDriveLock(target);
    handle.pause(false);
  }

  useEffect(() => {
    if (!handle) return;
    function escape(e: KeyboardEvent) {
      if (
        e.code !== "Escape" ||
        e.repeat ||
        e.defaultPrevented ||
        canvas.current === document.pointerLockElement
      )
        return;
      e.preventDefault();
      if (!paused) handle?.pause(true);
    }
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
    };
  }, [handle, paused]);

  const control = (title: string, glyph: ReactNode, action: () => void, disabled = false) => (
    <button
      type="button"
      disabled={disabled}
      onClick={action}
      title={title === "Camera" || title === "Next shot" ? "Change view (V or C)" : title === "Pause" ? "Pause and show controls (Esc)" : title}
      aria-keyshortcuts={title === "Camera" || title === "Next shot" ? "V C" : title === "Pause" ? "Escape" : undefined}
    >
      {glyph}
      {title}
    </button>
  );
  return (
    <main className="drive-session space-session" data-observe={observe} aria-label={game.title}>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Space flight viewport"
        aria-describedby="space-hints"
      />
      <div className="drive-tools" aria-label={observe ? "Broadcast controls" : "Flight controls"}>
        {control("Exit", <Icon name="back" size={17} />, back)}
        {control(
          observe ? "Next shot" : "Camera",
          <Icon name="camera" size={17} />,
          () => {
            handle?.cycleCamera();
            if (!paused) focus();
          },
          !handle || paused || aboard,
        )}
        {control(
          "Reset",
          <Icon name="reset" size={17} />,
          () => {
            handle?.reset();
            if (!paused) focus();
          },
          !handle,
        )}
        {control(
          "Pause",
          <Icon name="pause" size={17} />,
          () => {
            handle?.pause(true);
          },
          !handle || paused,
        )}
      </div>
      {status && !error && (
        <p className="drive-note" data-live={handle ? "true" : undefined} role="status">
          {status}
        </p>
      )}
      {error && (
        <p className="drive-note" role="alert">
          {error}
        </p>
      )}
      {handle && (
        <>
          {aboard && <p className="drive-note" data-live="true" role="status">Main hangar · WASD to walk · R to restart flight</p>}
          {!observe && !aboard && <>
          <div className="game-instruments">
            <strong>
              <span ref={speed}>0</span> m/s
            </strong>
            <span ref={camera}>Chase</span> · Hull <span ref={health}>100</span>
            %
            <div className="space-drive" ref={drive} aria-label="Engine status">
              <span>Thrust</span><i /><span ref={throttle}>0%</span>
              <span>Boost</span>
              <i ref={boostMeter} role="meter" aria-label="Boost reserve" aria-valuemin={0} aria-valuemax={100} aria-valuenow={100} />
              <span ref={charge}>100%</span>
              <span ref={phase}>stopped</span>
            </div>
            <span className="space-contact" ref={targetStatus} hidden />
            <button
              type="button"
              title="Switch emitters (B)"
              aria-keyshortcuts="B"
              className="space-emitter"
              ref={emitter}
              onClick={() => {
                handle.cycleEmitter();
                focus();
              }}
            />
          </div>
          <div className="space-sight" ref={sight} hidden aria-label="Ship forward reticle">
            <svg width="38" height="38" viewBox="0 0 38 38" aria-hidden="true">
              <path d="M15 4h-7v7 M23 4h7v7 M8 27v7h7 M30 27v7h-7 M12 19h4 M22 19h4" />
              <circle cx="19" cy="19" r="1.5" />
            </svg>
          </div>
          </>}
          {paused ? (
            <section className="drive-note drive-pause" aria-labelledby="space-paused">
              <h2 id="space-paused">Paused</h2>
              <details className="space-controls-notes">
                <summary>{observe ? "Broadcast controls" : "Flight controls"}</summary>
                <ul>
                  {hints.map((hint) => (
                    <li key={hint}>{hint}</li>
                  ))}
                </ul>
              </details>
              <button type="button" ref={continueButton} className="game-go" onClick={resume}>
                {observe ? "Continue broadcast" : aboard ? "Continue walking" : "Continue flight"}
              </button>
            </section>
          ) : (
            !observe && !aboard && <TouchFlight handle={handle} />
          )}
        </>
      )}
      {/* The full manual belongs in setup and pause, never over the canopy.
          Keep the referenced description for assistive technology in flight. */}
      <p id="space-hints" hidden={!!handle}>
        {hints.join(" · ")}
      </p>
    </main>
  );
}
