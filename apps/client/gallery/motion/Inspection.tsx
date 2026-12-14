import { useLayoutEffect, useRef, useState } from "react";
import type { MotionVec } from "@scenurgy/asset-sdk";
import { subtree } from "../rendering/isolation";
import { overlay, type Overlays } from "./overlay";
import type { Playback } from "./playback";
import "./inspection.css";

const modes: Readonly<Record<keyof Overlays, string>> = {
  skeleton: "Skeleton",
  targets: "IK targets",
  trajectories: "Trajectories",
  colliders: "Colliders",
  contacts: "Contacts",
  balance: "Mass and support",
};

/** @param props - Current score plus playback and admission callbacks.
 * @returns Independent overlays, per-joint evidence and solver diagnostics.
 * The tiny text readouts follow paused seeks and playback without rerendering
 * the entire editor or rebuilding a WebGL scene every frame. */
export function Inspection({
  active,
  play,
  edit,
  busy,
}: {
  readonly active: Playback;
  readonly play: (on: boolean) => void;
  readonly edit: (make: () => unknown, index: number) => void;
  readonly busy: boolean;
}) {
  const [keys, show] = useState<Overlays>({
    skeleton: false,
    targets: false,
    trajectories: false,
    colliders: false,
    contacts: false,
    balance: false,
  });
  const [isolated, isolate] = useState(false);
  const [index, select] = useState(0);
  const selected = active.rig.joints[index] ? index : 0;
  const limit = active.program.joints?.find((link) => link.joint === selected);
  const readout = useRef<HTMLPreElement>(null);
  const errors = useRef<HTMLSpanElement>(null);
  const position = useRef<HTMLSpanElement>(null);
  const commit = useRef(edit);
  useLayoutEffect(() => {
    commit.current = edit;
  }, [edit]);
  useLayoutEffect(() => {
    if (!isolated) return;
    active.layer.isolate(subtree(active.rig, selected));
    return () => {
      active.layer.isolate();
    };
  }, [active, isolated, selected]);
  useLayoutEffect(() => {
    if (!Object.values(keys).some(Boolean)) return;
    const branch = isolated ? subtree(active.rig, selected) : undefined;
    const { request } = active.draft;
    /** @param id - Live target ID. @param at - New world anchor in metres.
     * Replace the whole target descriptor. Never retain a prop ID or relative
     * flag when changing to world space. Undo restores the previous curve. */
    function pin(id: string, at: MotionVec) {
      const i = request.tracks.findIndex((t) => t.id === id && "target" in t);
      if (i < 0 || busy) return;
      commit.current(
        () => ({
          ...request,
          tracks: request.tracks.map((t, index) =>
            index === i ? { ...t, target: { space: "world", at } } : t,
          ),
        }),
        i,
      );
    }
    return overlay(
      active,
      keys,
      selected,
      branch,
      () => {
        play(false);
      },
      pin,
    );
  }, [active, isolated, keys, selected, play, busy]);
  useLayoutEffect(() => {
    const gaze = new Set(
      active.draft.request.tracks.filter((t) => t.kind === "gaze").map((t) => t.id),
    );
    return active.watch(() => {
      const { positions, diagnostics, targets, events } = active.frame;
      if (position.current)
        position.current.textContent =
          positions[selected]?.map((v) => v.toFixed(3)).join("  ") ?? "—";
      if (errors.current)
        errors.current.textContent = diagnostics.length
          ? String(diagnostics.length) + " notes"
          : "";
      if (!readout.current) return;
      const lines = [
        "Sample + pose  " + active.cost.toFixed(2) + " ms",
        "Last RAF gap   " + (active.interval ? (1000 * active.interval).toFixed(1) + " ms" : "—"),
        "Events passed  " + (events.join(", ") || "—"),
        "Contacts       " + String(targets.filter((t) => t.contact).length),
      ];
      for (const t of targets) {
        lines.push(
          t.id +
            " · " +
            t.joint +
            "  " +
            (gaze.has(t.id)
              ? ((t.error * 180) / Math.PI).toFixed(2) + "°"
              : (t.error * 1000).toFixed(2) + " mm"),
        );
      }
      if (!diagnostics.length) lines.push("No solver issues at this cursor.");
      for (const d of diagnostics)
        lines.push([d.code, d.track, d.message].filter(Boolean).join(" · "));
      readout.current.textContent = lines.join("\n");
    });
  }, [active, selected]);
  return (
    <>
      <details className="motion-section">
        <summary>Body and targets</summary>
        <div className="motion-fields">
          <label>
            Body joint
            <select
              aria-label="Body joint"
              value={selected}
              onChange={(e) => {
                select(Number(e.target.value));
                show({ ...keys, skeleton: true });
              }}
            >
              {active.rig.joints.map((j, i) => (
                <option key={j.id} value={i}>
                  {j.id}
                </option>
              ))}
            </select>
          </label>
          <button
            aria-pressed={isolated}
            onClick={() => {
              isolate(!isolated);
            }}
          >
            Isolate joint and descendants
          </button>
          <div className="joint-evidence">
            <div>World XYZ · metres</div>
            <span ref={position} />
            <div>Local limits · degrees</div>
            {limit ? (
              <div className="joint-limits">
                {(["X", "Y", "Z"] as const).map((axis, i) => (
                  <span key={axis}>
                    {axis} {Math.round(((limit.min[i] ?? 0) * 180) / Math.PI)}° …{" "}
                    {Math.round(((limit.max[i] ?? 0) * 180) / Math.PI)}°
                  </span>
                ))}
              </div>
            ) : (
              "Unavailable"
            )}
          </div>
          <div className="pose-actions">
            {(Object.keys(modes) as (keyof Overlays)[]).map((k) => (
              <button
                key={k}
                aria-pressed={keys[k]}
                onClick={() => {
                  show({ ...keys, [k]: !keys[k] });
                }}
              >
                {modes[k]}
              </button>
            ))}
          </div>
          {keys.targets && (
            <p>
              Drag a blue ring or nudge with arrow keys to replace a reach or gaze path with a world
              pin. Shift + ↑/↓ adjusts depth. Undo restores the path.
            </p>
          )}
          {keys.trajectories && <p>Gold marks the joint path. Blue lines trace target samples.</p>}
          {keys.colliders && (
            <p>Violet shows link radii and prop bounds. Solid prop bounds appear in pink.</p>
          )}
          {keys.balance && (
            <p>Green shows the mass estimate, its vertical projection and support hull.</p>
          )}
        </div>
      </details>
      <details className="motion-section">
        <summary>
          Solver diagnostics <span className="motion-notes" ref={errors} />
        </summary>
        <pre aria-label="Motion diagnostics" ref={readout} />
        <p>
          CPU sampling and pose upload exclude rendering. Frame interval is the last foreground
          playback tick.
        </p>
      </details>
    </>
  );
}
