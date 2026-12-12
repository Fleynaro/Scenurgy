import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../ui/Icon";
import { Timeline } from "./Timeline";
import type { Playback } from "./playback";

/** @param props - One projection with an external play toggle shared by capture and scrubbing.
 * @returns A transport that updates the seek thumb without rerendering inspector sections. */
export function Transport({
  active,
  playing,
  play,
  fail,
  busy,
  selected,
  select,
}: {
  readonly active: Playback;
  readonly playing: boolean;
  readonly play: (value: boolean) => void;
  readonly fail: (message: string) => void;
  readonly busy: boolean;
  readonly selected: number;
  readonly select: (index: number) => void;
}) {
  const [rate, speed] = useState(1);
  const [loop, repeat] = useState(true);
  const time = useRef<HTMLOutputElement>(null);
  const thumb = useRef<HTMLInputElement>(null);
  const duration = active.draft.request.duration;
  useLayoutEffect(
    () =>
      active.watch(() => {
        const value = active.frame.time;
        if (time.current)
          time.current.value = value.toFixed(3) + " / " + duration.toFixed(2) + " s";
        if (thumb.current) thumb.current.valueAsNumber = value;
      }),
    [active, duration],
  );
  useLayoutEffect(() => {
    if (!playing || busy) return;
    return active.play(rate, loop, (message) => {
      play(false);
      if (message) fail(message);
    });
  }, [active, playing, rate, loop, play, fail, busy]);
  /** @param at - Absolute seconds. Manual seek pauses, preserving the exact final sample. */
  function seek(at: number) {
    play(false);
    active.seek(at);
  }
  return (
    <fieldset disabled={busy} className="transport">
      <div className="transport-actions">
        <button
          aria-label={playing ? "Pause motion" : "Play motion"}
          className="primary-motion"
          onClick={() => {
            if (!playing && active.frame.time >= duration) active.seek(0);
            play(!playing);
          }}
        >
          <Icon name={playing ? "pause" : "play"} size={17} />
        </button>
        <button
          aria-label="Stop motion"
          title="Stop and rewind"
          onClick={() => {
            seek(0);
          }}
        >
          ■
        </button>
        <button
          aria-label="Rewind one second"
          onClick={() => {
            seek(active.frame.time - 1);
          }}
        >
          −1s
        </button>
        <button
          aria-label="Previous frame"
          title="Back one frame at 30 fps"
          onClick={() => {
            seek(active.frame.time - 1 / 30);
          }}
        >
          ‹
        </button>
        <output ref={time} />
        <button
          aria-label="Next frame"
          title="Advance one frame at 30 fps"
          onClick={() => {
            seek(active.frame.time + 1 / 30);
          }}
        >
          ›
        </button>
        <button
          aria-label="Forward one second"
          onClick={() => {
            seek(active.frame.time + 1);
          }}
        >
          +1s
        </button>
        <select
          aria-label="Motion speed"
          value={rate}
          onChange={(e) => {
            speed(Number(e.target.value));
          }}
        >
          {[0.1, 0.25, 0.5, 1, 1.5, 2, 4].map((n) => (
            <option key={n} value={n}>
              {n}×
            </option>
          ))}
        </select>
        <button
          aria-pressed={loop}
          onClick={() => {
            repeat(!loop);
          }}
        >
          Loop
        </button>
      </div>
      <input
        ref={thumb}
        type="range"
        aria-label="Motion timeline"
        min="0"
        max={duration}
        step="any"
        onInput={(e) => {
          seek(e.currentTarget.valueAsNumber);
        }}
      />
      <Timeline active={active} selected={selected} select={select} seek={seek} />
    </fieldset>
  );
}
