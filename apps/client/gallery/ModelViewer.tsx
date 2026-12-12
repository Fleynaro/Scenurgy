import { lazy, Suspense, useRef, useState, useLayoutEffect, useEffect } from "react";
import type { GalleryValues } from "@scenurgy/asset-sdk";
import { Icon } from "../ui/Icon";
import type { Card } from "./catalog";
import { checkedValues, packName, readSettings } from "./catalog";
import { Details } from "./Details";
import { ModelPrompt } from "./ModelPrompt";
import type { Output } from "./jobs";
import { Parameters, DraftTools, variation } from "./Parameters";
import type { GallerySession } from "./session";
import { RigInspector } from "./RigInspector";
import type { RigPlayer } from "./rendering/rig";
import { createViewer } from "./rendering";
import type { CameraView, Viewer, ViewOptions } from "./rendering";
import "./viewer.css";

import type { Draft } from "./motion/playback";
const MotionEditor = lazy(() => import("./motion/Editor"));

const lighting: readonly ViewOptions["light"][] = ["studio", "day", "dusk", "night"];
const cameras: readonly CameraView[] = [
  "perspective",
  "front",
  "back",
  "left",
  "right",
  "top",
  "bottom",
];
const defaultView: ViewOptions = {
  light: "studio",
  grid: true,
  rotate: false,
  wireframe: false,
  isolate: false,
  intensity: 1,
};
type Displayed = Extract<Output, { kind: "build" }> & {
  values: GalleryValues;
  player: RigPlayer | undefined;
};
type Edit = { values: GalleryValues; before: GalleryValues[]; after: GalleryValues[] };
const titleCase = (text: string) => text.slice(0, 1).toUpperCase() + text.slice(1);
function save(blob: Blob, name: string) {
  const link = document.createElement("a"),
    url = URL.createObjectURL(blob);
  link.download = name;
  link.href = url;
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

/** @param props - A single installed builder and its current route session.
 * @returns A retained Babylon stage. Parameter changes replace geometry, not the canvas.
 * Displayed values and draft values differ while editing, on errors and during generation. */
export default function ModelViewer({
  item,
  initialPreset,
  motion,
  session,
  favorite,
  star,
}: {
  readonly item: Card;
  readonly initialPreset: number | null;
  readonly motion: boolean;
  readonly session: GallerySession;
  readonly favorite: boolean;
  readonly star: () => void;
}) {
  const first = item.presets[initialPreset ?? 0]?.values ?? {};
  const [edit, setEdit] = useState<Edit>({ values: first, before: [], after: [] });
  const [inputRevision, markInput] = useState(0);
  const [target, submit] = useState({ values: first });
  const [auto, setAuto] = useState(!item.heavy);
  const [displayed, display] = useState<Displayed>();
  const [options, configure] = useState(defaultView);
  const [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [message, say] = useState(
      initialPreset === null ? "Preset unavailable. Showing the default instead." : "",
    );
  const [index, highlight] = useState<number | null>(null);
  const [tab, open] = useState<"parameters" | "animation" | "motion" | "details">(
    motion ? "motion" : "parameters",
  );
  const saved = useRef<{ draft: Draft; time: number } | null>(null);
  const dock = useRef<HTMLDivElement>(null);
  const capture = motion && new URLSearchParams(location.search).get("capture") === "1";
  const [full, expand] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<Viewer | null>(null);
  const root = useRef<HTMLElement>(null),
    back = useRef<HTMLAnchorElement>(null),
    file = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const lastEdit = useRef({ key: "", time: 0 });
  const original = useRef(true);
  /** @param values - A complete worker request or displayed result.
   * @returns Whether the current draft describes that exact appearance.
   * Reverting a style selector creates a new record even when every scalar
   * matches. Include hidden values so restoring a layer cannot lose its dye.
   * The identity fast path avoids scanning a clean draft during playback. */
  function matchesDraft(values: GalleryValues): boolean {
    return (
      values === edit.values || item.fields.every(({ key }) => values[key] === edit.values[key])
    );
  }
  const pending = !matchesDraft(target.values);
  const dirty = !displayed || !matchesDraft(displayed.values);

  /** @param next - Complete values admitted by the shared gallery validator.
   * @param regenerate - A submitted prompt explicitly requests geometry even in manual mode.
   * Treat its batch as one undo step, independently of a nearby manual slider movement. */
  function editChecked(next: GalleryValues, regenerate = false) {
    const diff = item.fields.filter((f) => next[f.key] !== edit.values[f.key]);
    if (regenerate) submit({ values: diff.length ? next : edit.values });
    if (!diff.length) return;
    const key = !regenerate && diff.length === 1 && diff[0]?.kind === "range" ? diff[0].key : "";
    const now = performance.now();
    const merge = key && lastEdit.current.key === key && now - lastEdit.current.time < 450;
    lastEdit.current = { key, time: now };
    setEdit({
      values: next,
      before: merge ? edit.before : [...edit.before.slice(-39), edit.values],
      after: [],
    });
    fail("");
    say("");
  }
  function apply(values: GalleryValues) {
    editChecked(checkedValues(item, values));
  }
  function move(direction: "before" | "after") {
    const previous = edit[direction].at(-1);
    if (!previous) return;
    lastEdit.current.key = "";
    setEdit({
      values: previous,
      before: direction === "before" ? edit.before.slice(0, -1) : [...edit.before, edit.values],
      after: direction === "after" ? edit.after.slice(0, -1) : [...edit.after, edit.values],
    });
  }
  function choose(next: number | null) {
    highlight(next);
    engine.current?.select(next);
    if (next === null) configure((o) => (o.isolate ? { ...o, isolate: false } : o));
    else {
      open("details");
      scroll.current?.scrollTo(0, 0);
    }
  }
  useLayoutEffect(() => {
    if (!canvas.current) return;
    try {
      engine.current = createViewer(canvas.current, choose);
    } catch {
      fail("WebGL could not start. Check hardware acceleration and reopen this model.");
      wait(false);
    }
    return () => {
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    if (!auto || !pending) return;
    const timer = window.setTimeout(
      () => {
        submit({ values: edit.values });
      },
      item.heavy ? 480 : 180,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [pending, auto, edit.values, item.heavy]);
  useEffect(() => {
    if (!engine.current) return;
    wait(true);
    fail("");
    return session.request({ kind: "build", key: item.key, values: target.values }, (r) => {
      wait(false);
      if (r.kind === "error") {
        fail(r.error);
        return;
      }
      if (r.kind !== "build" || !engine.current) return;
      try {
        const player = engine.current.setModel(r.model, original.current);
        if (!player)
          open((current) =>
            current === "animation" || current === "motion" ? "parameters" : current,
          );
        original.current = false;
        highlight(null);
        configure((o) => (o.isolate ? { ...o, isolate: false } : o));
        display({ ...r, values: target.values, player });
      } catch {
        fail("Could not display the new geometry. Try another preset.");
      }
    });
  }, [item.key, session, target]);
  useEffect(() => {
    engine.current?.setOptions(options);
  }, [options]);
  function camera(view: CameraView) {
    configure((o) => ({ ...o, rotate: false }));
    engine.current?.camera(view);
  }
  function toggle(flag: "grid" | "wireframe" | "rotate" | "isolate") {
    configure((o) => ({ ...o, [flag]: !o[flag] }));
  }
  useEffect(() => {
    const leave = () => {
      if (document.fullscreenElement !== root.current) expand(false);
    };
    const shortcut = (e: KeyboardEvent) => {
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (e.target instanceof Element && e.target.closest("input,select,textarea"))
      )
        return;
      switch (e.code) {
        case "KeyF":
          camera("perspective");
          break;
        case "KeyG":
          toggle("grid");
          break;
        case "KeyR":
          toggle("rotate");
          break;
        case "KeyW":
          toggle("wireframe");
          break;
        case "Escape":
          if (document.fullscreenElement) {
            void document.exitFullscreen().catch(leave);
          } else if (full) expand(false);
          else back.current?.click();
          break;
        default:
          return;
      }
      e.preventDefault();
    };
    document.addEventListener("fullscreenchange", leave);
    window.addEventListener("keydown", shortcut);
    return () => {
      document.removeEventListener("fullscreenchange", leave);
      window.removeEventListener("keydown", shortcut);
    };
  }, [full]);
  function fullscreen() {
    if (full) {
      if (document.fullscreenElement === root.current)
        void document.exitFullscreen().catch(() => {
          expand(false);
        });
      expand(false);
    } else {
      expand(true);
      if (document.fullscreenEnabled)
        void root.current?.requestFullscreen().catch(() => {
          /* Fixed layout still fills the window. */
        });
    }
  }
  async function snapshot() {
    const controller = engine.current;
    if (!controller) return;
    try {
      const png = await controller.capture();
      if (controller === engine.current) save(png, item.id + ".png");
    } catch {
      say("Capture unavailable. Try after the model finishes drawing.");
    }
  }
  async function read(f: File) {
    try {
      if (f.size > 65536) throw Error("Settings file exceeds 64 KiB.");
      const data: unknown = JSON.parse(await f.text());
      const values = readSettings(item, data);
      editChecked(values);
      open("parameters");
      say("Settings loaded.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Invalid settings.");
    }
  }
  return (
    <main
      className={"model-viewer gallery" + (full ? " expanded" : "")}
      ref={root}
      data-model={item.key}
      data-motion={tab === "motion"}
      data-capture={capture}
    >
      <header className="viewer-head">
        <a ref={back} href="/models.html" aria-label="Back to models">
          <Icon name="back" size={17} />
          <span>Models</span>
        </a>
        <h1>{item.name}</h1>
        <span className="pack-tag">{packName(item.pack)}</span>
        <button
          className="compact-btn"
          title="Favorite"
          aria-label={"Favorite " + item.name}
          aria-pressed={favorite}
          onClick={star}
        >
          <Icon name="star" size={19} />
        </button>
        <button
          className="compact-btn"
          aria-label="Save PNG"
          title="Save PNG"
          disabled={!displayed}
          onClick={() => {
            void snapshot();
          }}
        >
          <Icon name="camera" size={19} />
        </button>
        <button
          className="compact-btn"
          aria-label={full ? "Exit fullscreen" : "Fullscreen"}
          title="Fullscreen"
          onClick={fullscreen}
        >
          <Icon name={full ? "exit" : "expand"} size={19} />
        </button>
      </header>
      <div className="workbench">
        <section className="model-stage" aria-label="Model preview">
          <canvas aria-label="3D model" tabIndex={0} ref={canvas} />
          <div className="stage-lights">
            <div className="light-modes" role="group" aria-label="Lighting">
              {lighting.map((light) => (
                <button
                  key={light}
                  aria-pressed={light === options.light}
                  onClick={() => {
                    configure({ ...options, light });
                  }}
                >
                  {titleCase(light)}
                </button>
              ))}
            </div>
            <label title="Light intensity">
              <Icon name="sun" size={17} />
              <input
                aria-label="Light intensity"
                type="range"
                min="0.15"
                max="2"
                step="0.05"
                value={options.intensity}
                onChange={(e) => {
                  configure({ ...options, intensity: e.target.valueAsNumber });
                }}
              />
            </label>
          </div>
          <div className="stage-tools">
            <button
              className="compact-btn"
              title="Fit model (F)"
              aria-label="Fit model"
              onClick={() => {
                camera("perspective");
              }}
            >
              <Icon name="reset" />
            </button>
            <select
              aria-label="Camera angle"
              value=""
              onChange={(e) => {
                camera(e.target.value as CameraView);
              }}
            >
              <option value="" disabled>
                Views
              </option>
              {displayed?.player && <option value="portrait">Portrait</option>}
              {cameras.map((c) => (
                <option key={c} value={c}>
                  {titleCase(c)}
                </option>
              ))}
            </select>
            <button
              className="compact-btn"
              title="Auto-rotate (R)"
              aria-label="Auto-rotate"
              aria-pressed={options.rotate}
              onClick={() => {
                toggle("rotate");
              }}
            >
              <Icon name="spin" />
            </button>
            <button
              className="compact-btn"
              title="Grid (G)"
              aria-label="Grid"
              aria-pressed={options.grid}
              onClick={() => {
                toggle("grid");
              }}
            >
              <Icon name="grid" size={18} />
            </button>
            <button
              className="compact-btn"
              title="Wireframe (W)"
              aria-label="Wireframe"
              aria-pressed={options.wireframe}
              onClick={() => {
                toggle("wireframe");
              }}
            >
              <Icon name="wire" size={19} />
            </button>
          </div>
          <div className="stage-info" role="status" data-triangles={displayed?.summary.triangles}>
            {busy
              ? "Building…"
              : dirty
                ? "Draft not applied"
                : displayed.summary.triangles.toLocaleString() + " triangles"}
          </div>
          <span className="stage-hint">
            Drag to orbit · Scroll to zoom · Right-drag to pan · Click a part
          </span>
        </section>
        <aside className="model-inspector" aria-label="Model inspector">
          <div className={"inspector-tabs" + (displayed?.player ? " with-rig" : "")}>
            <button
              aria-pressed={tab === "parameters"}
              onClick={() => {
                open("parameters");
                scroll.current?.scrollTo(0, 0);
              }}
            >
              <Icon name="sliders" size={17} />
              Parameters
            </button>
            {displayed?.player && (
              <button
                aria-pressed={tab === "animation"}
                onClick={() => {
                  choose(null);
                  open("animation");
                  scroll.current?.scrollTo(0, 0);
                }}
              >
                <Icon name="play" size={16} />
                Animate
              </button>
            )}
            {displayed?.player && (
              <button
                aria-pressed={tab === "motion"}
                onClick={() => {
                  choose(null);
                  open("motion");
                  scroll.current?.scrollTo(0, 0);
                }}
              >
                <Icon name="spark" size={16} /> Motion
              </button>
            )}
            <button
              aria-pressed={tab === "details"}
              disabled={!displayed}
              onClick={() => {
                open("details");
                scroll.current?.scrollTo(0, 0);
              }}
            >
              <Icon name="layers" size={17} />
              Inspect
            </button>
          </div>
          <div className="inspector-scroll" ref={scroll}>
            {tab === "motion" && displayed?.player && engine.current && dock.current && (
              <Suspense fallback={<p>Loading animation providers…</p>}>
                <MotionEditor
                  player={displayed.player}
                  viewer={engine.current}
                  session={session}
                  item={item}
                  values={displayed.values}
                  choose={(values) => {
                    editChecked(values, true);
                  }}
                  saved={saved}
                  capture={capture}
                  dock={dock.current}
                  save={save}
                  parameters={() => {
                    open("parameters");
                    scroll.current?.scrollTo(0, 0);
                  }}
                />
              </Suspense>
            )}
            {tab === "animation" && displayed?.player && (
              <RigInspector player={displayed.player} camera={camera} />
            )}
            {tab === "parameters" && (
              <>
                <ModelPrompt
                  item={item}
                  values={edit.values}
                  inputRevision={inputRevision}
                  session={session}
                  generate={(values) => {
                    editChecked(values, true);
                  }}
                />
                <Parameters
                  item={item}
                  values={edit.values}
                  apply={apply}
                  onInput={() => {
                    markInput((revision) => revision + 1);
                  }}
                />
                <div className="config-io">
                  <button
                    onClick={() => {
                      save(
                        new Blob(
                          [
                            JSON.stringify(
                              { version: 1, builder: item.key, values: edit.values },
                              null,
                              2,
                            ),
                          ],
                          { type: "application/json" },
                        ),
                        item.id + ".json",
                      );
                    }}
                  >
                    <Icon name="download" size={15} />
                    Save settings
                  </button>
                  <button onClick={() => file.current?.click()}>
                    <Icon name="upload" size={15} />
                    Load settings
                  </button>
                  <input
                    hidden
                    type="file"
                    accept="application/json,.json"
                    ref={file}
                    aria-label="Load settings file"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void read(f);
                      e.target.value = "";
                    }}
                  />
                </div>
              </>
            )}
            {tab === "details" && displayed && (
              <Details
                model={displayed.model}
                summary={displayed.summary}
                index={index}
                choose={choose}
                isolate={options.isolate}
                toggle={() => {
                  toggle("isolate");
                }}
              />
            )}
          </div>
          {(error || message) && (
            <div className="gallery-warning" role={error ? "alert" : "status"}>
              {error || message}
            </div>
          )}
          {tab === "parameters" && (
            <div className="apply-model">
              <DraftTools
                undo={
                  edit.before.length
                    ? () => {
                        move("before");
                      }
                    : undefined
                }
                redo={
                  edit.after.length
                    ? () => {
                        move("after");
                      }
                    : undefined
                }
                randomize={() => {
                  apply(variation(item, edit.values));
                }}
                reset={() => {
                  apply(first);
                }}
              />
              <div>
                <label title="Rebuild automatically after you finish editing">
                  <input
                    type="checkbox"
                    checked={auto}
                    onChange={(e) => {
                      setAuto(e.target.checked);
                    }}
                  />
                  Live update
                </label>
                <button
                  className="build-model"
                  disabled={busy && !pending}
                  onClick={() => {
                    submit({ values: edit.values });
                  }}
                >
                  {busy ? "Building…" : "Regenerate"}
                </button>
              </div>
            </div>
          )}
        </aside>
        <div className="score-dock" ref={dock} />
      </div>
    </main>
  );
}
