import { useLayoutEffect, useRef, useState } from "react";
import type { PointerEvent } from "react";
import type { MotionTrack } from "@scenurgy/asset-sdk";
import type { Playback } from "./playback";
import "./timeline.css";

/** @param track - Provider-admitted timed primitive.
 * @returns A presentation lane based on capability. Names and preset IDs are immaterial. */
function group(track: MotionTrack) {
  if (track.kind === "reach" && track.contact) return "Contact";
  if (track.kind === "face" || track.kind === "speech" || track.kind === "gaze") return "Face";
  return "Body";
}

/** @param props - Active score, exact absolute seek and selection callbacks.
 * @returns Stacked windows, optional held tails and cue markers. Time labels and bar
 * positions share one horizontally scrollable scale. Each simultaneous layer has
 * a separate row so even complete overlaps remain distinguishable. */
export function Timeline({
  active,
  seek,
  selected,
  select,
}: {
  readonly active: Playback;
  readonly seek: (seconds: number) => void;
  readonly selected: number;
  readonly select: (index: number) => void;
}) {
  const [zoom, scale] = useState(1);
  const [collapsed, fold] = useState(
    () => window.matchMedia("(max-width:810px), (max-height:580px)").matches,
  );
  const rail = useRef<HTMLDivElement>(null);
  const view = useRef<HTMLDivElement>(null);
  const { duration, events, tracks } = active.draft.request;
  const positions = active.program.intervals;
  const contacts = new Map<string, number[]>();
  for (const frame of active.survey)
    for (const target of frame.targets) {
      if (!target.contact) continue;
      const times = contacts.get(target.joint) ?? [];
      if (times.at(-1) === frame.time) continue;
      times.push(frame.time);
      contacts.set(target.joint, times);
    }
  const fraction = (s: number) => String((100 * s) / duration) + "%";
  useLayoutEffect(
    () =>
      active.watch(() => {
        const x = active.frame.time / duration;
        rail.current?.style.setProperty("--cursor", String(x * 100) + "%");
        const scroll = view.current;
        if (scroll && zoom > 1) {
          const offset = scroll.scrollWidth * x;
          if (offset < scroll.scrollLeft || offset > scroll.scrollLeft + scroll.clientWidth)
            scroll.scrollLeft = offset - scroll.clientWidth * 0.5;
        }
      }),
    [active, zoom, collapsed, duration],
  );
  /** @param e - Pointer in CSS pixels. Capture a drag even beyond the viewport. */
  function locate(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    seek(((e.clientX - rect.left) / rect.width) * duration);
  }
  return (
    <section className="timeline" aria-label="Motion tracks">
      <div className="timeline-tools">
        <button
          aria-expanded={!collapsed}
          onClick={() => {
            fold(!collapsed);
          }}
        >
          Tracks · {tracks.length} {collapsed ? "▾" : "▴"}
        </button>
        <span>Body</span>
        <span>Face</span>
        <span>Contact</span>
        <span>Event</span>
        <button
          aria-label="Zoom timeline out"
          disabled={zoom === 1}
          onClick={() => {
            scale(zoom / 2);
          }}
        >
          −
        </button>
        <small>{zoom}×</small>
        <button
          aria-label="Zoom timeline in"
          disabled={zoom === 8}
          onClick={() => {
            scale(zoom * 2);
            fold(false);
          }}
        >
          +
        </button>
      </div>
      {!collapsed && (
        <div className="timeline-window" ref={view}>
          <div
            className="time-rail"
            ref={rail}
            style={{ width: String(zoom * 100) + "%" }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const target = e.target;
              if (target instanceof Element) {
                const index = target.closest<HTMLElement>("[data-track]")?.dataset.track;
                if (index !== undefined) select(Number(index));
              }
              e.currentTarget.setPointerCapture(e.pointerId);
              locate(e);
            }}
            onPointerMove={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) locate(e);
            }}
          >
            <div className="time-labels">
              {Array.from({ length: 4 * zoom + 1 }, (_, i) => (
                <span key={i}>{((i * duration) / (4 * zoom)).toFixed(2)}</span>
              ))}
            </div>
            {[...contacts].map(([joint, times]) => (
              <div className="timeline-lane contact-survey" data-kind="Contact" key={joint}>
                {joint} · contact samples
                {times.map((t) => (
                  <b
                    key={t}
                    style={{ left: fraction(t) }}
                    title={joint + " · " + t.toFixed(2) + " s"}
                  />
                ))}
              </div>
            ))}
            {positions?.map(({ track, start, duration: length }) => {
              const index = tracks.findIndex((t) => track.id === t.id);
              return (
                <div className="timeline-lane" data-kind={group(track)} key={track.id}>
                  {track.hold && <i style={{ left: fraction(start + length) }} />}
                  <button
                    data-track={index}
                    aria-pressed={index === selected}
                    style={{ left: fraction(start), width: fraction(length) }}
                    onClick={(e) => {
                      if (!e.detail) {
                        select(index);
                        seek(start);
                      }
                    }}
                    title={
                      track.id +
                      " · " +
                      track.kind +
                      " · " +
                      start.toFixed(2) +
                      "–" +
                      (start + length).toFixed(2) +
                      " s"
                    }
                  >
                    {track.kind} · {track.id}
                    {track.kind === "speech" &&
                      Array.from(
                        { length: Math.min(128, (track.repeat ?? 1) * track.cues.length) },
                        (_, i) => {
                          const cue = track.cues[i % track.cues.length];
                          if (!cue) return null;
                          const offset =
                            cue.time +
                            (Math.floor(i / track.cues.length) * length) / (track.repeat ?? 1);
                          return (
                            <b
                              key={i}
                              title={cue.viseme}
                              style={{ left: String((100 * offset) / length) + "%" }}
                            />
                          );
                        },
                      )}
                  </button>
                </div>
              );
            })}
            {events?.map((e) => (
              <button
                key={e.id}
                className="time-event"
                style={{ left: fraction(e.time) }}
                onClick={() => {
                  seek(e.time);
                }}
                onPointerDown={(event) => {
                  event.stopPropagation();
                }}
                title={e.id}
                aria-label={"Marker " + e.id}
              />
            ))}
            <div className="time-playhead" />
          </div>
        </div>
      )}
    </section>
  );
}
