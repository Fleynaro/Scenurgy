import { useState } from "react";
import type { MotionRequest, MotionTrack } from "@scenurgy/asset-sdk";
import { Fields } from "./Fields";
import type { Playback } from "./playback";
import { combine, duplicate } from "./composition";

/** Only the edited field is materialized. Preserve omitted timing and provider
 * defaults even when the user edits a different value in the same group. */
const timing = {
  start: 0,
  duration: 0,
  repeat: 1,
  weight: 1,
  priority: 0,
  fadeIn: 0,
  fadeOut: 0,
  hold: false,
  hard: false,
};

/** @param props - Current projection, selected track, transaction and selection callbacks.
 * @returns Composition and parameter editors. Each edit candidate goes through
 * the same validation as JSON, including nested props and partner tracks. */
export function Composition({
  active,
  index,
  edit,
  select,
}: {
  readonly active: Playback;
  readonly index: number;
  readonly select: (i: number) => void;
  readonly edit: (make: () => unknown, index: number) => void;
}) {
  const { provider, request } = active.draft;
  const { tracks, events, props, roles } = request;
  const [extra, choose] = useState("");
  const addition = provider.presets.find((p) => p.id === extra) ?? provider.presets[0];
  const current = tracks[index];
  const interval = active.program.intervals?.find((w) => w.track.id === current?.id);
  /** @param at - Offset in seconds. Let the provider resolve incoming sync windows. */
  function insert(at: number) {
    if (!addition) return;
    edit(() => {
      const next = provider.decode(addition.request);
      return combine(request, active.program, next, provider.compile(active.rig, next), at);
    }, tracks.length);
  }
  /** @param change - A partial candidate. Never mutate the running program. */
  function patch(change: unknown) {
    edit(
      () => ({
        ...request,
        tracks: tracks.map((t, i) => (i === index ? { ...t, ...(change as object) } : t)),
      }),
      index,
    );
  }
  const details = Object.fromEntries(
    Object.entries(current ?? {}).filter(([key]) => !Object.hasOwn(timing, key) && key !== "kind"),
  );
  const values = {
    ...timing,
    duration: interval?.duration ?? request.duration - (current?.start ?? 0),
  };
  return (
    <>
      <details className="motion-section">
        <summary>Compose movements</summary>
        <div className="motion-fields">
          <Fields
            value={{ duration: request.duration, seed: request.seed }}
            update={(v) => {
              edit(() => ({ ...request, ...(v as object) }), index);
            }}
          />
          {addition && (
            <>
              <label>
                Combine with
                <select
                  aria-label="Combine with"
                  value={addition.id}
                  onChange={(e) => {
                    choose(e.target.value);
                  }}
                >
                  {provider.presets.map((p) => (
                    <option value={p.id} key={p.id}>
                      {p.category} · {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <div className="pose-actions">
                <button
                  onClick={() => {
                    insert(active.frame.time);
                  }}
                >
                  Layer at cursor
                </button>
                <button
                  onClick={() => {
                    insert(request.duration);
                  }}
                >
                  Append
                </button>
              </div>
            </>
          )}
          <button
            onClick={() => {
              edit(() => addStyle(request), tracks.length);
            }}
          >
            Add style layer
          </button>
          <p>
            All layers share the seed. Edit time in seconds and angles in radians. Enter commits a
            field, Escape cancels.
          </p>
          {props?.length ? (
            <Fields
              name="Objects and partners"
              value={props}
              update={(v) => {
                edit(() => ({ ...request, props: v }), index);
              }}
            />
          ) : null}
          {events?.length ? (
            <Fields
              name="Event markers"
              value={events}
              update={(v) => {
                edit(() => ({ ...request, events: v }), index);
              }}
            />
          ) : null}
          {roles && Object.keys(roles).length > 0 && (
            <Fields
              name="Joint roles"
              value={roles}
              update={(v) => {
                edit(() => ({ ...request, roles: v }), index);
              }}
            />
          )}
        </div>
      </details>
      {current && (
        <details className="motion-section">
          <summary>
            Track parameters <small>{current.kind}</small>
          </summary>
          <div className="motion-fields">
            <label>
              Active track
              <select
                aria-label="Active track"
                value={index}
                onChange={(e) => {
                  select(Number(e.target.value));
                }}
              >
                {tracks.map((t, i) => (
                  <option key={t.id} value={i}>
                    {t.kind} · {t.id}
                  </option>
                ))}
              </select>
            </label>
            <div className="pose-actions">
              <button
                onClick={() => {
                  edit(() => duplicate(request, index), tracks.length);
                }}
              >
                Duplicate
              </button>
              <button
                onClick={() => {
                  edit(
                    () => ({ ...request, tracks: tracks.filter((_, i) => i !== index) }),
                    Math.max(0, index - 1),
                  );
                }}
              >
                Remove
              </button>
            </div>
            <details className="motion-group">
              <summary>Timing and blend</summary>
              <div className="motion-fields">
                {(Object.keys(values) as (keyof typeof timing)[]).map((k) => (
                  <Fields key={k} value={{ [k]: current[k] ?? values[k] }} update={patch} />
                ))}
              </div>
            </details>
            <Fields key={current.id} value={details} update={patch} />
          </div>
        </details>
      )}
    </>
  );
}

/** @param request - Score to augment. @returns An editable expressive overlay
 * with an ID outside the existing track, event and prop namespaces. */
function addStyle(request: MotionRequest): MotionRequest {
  const names = new Set(
    [...request.tracks, ...(request.events ?? []), ...(request.props ?? [])].map((v) => v.id),
  );
  let i = 1;
  while (names.has("style" + String(i))) i++;
  const style: MotionTrack = {
    kind: "style",
    id: "style" + String(i),
    energy: 0.5,
    fatigue: 0,
    confidence: 0.5,
    tension: 0,
    asymmetry: 0,
    expressiveness: 0.5,
    variation: 0.3,
  };
  return { ...request, tracks: [...request.tracks, style] };
}
