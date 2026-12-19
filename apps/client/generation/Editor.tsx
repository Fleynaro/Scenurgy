import { useEffect, useRef, useState } from "react";
import { LIMITS, owner, PAGE_SIZE, validateMap } from "@scenurgy/generation-pack/authoring";
import type { Feature, Issue, VectorMap, XZ } from "@scenurgy/generation-pack";
import { BrandMark } from "../ui/BrandMark";
import { Icon } from "../ui/Icon";
import { openDrive } from "../games/launch";
import { Preview } from "./Preview";
import type { VectorGateway, FrameData } from "./gateway";
import type { Lod } from "@scenurgy/generation-pack";
import { Board } from "./Board";
import { WorldPrompt } from "./WorldPrompt";
import type { Selection } from "./Board";
import { Inspector, Mix, Numeric } from "./Inspector";
import { examples } from "./examples";
import { frameFor, ink, label } from "./vectors";
import type { Frame } from "./vectors";

const first = examples[0]?.map;
if (!first) throw Error("Missing starter map");
const starter = first;
const empty: readonly XZ[] = [];

/** Export only the admitted vector document, never active geometry, Worker
 * ownership, selection or a durable runtime checkpoint. */
function download(map: VectorMap) {
  const a = document.createElement("a");
  const file = new Blob([JSON.stringify(map)], { type: "application/json" });
  a.href = URL.createObjectURL(file);
  a.download = `vector-${String(map.mode)}-${String(map.seed)}.json`;
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
  }, 1000);
}

function problem(issue: Issue) {
  const bounds = issue.bounds;
  return [
    label(issue.code),
    issue.source,
    issue.message,
    bounds &&
      `X ${String(bounds.min.x)}…${String(bounds.max.x)}, Z ${String(bounds.min.z)}…${String(bounds.max.z)}`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** A bounded history of immutable documents. Pan, zoom and vertex focus
 * are view state; undo never changes geometry merely to recenter a camera. */
export function Editor({ horizonEntries = false }: { readonly horizonEntries?: boolean } = {}) {
  const [map, setMap] = useState(starter);
  const [frame, setFrame] = useState(() => frameFor(starter.features, starter.mode));
  const [floor, setFloor] = useState(0);
  const [horizon, setHorizon] = useState<0 | 3 | 5>(5);
  const [radius, setRadius] = useState<0 | 1>(1);
  const [selection, select] = useState<Selection>();
  const [pending, setPending] = useState(empty);
  const [message, notify] = useState("Draw only what matters. Leave the rest to the seed.");
  const [error, warn] = useState("");
  const [filter, setFilter] = useState("");
  const [revision, bump] = useState(0);
  const undo = useRef<VectorMap[]>([]),
    redo = useRef<VectorMap[]>([]);
  const file = useRef<HTMLInputElement>(null);
  const selected = map.features.find((f) => f.id === selection?.id);
  const page = owner(frame);
  const windowSize = (1 + 2 * radius) * PAGE_SIZE;
  const locked = pending.length > 0;
  const filtered = map.features.filter((f) =>
    `${String(f.id)} ${String(f.role)}`.toLowerCase().includes(filter.toLowerCase()),
  );
  const [listPage, setListPage] = useState(0);
  const from = Math.min(listPage * 24, Math.max(0, Math.floor((filtered.length - 1) / 24) * 24));

  const [geometry, detail] = useState<Lod | "near-center">(2);
  const lod = geometry === "near-center" ? 0 : geometry;
  // A single page still has its full requested Near geometry; no ring exists
  // there or indoors. Returning to the outdoor ring restores the same choice.
  const canFocusDetail = map.mode === "exterior" && radius === 1;
  const focusDetail = canFocusDetail && geometry === "near-center";
  const [hour, sun] = useState(15);
  const [rendered, publish] = useState<FrameData>();
  const [view, show] = useState(false);
  const [busy, progress] = useState("");
  const latest = useRef(0),
    gateway = useRef<VectorGateway | undefined>(undefined);
  function cancel() {
    latest.current++;
    gateway.current?.cancel();
    progress("");
    notify("Generation cancelled.");
  }
  useEffect(() => {
    if (view) return;
    // No invalidated worker result may replace the visible frame. Retain
    // the last good frame, explicitly marked as a previous result.
    latest.current++;
    gateway.current?.cancel();
    progress("");
  }, [page.x, page.z, map, lod, focusDetail, hour, radius, horizon, view]);
  useEffect(
    () => () => {
      latest.current++;
      gateway.current?.dispose();
    },
    [],
  );
  const stale =
    !!rendered &&
    (map !== rendered.map ||
      hour !== rendered.hour ||
      lod !== (rendered.requestedLod ?? rendered.lod) ||
      focusDetail !== Boolean(rendered.focusDetail) ||
      radius !== rendered.radius ||
      (map.mode === "exterior" && horizon !== rendered.horizon) ||
      page.x !== rendered.center.x ||
      page.z !== rendered.center.z);
  async function generate() {
    const epoch = ++latest.current;
    warn("");
    progress("Starting the generator…");
    const current = () => latest.current === epoch;
    try {
      const runtime = await import("./gateway");
      if (!current()) return;
      const service = (gateway.current ??= new runtime.VectorGateway(
        undefined,
        undefined,
        horizonEntries ? { horizonEntries: true } : {},
      ));
      try {
        const result = await service.generate(
          { map, lod, hour, center: page, radius, horizon, ...(focusDetail && { focusDetail }) },
          (status) => {
            if (current()) progress(status);
          },
        );
        if (!current()) return;
        if (!result.instances.length) {
          warn("No visible geometry. Fit a feature or request another window.");
          return;
        }
        publish(result);
        show(true);
        notify("Window ready · Return to the map to change the request.");
      } catch (e) {
        if (!current()) return;
        if (e instanceof runtime.RequestIssue) {
          const issue = e.issues[0];
          if (issue?.source && map.features.some((f) => f.id === issue.source))
            select({ id: issue.source, vertex: 0 });
          const suggestingFocus =
            e instanceof runtime.WindowCapacityIssue && lod === 0 && canFocusDetail && !focusDetail;
          const hint = suggestingFocus
            ? " Try Near center · Mid neighbors or a single page."
            : issue?.code === "budget"
              ? " Try Far or a single page."
              : "";
          warn(e.issues.slice(0, 5).map(problem).join(" · ") + hint);
          return;
        }
        throw e;
      }
    } catch (e) {
      if (current()) warn(e instanceof Error ? e.message : "Unable to start generation.");
    } finally {
      if (current()) progress("");
    }
  }
  function apply(next: VectorMap, replace = false, save = true) {
    if (next === map) return;
    if (save) {
      undo.current = [...undo.current.slice(-23), map];
      redo.current = [];
    }
    if (replace || next.mode !== map.mode) {
      select(undefined);
      setFilter("");
      setListPage(0);
      setFloor(0);
      setFrame(frameFor(next.features, next.mode));
      setRadius(next.mode === "interior" ? 0 : 1);
      setPending(empty);
      bump((n) => n + 1);
    }
    setMap(next);
    warn("");
    notify("Draft changed · Check the map before sharing.");
  }
  function changeFeature(feature: Feature, index = 0) {
    const exists = map.features.some((f) => f.id === feature.id);
    if (exists) {
      const features = map.features.map((f) => (f.id === feature.id ? feature : f));
      if (!map.features.includes(feature)) apply({ ...map, features });
    } else apply({ ...map, features: [...map.features, feature] });
    select({ id: feature.id, vertex: index });
    setFloor(feature.floor ?? 0);
  }
  function restore(forward: boolean) {
    if (locked) return;
    const target = (forward ? redo : undo).current.pop();
    if (!target) return;
    (forward ? undo : redo).current.push(map);
    apply(target, false, false);
  }
  function remove() {
    if (!selected || locked) return;
    apply({ ...map, features: map.features.filter((f) => f.id !== selected.id) });
    select(undefined);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (view) return;
      if (
        e.target instanceof HTMLElement &&
        e.target.closest("input,textarea,select,[contenteditable]")
      )
        return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        restore(e.shiftKey);
      } else if (e.key === "Delete" && selected && !locked) {
        e.preventDefault();
        remove();
      }
    }
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
    };
  });
  function check(value: unknown) {
    const result = validateMap(value);
    if (!result.map) {
      warn(result.issues.map(problem).join(" · "));
      return undefined;
    }
    warn("");
    notify("Map valid · Geometry and asset compatibility are checked during generation.");
    return result.map;
  }
  const incoming = useRef(0);
  async function read(source: File) {
    const token = ++incoming.current;
    try {
      if (source.size > LIMITS.sourceBytes)
        throw Error(`Document exceeds ${String(LIMITS.sourceBytes)} bytes.`);
      const text = await source.text();
      if (token !== incoming.current) return;
      const value = check(JSON.parse(text) as unknown);
      if (value) {
        apply(value, true);
        notify(`Imported ${String(value.features.length)} features.`);
      }
    } catch (e) {
      if (token === incoming.current) warn(e instanceof Error ? e.message : "Could not load map.");
    }
  }
  function recenter(axis: keyof XZ, n: number | undefined) {
    if (n !== undefined) setFrame({ ...frame, [axis]: (n + 0.5) * PAGE_SIZE });
  }
  const editFrame = (next: Frame) => {
    setFrame(next);
  };
  return (
    <main className="vector">
      <header>
        <a href="/" aria-label="Main menu">
          <BrandMark />
          <span>SCENURGY</span>
        </a>
        <h1>Vector world generator</h1>
        {!view && (
          <>
            <div className="file-tools">
              <button disabled={locked} onClick={() => file.current?.click()}>
                <Icon name="upload" size={16} /> Import
              </button>
              <input
                ref={file}
                hidden
                type="file"
                accept=".json,application/json"
                aria-label="Open vector map"
                onChange={(e) => {
                  const source = e.target.files?.[0];
                  e.target.value = "";
                  if (source) void read(source);
                }}
              />
              <button
                disabled={locked}
                onClick={() => {
                  const valid = check(map);
                  if (valid) download(valid);
                }}
              >
                <Icon name="download" size={16} /> Export
              </button>
            </div>
            <WorldPrompt
              seed={map.seed}
              disabled={locked || !!busy}
              apply={(draft) => {
                apply(draft, true);
                notify(
                  `Prompt draft applied · ${String(draft.features.length)} features. Review the map, then Generate.`,
                );
              }}
            />
            <button disabled={locked} onClick={() => check(map)}>
              Validate
            </button>
            {map.mode === "exterior" && (
              <button
                disabled={locked || !!busy}
                title="Open Games with this map and page in a new tab"
                onClick={() => {
                  const valid = check(map);
                  if (!valid) return;
                  try {
                    // Hand off the current authoring document, not a stale visible frame.
                    openDrive({ world: { map: valid, center: page, hour, lod, radius, horizon } });
                    notify("Test drive opened in a new tab.");
                  } catch (e) {
                    warn(e instanceof Error ? e.message : "Could not open Games.");
                  }
                }}
              >
                <Icon name="checkpoint" size={17} /> Test drive
              </button>
            )}
            {rendered && (
              <button
                onClick={() => {
                  show(true);
                }}
              >
                {stale ? "Previous result" : "View 3D"}
              </button>
            )}
            {busy ? (
              <button className="primary" onClick={cancel}>
                Cancel generation
              </button>
            ) : (
              <button
                disabled={locked}
                className="primary"
                onClick={() => {
                  void generate();
                }}
              >
                Generate
              </button>
            )}
          </>
        )}
      </header>
      {view && rendered && gateway.current && (
        <Preview
          frame={rendered}
          gateway={gateway.current}
          rebase={(next) => {
            publish(next);
            if (!stale)
              setFrame((old) => ({
                ...old,
                x: (next.center.x + 0.5) * PAGE_SIZE,
                z: (next.center.z + 0.5) * PAGE_SIZE,
              }));
          }}
          floor={floor}
          stale={stale}
          leave={() => {
            show(false);
          }}
        />
      )}
      <div className="workspace" hidden={view}>
        <aside className="layers-panel">
          <div className="rail-title">
            <h2>World plan</h2>
            <div className="history">
              <button
                title="Undo (Ctrl+Z)"
                aria-label="Undo"
                disabled={locked || !undo.current.length}
                onClick={() => {
                  restore(false);
                }}
              >
                <Icon name="redo" size={17} />
              </button>
              <button
                title="Redo (Ctrl+Shift+Z)"
                aria-label="Redo"
                disabled={locked || !redo.current.length}
                onClick={() => {
                  restore(true);
                }}
              >
                <Icon name="redo" size={17} />
              </button>
            </div>
          </div>
          <div className="mode" role="group" aria-label="World mode">
            {(["exterior", "interior"] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={map.mode === mode}
                disabled={locked}
                title="Start an empty plan in this mode. Undo restores your drawing."
                onClick={() => {
                  if (map.mode !== mode) apply({ ...map, mode, features: [] }, true);
                }}
              >
                {label(mode)}
              </button>
            ))}
          </div>
          <label>
            Example
            <select
              disabled={locked}
              value={examples.find((v) => v.map === map)?.name ?? ""}
              onChange={(e) => {
                const example = examples.find((x) => x.name === e.target.value);
                if (example) apply(example.map, true);
              }}
            >
              <option value="" disabled>
                Custom plan
              </option>
              {examples.map((example) => (
                <option key={example.name}>{example.name}</option>
              ))}
            </select>
          </label>
          <div className="seed">
            <Numeric
              name="Seed"
              value={map.seed}
              step={1}
              write={(v) => {
                if (v !== undefined) apply({ ...map, seed: v });
              }}
            />
            <button
              aria-label="Random seed"
              title="Random seed"
              onClick={() => {
                apply({ ...map, seed: crypto.getRandomValues(new Uint32Array(1))[0] ?? map.seed });
              }}
            >
              <Icon name="seed" size={16} />
            </button>
          </div>
          {map.mode === "interior" && (
            <Numeric
              name="Drawing floor"
              value={floor}
              min={-LIMITS.floor}
              max={LIMITS.floor}
              step={1}
              write={(v) => {
                setFloor(v ?? 0);
              }}
            />
          )}
          <div className="rail-title">
            <h3>Features · {map.features.length}</h3>
            <button
              disabled={!map.features.length || locked}
              onClick={() => {
                apply({ ...map, features: [] }, true);
              }}
            >
              Clear
            </button>
          </div>
          <div role="group" aria-label="Map features" className="layers">
            <button
              className="layer"
              aria-pressed={!selected}
              onClick={() => {
                select(undefined);
              }}
            >
              <Icon name="layers" size={16} />
              Global context
            </button>
            {map.features.length > 10 && (
              <input
                aria-label="Search features"
                placeholder="Search features"
                value={filter}
                onChange={(e) => {
                  setFilter(e.target.value);
                  setListPage(0);
                }}
              />
            )}
            {filtered.slice(from, from + 24).map((f) => (
              <button
                key={f.id}
                className="layer"
                aria-pressed={selected?.id === f.id}
                onClick={() => {
                  select({ id: f.id, vertex: 0 });
                  setFloor(f.floor ?? 0);
                }}
              >
                <i className={f.kind} style={{ color: ink[f.role] }} />
                <span>{f.id}</span>
                <small>{label(f.role)}</small>
              </button>
            ))}
            {filtered.length > 24 && (
              <div className="pair">
                <button
                  disabled={!from}
                  onClick={() => {
                    setListPage(from / 24 - 1);
                  }}
                >
                  Previous
                </button>
                <button
                  disabled={from + 24 >= filtered.length}
                  onClick={() => {
                    setListPage(from / 24 + 1);
                  }}
                >
                  Next
                </button>
              </div>
            )}
            {!map.features.length && (
              <p>Seed-only plan. Draw to add specific requirements or generate as is.</p>
            )}
          </div>
          <p className="draft-note">
            Export this map before leaving. Import it to resume editing later.
          </p>
          <section className="window">
            <h3>Preview window</h3>
            <div className="pair">
              {(["x", "z"] as const).map((axis) => (
                <Numeric
                  key={axis}
                  name={`Page ${String(axis.toUpperCase())}`}
                  value={page[axis]}
                  min={-LIMITS.pageIndex}
                  max={LIMITS.pageIndex}
                  step={1}
                  write={(v) => {
                    recenter(axis, v);
                  }}
                />
              ))}
            </div>
            <label>
              Extent
              <select
                value={radius}
                onChange={(e) => {
                  setRadius(e.target.value === "1" ? 1 : 0);
                }}
              >
                <option value="1">3 × 3 pages</option>
                <option value="0">Single page</option>
              </select>
            </label>
            {map.mode === "exterior" && (
              <label>
                Horizon
                <select
                  value={horizon}
                  onChange={(event) => {
                    setHorizon(event.target.value === "5" ? 5 : event.target.value === "3" ? 3 : 0);
                  }}
                >
                  <option value="5">Wide · 1,408 m</option>
                  <option value="3">Compact · 896 m</option>
                  <option value="0">Detail only</option>
                </select>
              </label>
            )}
            <div className="pair">
              <label>
                Geometry
                <select
                  value={focusDetail ? "near-center" : lod}
                  onChange={(e) => {
                    const value = e.target.value;
                    detail(value === "near-center" ? value : (Number(value) as Lod));
                  }}
                >
                  <option value="2">Far</option>
                  <option value="1">Mid</option>
                  <option value="0">Near</option>
                  {canFocusDetail && (
                    <option value="near-center">Near center · Mid neighbors</option>
                  )}
                </select>
              </label>
              {map.mode === "exterior" && (
                <>
                  <Numeric
                    name="Hour"
                    min={0}
                    max={24}
                    value={hour}
                    write={(n) => {
                      sun(n ?? 15);
                    }}
                  />
                  <div className="pair" role="group" aria-label="City lighting">
                    {[
                      ["Day", 14],
                      ["Twilight", 19],
                      ["Night", 23],
                    ].map(([name, time]) => (
                      <button
                        key={name}
                        type="button"
                        aria-pressed={hour === time}
                        onClick={() => {
                          sun(Number(time));
                        }}
                      >
                        {name}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            <p>
              The dashed {windowSize} m square follows the map centre. Pan to request another
              window.
            </p>
          </section>
        </aside>
        <section className="stage" aria-label="World workspace">
          <Board
            key={revision}
            map={map}
            frame={frame}
            selection={selection}
            radius={radius}
            floor={floor}
            pending={pending}
            onPending={setPending}
            onFrame={editFrame}
            onChange={changeFeature}
            onSelect={select}
            warn={warn}
          />
        </section>
        <aside className="inspector">
          {selected ? (
            <>
              <button
                className="fit"
                onClick={() => {
                  setFrame(frameFor([selected], map.mode));
                }}
              >
                <Icon name="expand" size={15} /> Fit feature
              </button>
              <Inspector
                key={selected.id}
                features={map.features}
                feature={selected}
                mode={map.mode}
                vertex={selection?.vertex ?? 0}
                onChange={changeFeature}
                remove={remove}
              />
            </>
          ) : (
            <>
              <h2>Global context</h2>
              <p>
                Mix independent influences. Auto leaves the choice to the generator. Set zero to
                exclude an influence.
              </p>
              <Mix
                value={map.context}
                landUse={map.mode === "exterior"}
                onChange={(context) => {
                  apply({ ...map, context });
                }}
              />
              <details>
                <summary>Drawing guide</summary>
                <p>
                  Area outlines a region. Line places a path. Point anchors a specific object or
                  entrance. Select a vertex to move it or enter metres. Shift-drag pans. Arrow keys
                  move the cursor, Space adds a point, Enter finishes.
                </p>
              </details>
              <details>
                <summary>Map limits</summary>
                <p>
                  ±{LIMITS.coordinate.toLocaleString("en")} m · {LIMITS.features} features ·{" "}
                  {LIMITS.verticesPerFeature} vertices per feature · {LIMITS.vertices} total ·{" "}
                  {LIMITS.required} required items. Plan saves do not replace World checkpoints.
                </p>
              </details>
            </>
          )}
        </aside>
      </div>
      <footer>
        <span role={error ? "alert" : "status"}>{error || busy || message}</span>
        <small>
          {map.mode.toUpperCase()} · X {page.x} / Z {page.z}
        </small>
      </footer>
    </main>
  );
}
