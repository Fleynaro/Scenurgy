import { DrivePause } from "./DrivePause";
import { useEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import type { DriveRequest } from "./launch";
import type { GameDescriptor } from "./registry";
import type { CityArcadeHud, CityMode } from "./city/runtime";
import type { PulseAction } from "./city/pulse";

import { requestDriveLock, releaseDriveLock } from "./drive/lock";
import type { startDrive } from "./host";

type Handle = Awaited<ReturnType<typeof startDrive>>;
type Pedal = Parameters<Handle["press"]>[0];
const touchKeys: readonly [Pedal, string, string][] = [
  ["left", "Steer left", "←"],
  ["right", "Steer right", "→"],
  ["brake", "Handbrake", "Hold"],
  ["reverse", "Brake or reverse", "−"],
  ["forward", "Accelerate", "+"],
];
const footKeys: readonly [Pedal, string, string][] = [
  ["left", "Walk left", "←"],
  ["right", "Walk right", "→"],
  ["reverse", "Walk backwards", "↓"],
  ["forward", "Walk forwards", "↑"],
  ["sprint", "Run", "Run"],
  ["jump", "Jump", "Jump"],
];

/** Hold and release through pointer capture; a second finger may steer
 * without releasing the throttle. A cancelled gesture cannot latch input. */
function Touch({
  handle,
  focus,
  walking,
}: {
  handle: Handle;
  focus: () => void;
  walking: boolean;
}) {
  const active = useRef(new Map<number, Pedal>());
  useEffect(() => {
    const held = active.current;
    const releaseAll = () => {
      for (const key of held.values()) handle.press(key, false);
      held.clear();
    };
    window.addEventListener("blur", releaseAll);
    return () => {
      window.removeEventListener("blur", releaseAll);
      releaseAll();
    };
  }, [handle, walking]);
  return (
    <div
      className="game-touch"
      aria-label={walking ? "Walking controls" : "Driving controls"}
      role="group"
    >
      {(walking ? footKeys : touchKeys).map(([key, label, text]) => (
        <button
          key={key}
          aria-label={label}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            focus();
            e.currentTarget.setPointerCapture(e.pointerId);
            active.current.set(e.pointerId, key);
            handle.press(key, true);
          }}
          onLostPointerCapture={(e) => {
            if (active.current.delete(e.pointerId) && ![...active.current.values()].includes(key))
              handle.press(key, false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              handle.press(key, true);
            }
          }}
          onKeyUp={(e) => {
            if (e.key === "Enter" || e.key === " ") handle.press(key, false);
          }}
          onBlur={() => {
            if (![...active.current.values()].includes(key)) handle.press(key, false);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
          }}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** One session, one viewport. React does not drive the simulation or advance
 * time: only the small speed and view readouts receive telemetry. The renderer,
 * physics and workers are lazy and can be aborted while they initialize. */
export function DriveSession({
  request,
  game,
  back,
}: {
  request: DriveRequest;
  game: GameDescriptor;
  back: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const speed = useRef<HTMLSpanElement>(null);
  const camera = useRef<HTMLSpanElement>(null);
  const [handle, setHandle] = useState<Handle>();
  const [status, progress] = useState("Preparing vehicle and world…");
  const [error, report] = useState("");
  const [busy, setBusy] = useState(false);
  const [paused, setPaused] = useState(false);
  const [mode, setMode] = useState<CityMode>();
  const [prompt, setPrompt] = useState<string>();
  const [arcade, setArcade] = useState<CityArcadeHud>();
  const equipped = arcade && arcade.phase !== "away";
  const pulse = (action: PulseAction) => {
    handle?.arcade?.(action);
    focus();
  };
  const city = game.id === "city";
  const focus = () => canvas.current?.focus({ preventScroll: true });
  useEffect(() => {
    const target = canvas.current;
    if (!target) return;
    const stop = new AbortController();
    const { signal } = stop;
    let running: Handle | undefined;
    focus();
    requestDriveLock(target);
    void import("./host")
      .then(async ({ startDrive }) => {
        signal.throwIfAborted();
        const ready = await startDrive(target, {
          ...request,
          city,
          signal,
          onStatus: (message) => {
            if (!signal.aborted) progress(message);
          },
          onFrame: (data) => {
            if (signal.aborted) return;
            if (speed.current) speed.current.textContent = String(Math.round(data.speedKmh));
            if (camera.current) camera.current.textContent = data.camera;
            setPaused(data.paused);
            setMode(data.mode);
            setPrompt(data.prompt);
            setArcade((old) => {
              const a = data.arcade;
              return old &&
                a &&
                old.phase === a.phase &&
                old.cells === a.cells &&
                old.shots === a.shots &&
                old.hits === a.hits &&
                old.targets === a.targets &&
                old.last === a.last &&
                old.beacon === a.beacon
                ? old
                : a;
            });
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
        else focus();
      })
      .catch((cause: unknown) => {
        if (!signal.aborted) {
          releaseDriveLock(target);
          report(cause instanceof Error ? cause.message : "Could not start driving.");
        }
      });
    return () => {
      releaseDriveLock(target);
      stop.abort();
      running?.dispose();
    };
  }, [request, city]);
  useEffect(() => {
    if (!handle) return;
    function escape(e: KeyboardEvent) {
      if (
        busy ||
        e.code !== "Escape" ||
        e.repeat ||
        e.defaultPrevented ||
        document.pointerLockElement === canvas.current ||
        e.target instanceof HTMLSelectElement
      )
        return;
      e.preventDefault();
      handle?.pause(!paused);
      if (paused) focus();
    }
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("keydown", escape);
    };
  }, [handle, paused, busy]);

  return (
    <main className="drive-session" aria-label={game.title}>
      <canvas
        ref={canvas}
        tabIndex={0}
        aria-label="Driving viewport"
        aria-describedby="drive-hints"
      />
      <div className="drive-tools">
        <button onClick={back}>
          <Icon name="back" size={17} />
          {error ? "Back to setup" : handle ? "Exit" : "Cancel"}
        </button>
        {handle && (
          <>
            <button
              disabled={busy}
              onClick={() => {
                handle.cycleCamera();
                focus();
              }}
            >
              <Icon name="camera" size={17} /> Camera
            </button>
            {city && (
              <button
                className="city-interact"
                disabled={busy || paused || !prompt}
                onClick={() => {
                  handle.interact?.();
                  focus();
                }}
              >
                {prompt === "F · Cancel approach"
                  ? "Cancel approach"
                  : mode === "driving"
                    ? "Exit car"
                    : "Enter car"}
              </button>
            )}
            <button
              disabled={busy}
              onClick={() => {
                handle.reset();
                focus();
              }}
            >
              <Icon name="reset" size={17} /> Reset
            </button>
            <button
              disabled={busy}
              onClick={() => {
                handle.pause(!paused);
                focus();
              }}
            >
              <Icon name={paused ? "play" : "pause"} size={17} />
              {paused ? "Resume" : "Pause"}
            </button>
          </>
        )}
      </div>
      <div className="game-instruments" hidden={!handle}>
        <strong>
          <span ref={speed}>0</span> km/h
        </strong>
        <span ref={camera} />
        {prompt && !paused && (
          <span className="city-prompt" role="status">
            {prompt}
          </span>
        )}
      </div>
      {arcade && mode === "walking" && !paused && handle && (
        <>
          {equipped && (
            <div className="city-arcade-reticle" aria-hidden="true">
              +
            </div>
          )}
          <section className="city-arcade-hud" aria-label="Pulse tool">
            <div role="status" aria-live="polite" className="city-arcade-state">
              <strong>{equipped ? "Pulse tool" : "Arcade practice"}</strong>
              <span>
                {equipped
                  ? `Charge ${arcade.cells}/4 · ${arcade.targets} beacons`
                  : `${arcade.targets} practice beacons · Q to equip`}
              </span>
              {equipped && arcade.beacon && <small>Practice beacon {arcade.beacon}</small>}
              {equipped && (
                <small>
                  {arcade.phase === "charge"
                    ? "Recharging"
                    : arcade.last === "overloaded"
                      ? "Beacon overloaded"
                      : arcade.last === "beacon"
                        ? "Beacon hit"
                        : arcade.last === "blocked"
                          ? "Path blocked"
                          : "Click or Enter to pulse · T to recharge"}
                </small>
              )}
            </div>
            <div className="city-arcade-buttons">
              <button type="button" onClick={() => pulse("equip")}>
                {equipped ? "Stow tool" : "Equip pulse tool"}
              </button>
              {equipped && (
                <>
                  <button
                    type="button"
                    onClick={() => pulse("pulse")}
                    disabled={arcade.phase !== "ready" || arcade.cells === 0}
                  >
                    Pulse
                  </button>
                  <button
                    type="button"
                    onClick={() => pulse("recharge")}
                    disabled={arcade.phase !== "ready" || arcade.cells === 4}
                  >
                    Recharge
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      )}
      {error ? (
        <p className="drive-note" role="alert">
          {error}
        </p>
      ) : paused && handle ? (
        <DrivePause
          handle={handle}
          busy={busy}
          setBusy={setBusy}
          resume={() => {
            handle.pause(false);
            focus();
          }}
        />
      ) : (
        status && (
          <p className="drive-note" data-live={!!handle} role="status">
            {status}
          </p>
        )
      )}
      <p id="drive-hints" hidden={paused}>
        {game.controls.join(" · ")}
      </p>
      {handle && !paused && (
        <Touch handle={handle} focus={focus} walking={city && mode !== "driving"} />
      )}
    </main>
  );
}
