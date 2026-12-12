import { useEffect, useState } from "react";
import { cloudTypes, skyRanges } from "@scenurgy/atmosphere-pack";
import type { Atmosphere } from "@scenurgy/atmosphere-pack";
import type { SkyControls } from "../rendering/atmosphere/controls";
import "./sky-panel.css";

/** @param hour - Local solar hour; never converted through the user's timezone.
 * @returns Fixed-width 24-hour wall-clock display. */
function clock(hour: number): string {
  const minutes = Math.floor(hour * 60 + 1e-6);
  return (
    String(Math.floor(minutes / 60) % 24).padStart(2, "0") +
    ":" +
    String(minutes % 60).padStart(2, "0")
  );
}

/** @param props - Controls of the currently owned view, plus focus return.
 * @returns A camera-local inspector. It does not issue a World request, write
 * a persistent weather event, or mount a second canvas in free flight. */
export default function SkyPanel({
  sky,
  resume,
}: {
  readonly sky: SkyControls;
  readonly resume: () => void;
}) {
  const [open, toggle] = useState(false);
  const [profile, refresh] = useState(() => sky.settings);
  useEffect(() => {
    refresh(sky.settings);
    if (!open) return;
    // Read the actual lease, never integrate a second UI clock. Closed controls
    // need no interval at all, and a paused scene should not trigger renders.
    const timer = window.setInterval(() => {
      const next = sky.settings;
      refresh((old) => (old.hour === next.hour ? old : next));
    }, 300);
    return () => {
      window.clearInterval(timer);
    };
  }, [sky, open]);

  /** @param change - A single editing gesture; resetting the entire lease is separate. */
  function change(change: Partial<Atmosphere>): void {
    sky.edit(change);
    refresh(sky.settings);
  }
  /** @param key - Numeric domain from the pack, not an independently copied range.
   * @param label - Accessible name. @param unit - Visible physical unit.
   * @returns One controlled slider; display logarithmic distance domains uniformly. */
  function slider(key: keyof typeof skyRanges, label: string, unit = "") {
    const [lo, hi] = skyRanges[key];
    const n = profile[key];
    const distance = key === "visibility" || key === "cloudScale" || key === "cloudBase";
    // One minute per time stop. Other ranges use engineering units and sufficiently
    // small increments for an ordinary touch slider; the public API stays continuous.
    const step = key === "hour" ? 1 / 60 : hi > 20 ? 1 : 0.01;
    const format = key === "hour" ? clock(n) : String(Number(n.toFixed(step >= 1 ? 0 : 2))) + unit;
    return (
      <label className="sky-range">
        <span>{label}</span>
        <b>{format}</b>
        <input
          type="range"
          aria-label={label}
          aria-valuetext={format}
          min={distance ? 0 : lo}
          max={distance ? 1000 : hi}
          step={distance ? 1 : step}
          value={distance ? Math.round((1000 * Math.log(n / lo)) / Math.log(hi / lo)) : n}
          onChange={(event) => {
            const raw = event.currentTarget.valueAsNumber;
            const value = distance ? Math.round(lo * (hi / lo) ** (raw / 1000)) : raw;
            // Scrubbing explicitly selects a still. Do not let the next frame
            // fight a user trying to release a slider at the desired lighting.
            if (key === "hour") change({ hour: value, daySeconds: 0 });
            else change({ [key]: value });
          }}
        />
      </label>
    );
  }

  return (
    <aside className="sky-panel flight-glass" aria-label="Sky and atmosphere">
      <button
        aria-expanded={open}
        type="button"
        className="sky-toggle"
        aria-label="Sky settings"
        onClick={() => {
          toggle(!open);
          if (open) resume();
        }}
      >
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.65"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4.5" />
          <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2.2 2.2m11.6 11.6L20 20M20 4l-2.2 2.2M6.2 17.8 4 20" />
        </svg>
        Sky{open ? " · " + clock(profile.hour) : ""}
      </button>
      {open && (
        <div className="sky-editor">
          {slider("hour", "Solar time")}
          <label>
            Day length
            <select
              aria-label="Day length"
              value={profile.daySeconds}
              onChange={(e) => {
                change({ daySeconds: Number(e.currentTarget.value) });
              }}
            >
              <option value={0}>Paused</option>
              <option value={60}>1 minute</option>
              <option value={300}>5 minutes</option>
              <option value={1800}>30 minutes</option>
              <option value={7200}>2 hours</option>
              <option value={86400}>24 hours</option>
            </select>
          </label>
          <label>
            Clouds
            <select
              aria-label="Clouds"
              value={profile.clouds}
              onChange={(e) => {
                const clouds = cloudTypes.find((kind) => kind === e.currentTarget.value);
                if (clouds) change({ clouds });
              }}
            >
              {cloudTypes.map((kind) => (
                <option key={kind} value={kind}>
                  {kind}
                </option>
              ))}
            </select>
          </label>
          {slider("cover", "Cloud cover")}
          {slider("visibility", "Visibility", " m")}
          <details>
            <summary>Light and mist</summary>
            {slider("cloudResponse", "Passing cloud shade")}
            {slider("haze", "Haze")}
            {slider("rayleigh", "Molecular scattering")}
            {slider("exposure", "Exposure", "×")}
          </details>
          <details>
            <summary>Cloud motion</summary>
            {slider("cloudBase", "Cloud base", " m")}
            {slider("cloudScale", "Cloud scale", " m")}
            {slider("wind", "Wind", " m/s")}
            {slider("bearing", "Wind bearing", "°")}
          </details>
          <details>
            <summary>Sun, moon and stars</summary>
            {slider("latitude", "Latitude", "°")}
            {slider("declination", "Solar declination", "°")}
            {slider("north", "North bearing", "°")}
            {slider("sunDiameter", "Sun diameter", "°")}
            {slider("moonDiameter", "Moon diameter", "°")}
            {slider("phase", "Moon phase", " turns")}
            {slider("stars", "Star brightness", "×")}
          </details>
          <footer>
            <button
              type="button"
              onClick={() => {
                sky.reset();
                refresh(sky.settings);
              }}
            >
              Reset sky
            </button>
            <span>View only · LOD {sky.level}</span>
          </footer>
        </div>
      )}
    </aside>
  );
}
