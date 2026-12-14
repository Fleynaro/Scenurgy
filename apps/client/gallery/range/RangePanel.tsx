import { useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { FlightControls } from "../interactions/Panel";
import { Icon } from "../../ui/Icon";
import type { Viewer } from "../rendering";
import type { GallerySession } from "../session";
import type { GalleryRenderRequest } from "../jobs";
import type { Look } from "../wardrobe";
import type { Settings } from "./flight";
import { mountFlight, type FlightState } from "./inspection";
import "./range.css";
const noSubscription = () => () => {};
const noControls = () => true;

/** @param props - A clean worker recipe, not unapplied inspector controls.
 * @returns A disposable flight mode. Reset, leaving Models and unmounting
 * during worker preparation all release the same lease. */
export default function RangePanel({
  look,
  representation,
  supportsDamage,
  session,
  viewer,
}: {
  readonly look: Look;
  readonly representation?: GalleryRenderRequest;
  readonly supportsDamage: boolean;
  readonly session: GallerySession;
  readonly viewer: Viewer;
}) {
  const controls = viewer.interactions;
  // The damage worker binds the original build once. Never arm its picker
  // against a displaced shell or move a surface behind an existing cut.
  const atInitial = useSyncExternalStore(
    controls?.subscribe ?? noSubscription,
    controls?.atRest ?? noControls,
  );
  const [settings, edit] = useState<Settings>({
    profile: "burst",
    intensity: 0.88,
    radiusScale: 1.25,
    strength: 0.76,
    areaScale: 1,
    gravity: false,
    freeze: false,
  });
  const ram = settings.profile === "ram";
  const current = useRef(settings);
  useLayoutEffect(() => {
    current.current = settings;
  }, [settings]);
  const [revision, restart] = useState(0);
  const [error, fail] = useState("");
  const [state, report] = useState<FlightState>();
  const actions = useRef<ReturnType<typeof mountFlight> | undefined>(undefined);
  const rearm = useRef(false);
  useLayoutEffect(() => {
    let release: (() => void) | undefined;
    fail("");
    try {
      release = viewer.flight((host) => {
        const controller = mountFlight(
          host,
          session,
          supportsDamage ? { ...look, ...representation } : undefined,
          () => current.current,
          report,
          fail,
        );
        actions.current = controller;
        if (rearm.current) controller.enable(true);
        return controller;
      });
    } catch {
      fail("Flight unavailable. Exit flight and try a different preset.");
    }
    return () => {
      release?.();
      actions.current = undefined;
    };
  }, [revision, look, representation, session, viewer, supportsDamage]);

  const reset = () => {
    rearm.current = state?.damage === "armed";
    restart((r) => r + 1);
  };
  if (error)
    return (
      <div className="flight-alert" role="alert">
        {error}
        <button onClick={reset}>Retry</button>
      </div>
    );
  if (!state)
    return (
      <div className="stage-info" role="status">
        Opening flight…
      </div>
    );
  const armed = state.damage === "armed";
  const preparing = state.damage === "preparing";
  return (
    <div
      className="flight"
      role="group"
      aria-label="Flight mode"
      data-damage={state.damage}
      data-phase={state.phase}
      data-hits={state.hits}
      data-body-drift={state.bodyDrift}
      data-dents={state.dents}
      data-pieces={state.pieces}
      data-sections={state.sections}
      data-removed={state.removed}
    >
      <div className="flight-status">
        {supportsDamage && (
          <label className="flight-enable">
            <input
              type="checkbox"
              checked={armed || preparing}
              disabled={!atInitial}
              onChange={(event) => {
                if (!event.currentTarget.checked || !controls || controls.atRest())
                  actions.current?.enable(event.currentTarget.checked);
              }}
            />
            Enable damage
          </label>
        )}
        {controls && <FlightControls player={controls} locked={preparing || state.loaded} />}
        {controls && supportsDamage && !atInitial && (
          <button
            className="flight-enable flight-initial"
            onClick={() => {
              controls.initial();
            }}
          >
            Return all to Initial to enable damage
          </button>
        )}
        {preparing && (
          <div className="flight-report" role="status">
            Preparing damage surfaces…
          </div>
        )}
        {state.loaded && (
          <div className="flight-report" role="status">
            <b>
              {state.paused
                ? state.phase === "Ready"
                  ? "Paused"
                  : "Paused · " + state.phase
                : state.phase}
            </b>
            <span>
              {state.hits} {state.hits === 1 ? "hit" : "hits"} ·{" "}
              {state.dents > 0 && (
                <>
                  {state.dents} {state.dents === 1 ? "dent" : "dents"} ·{" "}
                </>
              )}
              {state.sections > 0 && (
                <>
                  {state.sections} {state.sections === 1 ? "section" : "sections"} ·{" "}
                </>
              )}
              {state.pieces} fragments
            </span>
            {state.part && <small title={state.part}>{state.part}</small>}
          </div>
        )}
      </div>
      {armed && <span className="flight-reticle" aria-hidden="true" />}
      <div className="flight-dock">
        <div className="flight-options">
          {armed && (
            <>
              <label>
                Impact tool
                <select
                  value={settings.profile}
                  onChange={(e) => {
                    if (e.currentTarget.value === "ram") {
                      edit({ ...settings, profile: "ram" });
                      return;
                    }
                    const pulse = e.currentTarget.value === "pulse";
                    edit({
                      ...settings,
                      profile: pulse ? "pulse" : "burst",
                      intensity: pulse ? 0.54 : 0.88,
                      radiusScale: pulse ? 0.65 : 1.25,
                    });
                  }}
                >
                  <option value="burst">RPG · Burst</option>
                  <option value="pulse">Ion pulse</option>
                  <option value="ram">Ship ram</option>
                </select>
              </label>
              <label>
                {ram ? "Strength" : "Power"}{" "}
                <span>{Math.round((ram ? settings.strength : settings.intensity) * 100)}%</span>
                <input
                  type="range"
                  aria-label={ram ? "Ram strength" : "Impact power"}
                  min={5}
                  max={100}
                  step={1}
                  value={Math.round((ram ? settings.strength : settings.intensity) * 100)}
                  onChange={(e) => {
                    edit({
                      ...settings,
                      [ram ? "strength" : "intensity"]: e.currentTarget.valueAsNumber / 100,
                    });
                  }}
                />
              </label>
              <label className={ram ? "flight-area" : undefined}>
                {ram ? "Contact area" : "Radius"}{" "}
                <span>{(ram ? settings.areaScale : settings.radiusScale).toFixed(2)}×</span>
                <input
                  type="range"
                  aria-label={ram ? "Contact area" : "Impact radius"}
                  min={25}
                  max={ram ? 400 : 200}
                  step={5}
                  value={Math.round((ram ? settings.areaScale : settings.radiusScale) * 100)}
                  onChange={(e) => {
                    edit({
                      ...settings,
                      [ram ? "areaScale" : "radiusScale"]: e.currentTarget.valueAsNumber / 100,
                    });
                  }}
                />
              </label>
              <div className="flight-switches">
                <label className="flight-gravity">
                  <input
                    type="checkbox"
                    checked={settings.gravity}
                    onChange={(e) => {
                      edit({ ...settings, gravity: e.currentTarget.checked });
                    }}
                  />{" "}
                  Gravity
                </label>
                <label className="flight-gravity">
                  <input
                    type="checkbox"
                    checked={settings.freeze}
                    onChange={(e) => {
                      edit({ ...settings, freeze: e.currentTarget.checked });
                    }}
                  />
                  Freeze on hit
                </label>
              </div>
            </>
          )}
          <div className="flight-tools">
            <button
              title="Move closer"
              aria-label="Move closer"
              onClick={() => {
                actions.current?.nudge(1);
              }}
            >
              <Icon name="plus" size={17} />
            </button>
            <button
              title="Move back"
              aria-label="Move back"
              onClick={() => {
                actions.current?.nudge(-1);
              }}
            >
              <span aria-hidden="true">−</span>
            </button>
            <button
              title="Fit model (F)"
              aria-label="Fit flight view"
              onClick={() => {
                actions.current?.fit();
              }}
            >
              <Icon name="reset" size={17} />
            </button>
            {state.loaded && (
              <>
                <button
                  title="Pause or resume (P)"
                  aria-label={state.paused ? "Resume effects" : "Pause effects"}
                  onClick={() => {
                    actions.current?.pause();
                  }}
                >
                  <Icon name={state.paused ? "play" : "pause"} size={17} />
                </button>
                {state.paused && (
                  <button
                    title="Advance one frame"
                    aria-label="Advance one frame"
                    onClick={() => {
                      actions.current?.step();
                    }}
                  >
                    <Icon name="arrow" size={17} />
                  </button>
                )}
                <button className="flight-reset" onClick={reset}>
                  Reset damage
                </button>
              </>
            )}
          </div>
        </div>
        <div className="flight-help">
          {armed && (ram ? "Click to dent · " : "Click to fire · ")}Drag to look · Scroll to fly{" "}
          <span>
            · WASD + Q/E to move · Shift to boost · Alt to slow
            {armed && (ram ? " · Space to ram at center" : " · Space to fire at center")}
          </span>
        </div>
      </div>
    </div>
  );
}
