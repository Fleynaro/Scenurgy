import { endpointNames } from "./selected-target";
import { useMemo, useState, useSyncExternalStore } from "react";
import { mechanismAddressKey } from "@scenurgy/asset-sdk/mechanisms";
import type { InteractionPlayer } from "./player";
import "./style.css";

const percent = (fraction: number) => `${String(Math.round(fraction * 1000) / 10)}%`;

/** @param props - One viewer-owned instance. Selection here is local to this
 * panel and never resets this or another occurrence's actuation.
 * @returns Live playback commands, NOT another editor for the build recipe. */
export function InteractionPanel({
  player,
  compact = false,
}: {
  readonly player: InteractionPlayer;
  readonly compact?: boolean;
}) {
  const [key, select] = useState("");
  const controls = player.controls;
  // An advancing slider must not rebuild a large selector at 60 Hz.
  const options = useMemo(
    () =>
      controls.map((c) => (
        <option key={mechanismAddressKey(c)} value={mechanismAddressKey(c)}>
          {[...(c.path ?? []), c.label].join(" / ")}
        </option>
      )),
    [controls],
  );
  const control = useMemo(
    () => controls.find((c) => mechanismAddressKey(c) === key) ?? controls[0],
    [controls, key],
  );
  useSyncExternalStore(player.subscribe, player.revision);
  if (!control) return null;
  const { current, target, moving } = player.read(control);
  const { stops } = control;
  const [low, high] = endpointNames(control);
  const destination = stops?.find((stop) => stop.value === target);
  const initial = stops?.find((stop) => stop.value === control.initial);
  // A stopped stroke can lie between two named destinations. Keep that
  // reading visible without inventing a new commandable landing.
  const halt = (
    <button
      disabled={!moving}
      onClick={() => {
        player.target(control);
      }}
    >
      Stop
    </button>
  );
  return (
    <section className="interaction-panel" aria-label="Live controls">
      {!compact && <p>Operate this model. Regenerating creates a new instance.</p>}
      {controls.length > 1 && (
        <label>
          Control
          <select
            aria-label="Control"
            value={mechanismAddressKey(control)}
            onChange={(event) => {
              select(event.currentTarget.value);
            }}
          >
            {options}
          </select>
        </label>
      )}
      <div
        className="interaction-card"
        data-moving={moving}
        data-control={control.id}
        data-path={control.path?.join("/")}
      >
        <div className="interaction-reading">
          <strong>{control.label}</strong>
          <output aria-label="Current position" data-current={current}>
            {percent(current)}
          </output>
        </div>
        {control.path?.length ? <small>{control.path.join(" / ")}</small> : null}
        {"pulse" in control ? (
          <button
            disabled={moving}
            onClick={() => {
              player.target(control, 1);
            }}
          >
            Preview · {control.label}
          </button>
        ) : stops ? (
          <>
            <label className="interaction-target">
              Destination
              <select
                aria-label="Destination"
                value={destination?.id ?? ""}
                onChange={(event) => {
                  const next = stops.find((stop) => stop.id === event.currentTarget.value);
                  if (next) player.target(control, next.value);
                }}
              >
                {!destination && (
                  <option value="" disabled>
                    Stopped · {percent(target)}
                  </option>
                )}
                {stops.map((stop) => (
                  <option key={stop.id} value={stop.id}>
                    {stop.label}
                  </option>
                ))}
              </select>
            </label>
            {halt}
          </>
        ) : (
          <>
            <label className="interaction-target">
              <span>
                Target <b>{percent(target)}</b>
              </span>
              <input
                aria-label="Target position"
                type="range"
                min="0"
                max="100"
                step="any"
                value={target * 100}
                aria-valuetext={percent(target)}
                onChange={(event) => {
                  player.target(control, event.currentTarget.valueAsNumber / 100);
                }}
              />
            </label>
            <div className="interaction-actions">
              <button
                disabled={target === 0}
                onClick={() => {
                  player.target(control, 0);
                }}
              >
                {low}
              </button>
              {halt}
              <button
                disabled={target === 1}
                onClick={() => {
                  player.target(control, 1);
                }}
              >
                {high}
              </button>
            </div>
          </>
        )}
        <button
          className="interaction-home"
          disabled={target === control.initial}
          onClick={() => {
            player.target(control, control.initial);
          }}
        >
          Initial · {initial?.label ?? percent(control.initial)}
        </button>
      </div>
    </section>
  );
}

/** @param props - Same actuator clock as the inspector. While the damage worker
 * owns a surface snapshot no movement can be sent to the intact projection. */
export function FlightControls({
  player,
  locked,
}: {
  readonly player: InteractionPlayer;
  readonly locked: boolean;
}) {
  const [open, show] = useState(false);
  return (
    <>
      <button
        className="flight-enable"
        aria-expanded={open}
        onClick={() => {
          show(!open);
        }}
      >
        Interact
      </button>
      {open && (
        <div className="flight-interaction">
          {locked ? (
            <p>
              Controls are locked to the damage snapshot. Exit flight or reset while damage is off
              to use them again.
            </p>
          ) : (
            <InteractionPanel compact player={player} />
          )}
        </div>
      )}
    </>
  );
}
