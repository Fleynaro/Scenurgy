import { useEffect, useRef, useState } from "react";
import { isViewingQuality } from "../gallery/rendering/quality";
import { DriveLighting } from "./DriveLighting";
import { checkedLighting, sameLighting } from "./drive/lighting";
import { distances, times, resolutionModes, type DriveGraphicsControls } from "./drive/graphics";

/** Each pause edits a draft. Only Apply can stage a page; Continue and
 * Escape keep the last admitted settings. The viewport stays mounted. */
export function DrivePause({
  handle,
  resume,
  busy,
  setBusy,
}: {
  handle: DriveGraphicsControls;
  resume: () => void;
  busy: boolean;
  setBusy: (value: boolean) => void;
}) {
  const [draft, edit] = useState(() => handle.getGraphics());
  const [status, progress] = useState("");
  const [error, fail] = useState("");
  const play = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    play.current?.focus({ preventScroll: true });
  }, []);
  const active = handle.getGraphics();
  const rebuild = active.lod !== draft.lod || active.horizon !== draft.horizon || active.hour !== draft.hour;
  const changed =
    rebuild || active.materials !== draft.materials || active.resolution !== draft.resolution || !sameLighting(checkedLighting(active.lighting), checkedLighting(draft.lighting));
  async function apply() {
    if (busy || !changed) return;
    setBusy(true);
    fail("");
    progress("Applying graphics…");
    try {
      await handle.setGraphics(draft, progress);
      progress("Graphics applied.");
    } catch (cause) {
      progress("");
      fail(cause instanceof Error ? cause.message : "Could not update graphics.");
    } finally {
      setBusy(false);
    }
  }
  function revise(next: typeof draft) {
    edit(next);
    progress("");
    fail("");
  }
  return (
    <section className="drive-note drive-pause" aria-labelledby="paused-heading">
      <h2 id="paused-heading">Paused</h2>
      <div className="drive-options">
      <fieldset disabled={busy}>
        <legend>World and resolution</legend>
        <label>Draw distance
          <select value={draft.horizon ?? 3} onChange={(e) => {
            const horizon = distances.find((value) => String(value) === e.currentTarget.value);
            if (horizon !== undefined) revise({ ...draft, horizon });
          }}>
            <option value={0}>Local · best performance</option>
            <option value={3}>Far · recommended</option>
            <option value={5}>Extended</option>
          </select>
        </label>
        <label>Time of day
          <select value={times.some(({hour}) => hour === draft.hour) ? String(draft.hour) : "world"} onChange={(e) => {
            const time = times.find(({hour}) => String(hour) === e.currentTarget.value);
            if (time) revise({ ...draft, hour: time.hour });
          }}>
            {!times.some(({hour}) => hour === draft.hour) && <option value="world" disabled>Current world time</option>}
            {times.map((time) => <option key={time.hour} value={time.hour}>{time.label}</option>)}
          </select>
        </label>
        <label>
          World detail
          <select
            value={draft.lod}
            onChange={(e) => {
              const lod = Number(e.currentTarget.value);
              if (lod === 0 || lod === 1 || lod === 2) revise({ ...draft, lod });
            }}
          >
            <option value={2}>Far · Fastest</option>
            <option value={1}>Medium</option>
            <option value={0}>Near · Medium ring</option>
          </select>
        </label>
        <label>
          World materials
          <select
            value={draft.materials}
            onChange={(e) => {
              const materials = e.currentTarget.value;
              if (isViewingQuality(materials)) revise({ ...draft, materials });
            }}
          >
            <option value="eco">Eco</option>
            <option value="standard">Standard</option>
            <option value="hd">HD</option>
            <option value="ultra">Ultra HD</option>
          </select>
        </label>
        <label>
          Render scale
          <select
            value={draft.resolution}
            onChange={(e) => {
              const resolution = resolutionModes.find((mode) => mode === e.currentTarget.value);
              if (resolution) revise({ ...draft, resolution });
            }}
          >
            {resolutionModes.map((mode) => (
              <option key={mode} value={mode}>
                {mode === "auto" ? "Auto · Adaptive" : mode + "%"}
              </option>
            ))}
          </select>
        </label>
      </fieldset>
      <DriveLighting value={draft.lighting} onChange={(lighting) => { revise({ ...draft, lighting }); }} disabled={busy} />
      </div>
      <p>
        HD adds depth to supported windows. Ultra HD adds a second layer. Both cost more GPU time.
      </p>
      <p role="status">
        {status ||
          (rebuild
            ? "Changing detail reloads the neighbourhood, not the car."
            : "Auto reduces resolution when frames slow down.")}
      </p>
      {error && <p role="alert">{error}</p>}
      <div>
        <button disabled={!changed || busy} onClick={() => void apply()}>
          Apply graphics
        </button>
        <button className="game-go" ref={play} disabled={busy} onClick={resume}>
          Continue driving
        </button>
      </div>
    </section>
  );
}
