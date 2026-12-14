import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../ui/Icon";
import type { PreviewPose, RigPlayer } from "./rendering/rig";
import "./motion.css";

/** @param channels - Stable, provider-ordered wire names.
 * @param query - Match camel-case IDs even if the input contains spaces.
 * @returns Visible controls grouped by their first word, without assuming a fixed vocabulary.
 */
function channelGroups(channels: readonly string[], query: string) {
  const words = query.toLowerCase().trim().split(/\s+/u);
  const groups = new Map<string, string[]>();
  for (const id of channels) {
    if (!words.every((word) => id.toLowerCase().includes(word))) continue;
    const prefix = /^([a-z]+)(?=[A-Z._-])/u.exec(id)?.[1] ?? "Other";
    const group = groups.get(prefix) ?? [];
    group.push(id);
    groups.set(prefix, group);
  }
  return Array.from(groups);
}

/** @param props - Active local player, clip length in seconds and manual seek callback.
 * @returns A native accessible slider. During playback only its thumb and time label change.
 */
function Timeline({
  player,
  duration,
  seek,
}: {
  readonly player: RigPlayer;
  readonly duration: number;
  readonly seek: (phase: number) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const time = useRef<HTMLSpanElement>(null);
  useLayoutEffect(
    () =>
      player.watch((phase) => {
        if (input.current) input.current.valueAsNumber = phase * 100;
        if (time.current) time.current.textContent = (phase * duration).toFixed(2);
      }),
    [player, duration],
  );
  return (
    <div className="clip-time">
      <input
        ref={input}
        aria-label="Animation progress"
        type="range"
        min="0"
        max="100"
        step="0.1"
        disabled={!duration}
        // The preview updates this uncontrolled thumb between input events. React's
        // change tracker can suppress a second seek to a previously selected value.
        onInput={(event) => {
          seek(event.currentTarget.valueAsNumber / 100);
        }}
      />
      <span aria-hidden="true">
        <span ref={time} /> / {duration.toFixed(2)}s
      </span>
    </div>
  );
}

/**
 * @param props - Currently displayed build's preview controller and camera actions.
 * @returns Controls for supported capabilities only. No worker, edit history or generation
 * request participates in playing a clip, changing an expression or reframing the camera.
 */
export function RigInspector({
  player,
  camera,
}: {
  readonly player: RigPlayer;
  readonly camera: (view: "front" | "portrait") => void;
}) {
  const { joints, clips, expressions, channels, channelSet, attention } = player.rig;
  const [pose, display] = useState(() => player.pose);
  const [query, search] = useState("");
  const [activeOnly, filter] = useState(false);
  // A new LOD installs a fresh skeleton and restores its own compatible subset of the pose.
  useLayoutEffect(() => {
    display(player.pose);
  }, [player]);
  const { clip, playing, speed, weights } = pose;
  const selected = clips.find((motion) => motion.id === clip);
  const active = channels.filter((channel) => (weights[channel] ?? 0) > 0);
  const groups = channelGroups(activeOnly ? active : channels, query);

  /** @param patch - Only explicitly changed controls. Preserve actual advancing time on expression edits. */
  function apply(patch: Partial<PreviewPose>) {
    player.set(patch);
    display(player.pose);
  }

  return (
    <div className="rig-inspector">
      <div className="pose-actions" role="group" aria-label="Framing">
        <button
          onClick={() => {
            camera("front");
          }}
        >
          <Icon name="expand" size={16} /> Full body
        </button>
        <button
          onClick={() => {
            camera("portrait");
          }}
        >
          <Icon name="portrait" size={17} /> Face close-up
        </button>
      </div>

      {!!clips.length && (
        <section aria-label="Skeletal animation" className="clip-section">
          <h3>
            Motion <span>{joints.length} joints</span>
          </h3>
          <div className="clip-options">
            <select
              aria-label="Animation clip"
              value={clip ?? ""}
              onChange={(event) => {
                const id = event.target.value;
                apply({ clip: id || null, playing: !!id });
              }}
            >
              <option value="">Rest pose</option>
              {clips.map((motion) => (
                <option key={motion.id} value={motion.id}>
                  {motion.label}
                </option>
              ))}
            </select>
            <select
              aria-label="Playback speed"
              value={speed}
              onChange={(event) => {
                apply({ speed: Number(event.target.value) });
              }}
            >
              {[0.25, 0.5, 1, 1.5, 2].map((rate) => (
                <option key={rate} value={rate}>
                  {rate}×
                </option>
              ))}
            </select>
          </div>
          <Timeline
            player={player}
            duration={selected?.duration ?? 0}
            seek={(phase) => {
              apply({ phase, playing: false });
            }}
          />
          <div className="pose-actions">
            <button
              className="play-clip"
              aria-label={playing ? "Pause animation" : "Play animation"}
              onClick={() => {
                apply({ clip: clip ?? clips[0]?.id ?? null, playing: !playing });
              }}
            >
              <Icon name={playing ? "pause" : "play"} size={17} />
              {playing ? "Pause" : "Play"}
            </button>
            <button
              disabled={!selected && speed === 1 && !pose.look}
              onClick={() => {
                apply({ clip: null, speed: 1, playing: false, look: null });
              }}
            >
              <Icon name="reset" size={16} /> Reset pose
            </button>
          </div>
        </section>
      )}

      {attention && (
        <section aria-label="Head orientation" className="clip-section">
          <h3>
            Head direction <span>Local offset</span>
          </h3>
          {(["yaw", "pitch"] as const).map((axis) => {
            const value = pose.look?.[axis] ?? 0;
            const label = axis === "yaw" ? "Head turn" : "Head pitch";
            const degrees = Math.round((180 * value * attention[axis]) / Math.PI);
            const change = (amount: number) => {
              const look = {
                joint: attention.joint,
                yaw: pose.look?.yaw ?? 0,
                pitch: pose.look?.pitch ?? 0,
                [axis]: amount,
              };
              apply({ look: look.yaw || look.pitch ? look : null });
            };
            return (
              <div className="channel-control" key={axis}>
                <label htmlFor={"look-" + axis}>{label}</label>
                <input
                  type="range"
                  id={"look-" + axis}
                  aria-valuetext={String(degrees) + "°"}
                  min="-1"
                  max="1"
                  step="0.01"
                  value={value}
                  onChange={(event) => {
                    change(event.target.valueAsNumber);
                  }}
                />
                <button
                  title={"Reset " + label}
                  aria-label={"Reset " + label}
                  disabled={!value}
                  onClick={() => {
                    change(0);
                  }}
                >
                  {degrees}°
                </button>
              </div>
            );
          })}
        </section>
      )}

      {!!channels.length && (
        <section className="expressions" aria-label="Expression channels">
          <h3>
            Expression{" "}
            <span>
              {channelSet && channelSet + " · "}
              {channels.length} channels
            </span>
          </h3>
          <div className="expression-presets">
            {expressions.map(({ label, values }, i) => (
              <button
                key={i}
                aria-pressed={channels.every((id) => (weights[id] ?? 0) === (values[id] ?? 0))}
                onClick={() => {
                  apply({ weights: values });
                }}
              >
                {label}
              </button>
            ))}
            <button
              aria-label="Reset expression"
              disabled={!active.length}
              onClick={() => {
                apply({ weights: {} });
                filter(false);
              }}
            >
              <Icon name="reset" size={14} /> Neutral
            </button>
          </div>
          <div className="channel-filter">
            <input
              type="search"
              placeholder="Filter channels"
              aria-label="Filter expression channels"
              value={query}
              onChange={(event) => {
                search(event.target.value);
              }}
            />
            <button
              aria-label="Show active channels only"
              aria-pressed={activeOnly}
              onClick={() => {
                filter(!activeOnly);
              }}
            >
              Active {active.length}
            </button>
          </div>
          {groups.map(([name, members]) => (
            <section key={name} className="channel-group">
              <h4>
                {name} <span>{members.length}</span>
              </h4>
              {members.map((id) => {
                const value = weights[id] ?? 0;
                return (
                  <div className="channel-control" key={id}>
                    <label htmlFor={"channel-" + id}>{id}</label>
                    <input
                      type="range"
                      id={"channel-" + id}
                      min="0"
                      max="1"
                      step="0.01"
                      value={value}
                      onChange={(event) => {
                        apply({ weights: { ...weights, [id]: event.target.valueAsNumber } });
                      }}
                    />
                    <button
                      title={"Reset " + id}
                      aria-label={"Reset " + id}
                      disabled={!value}
                      onClick={() => {
                        apply({ weights: { ...weights, [id]: 0 } });
                      }}
                    >
                      {Math.round(100 * value)}%
                    </button>
                  </div>
                );
              })}
            </section>
          ))}
          {!groups.length && <p>No matching channels.</p>}
        </section>
      )}
    </div>
  );
}
