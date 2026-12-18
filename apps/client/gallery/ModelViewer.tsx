import {
  lazy,
  Suspense,
  useMemo,
  useRef,
  useState,
  useLayoutEffect,
  useEffect,
} from "react";
import type { GalleryGeometryQuality, GalleryValues } from "@scenurgy/asset-sdk";
import {SpatialSession,emptyStats} from "./spatial-stream";
import { Icon } from "../ui/Icon";
import { ModelGames } from "../games/ModelGames";
import { OutfitPanel } from "./OutfitPanel";
import {
  initialLook,
  isGarment,
  readLook,
  sameLook,
  saveLook,
  type Look,
} from "./wardrobe";
import type { Card, Catalog } from "./catalog";
import { checkedValues, packName } from "./catalog";
import { Details } from "./Details";
import { ModelPrompt } from "./ModelPrompt";
import type { GalleryRenderRequest, Output } from "./jobs";
import { Parameters, DraftTools, parameterVisible, variation } from "./Parameters";
import { meshDetail } from "./meshDetail";
import type { GallerySession } from "./session";
import { InteractionPanel } from "./interactions/Panel";
import { SelectedPartAction } from "./interactions/SelectedAction";
import type { GalleryParts, PartHit } from "./semantic-parts";
import type { InteractionPlayer } from "./interactions/player";
import { sameInstanceDetail, type DetailEdit } from "./interactions/continuity";
import { RigInspector } from "./RigInspector";
import type { RigPlayer } from "./rendering/rig";
import { createViewer } from "./rendering";
import type { CameraView, Viewer, ViewOptions } from "./rendering";
import { isViewingQuality, textureQualityFor } from "./rendering/quality";
import "./viewer.css";

import type { Draft } from "./motion/playback";
const RangePanel = lazy(() => import("./range/RangePanel"));
const MotionEditor = lazy(() => import("./motion/Editor"));

const lighting: readonly ViewOptions["light"][] = [
  "studio",
  "day",
  "dusk",
  "night",
];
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
  grid: false,
  context: true,
  quality: "standard",
  rotate: false,
  wireframe: false,
  isolate: false,
  intensity: 1,
};
type Displayed = Extract<Output, { kind: "build" }> & {
  look: Look;
  player: RigPlayer | undefined;
  interactions: InteractionPlayer | undefined;
  textureEdge: number;
  representation: GalleryRenderRequest;
  parts: GalleryParts;
};
type Edit = { look: Look; before: Look[]; after: Look[] };
/** A submitted recipe owns its continuity token. Subsequent draft edits
 * cannot change or clear the checkpoint policy of an in-flight build. */
type Build = { readonly look: Look; readonly detail: DetailEdit | undefined };
const titleCase = (text: string) =>
  text.slice(0, 1).toUpperCase() + text.slice(1);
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
  item: entry,
  catalog,
  initialPreset,
  motion,
  session,
  favorite,
  star,
}: {
  readonly item: Card;
  readonly initialPreset: number | null;
  readonly catalog: Catalog;
  readonly motion: boolean;
  readonly session: GallerySession;
  readonly favorite: boolean;
  readonly star: () => void;
}) {
  const cards = useMemo(
    () =>
      new Map(
        catalog.items.filter(isGarment).map((card) => [card.wearable.id, card]),
      ),
    [catalog],
  );
  const [edit, setEdit] = useState<Edit>(() => ({
    look: initialLook(catalog, entry, initialPreset ?? 0),
    before: [],
    after: [],
  }));
  const { look } = edit;
  const item = catalog.items.find((card) => card.key === look.key) ?? entry;
  const [focus, select] = useState("");
  const selected =
    look.outfit.find((p) => p.provider === focus) ?? look.outfit.at(-1);
  const [inputRevision, markInput] = useState(0);
  const [request, submit] = useState<Build>({ look, detail: undefined });
  const target = request.look;
  const [auto, setAuto] = useState(!!entry.wearable || !item.heavy);
  const [displayed, display] = useState<Displayed>();
  const [options, configure] = useState(defaultView);
  const [geometry, setGeometry] = useState<GalleryGeometryQuality>("standard");
  const [streamFlag,setStreamFlag]=useState(()=>{try{return localStorage.getItem("models.gameChunks")!=="off";}catch{return true;}});
  const streaming=!!item.hasSpatial&&streamFlag;
  const [streamStats,setStreamStats]=useState(emptyStats);
  const [textureLimit, setTextureLimit] = useState(2048);
  const [busy, wait] = useState(true),
    [error, fail] = useState(""),
    [message, say] = useState(
      initialPreset === null
        ? "Preset unavailable. Showing the default instead."
        : "",
    );
  const [selection, highlight] = useState<PartHit | null>(null);
  const picked = useRef<PartHit | null>(null);
  const [tab, open] = useState<
    "parameters" | "outfit" | "animation" | "motion" | "details" | "interact"
  >(motion ? "motion" : entry.wearable ? "outfit" : "parameters");
  const saved = useRef<{ draft: Draft; time: number } | null>(null);
  const dock = useRef<HTMLDivElement>(null);
  const capture =
    motion && new URLSearchParams(location.search).get("capture") === "1";
  const [range, enterRange] = useState(false);
  const supportsDamage = item.fields.some(
    (f) => f.kind === "toggle" && f.key === "destructible",
  );
  const [full, expand] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null),
    engine = useRef<Viewer | null>(null);
  const root = useRef<HTMLElement>(null),
    back = useRef<HTMLAnchorElement>(null),
    file = useRef<HTMLInputElement>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const lastEdit = useRef({ key: "", time: 0 });
  const applied = useRef<Look | undefined>(undefined);
  const draftDetail = useRef<DetailEdit | undefined>(undefined);
  const pending = !sameLook(target, look);
  const dirty = !displayed || !sameLook(displayed.look, look);
  const targetCard = catalog.items.find((card) => card.key === target.key);
  const hasGeometry = !!targetCard?.geometryQuality && !target.outfit.length;
  const geometryQuality = hasGeometry ? geometry : undefined;
  const nativeAtCurrentLod =
    targetCard?.hasInspectionMaps &&
    !target.outfit.length &&
    (!targetCard.inspectionMapsLod || target.values.lod === targetCard.inspectionMapsLod);
  const sourceQuality = nativeAtCurrentLod
    ? textureQualityFor(options.quality ?? "standard", textureLimit)
    : undefined;
  const worn =
    tab === "outfit" && selected ? cards.get(selected.provider) : undefined;
  const editor = worn ?? item;
  const controls = worn && selected ? selected.values : look.values;
  const canDress = item.acceptsEquipment && cards.size > 0;
  const lod = useMemo(() => meshDetail(item.fields), [item]);
  const resident = displayed?.look.key === item.key ? displayed.look : undefined;
  const currentRecipe = resident ?? look;
  const availableLod =
    lod &&
    parameterVisible(
      lod.field,
      currentRecipe.values,
      currentRecipe.outfit.length ? item.equipmentOmitFields : undefined,
    )
      ? lod
      : undefined;
  const lodLocked = range || busy || !resident || (target !== resident && !error);
  const shownLod = availableLod
    ? String(
        (target.key === item.key && !error ? target : currentRecipe).values[availableLod.field.key],
      )
    : "";
  const buildingDetail = !!request.detail && target !== displayed?.look && !error;

  /** @param next - The complete recipe, never independent mutable body and garment drafts.
   * @param regenerate - Explicit equip, remove and prompt actions build even in manual mode.
   * @param key - Only coalesce consecutive drags on the very same builder and field. */
  function changeLook(next: Look, regenerate: boolean, key = "") {
    if (regenerate) {
      draftDetail.current = undefined;
      submit({ look: { ...next }, detail: undefined });
    }
    if (sameLook(next, look)) return;
    const now = performance.now();
    const merge =
      key && lastEdit.current.key === key && now - lastEdit.current.time < 450;
    lastEdit.current = { key, time: now };
    setEdit({
      look: next,
      before: merge ? edit.before : [...edit.before.slice(-39), look],
      after: [],
    });
    fail("");
    say("");
  }
  /** @param next - A complete body or piece parameter set. @param regenerate - Explicit request. */
  function editChecked(next: GalleryValues, regenerate = false) {
    const diff = editor.fields.filter((f) => next[f.key] !== controls[f.key]);
    const key =
      !regenerate && diff.length === 1 && diff[0]?.kind === "range"
        ? editor.key + "/" + diff[0].key
        : "";
    changeLook(
      worn
        ? {
            ...look,
            outfit: look.outfit.map((p) =>
              p === selected ? { ...p, values: next } : p,
            ),
          }
        : { ...look, values: next },
      regenerate,
      key,
    );
  }
  /** @param values - A complete Parameters draft. @param field - An explicit field edit, not a preset. */
  function apply(values: GalleryValues, field?: string) {
    const checked = checkedValues(editor, values);
    // This path stays draft-first. Only the body's native LOD field may
    // carry a live pose when the user later regenerates this exact recipe.
    draftDetail.current =
      field !== undefined && field === lod?.field.key && !worn && resident
        ? { resident, field, values: checked }
        : undefined;
    editChecked(checked);
  }
  /** @param optionId - DOM value of a declared native geometry choice.
   * Rebuild the installed model now; leave unrelated draft changes pending.
   * An Outfit selection edits a garment below, not the toolbar's active body. */
  function changeDetail(optionId: string) {
    if (lodLocked || !availableLod) return;
    const choice = availableLod.options.find(({ value }) => String(value) === optionId);
    const field = availableLod.field.key;
    if (!choice || resident.values[field] === choice.value) return;
    const values = checkedValues(item, { ...resident.values, [field]: choice.value });
    const draftValues =
      look.values === resident.values
        ? values
        : checkedValues(item, { ...look.values, [field]: choice.value });
    draftDetail.current = undefined;
    changeLook({ ...look, values: draftValues }, false);
    submit({ look: { ...resident, values }, detail: { resident, field, values } });
  }
  /** @param values - A complete reset or randomized recipe for the active editor.
   * Apply an explicit Outfit action immediately, just like equip and remove.
   * Ordinary field edits and the body parameter tools still honor manual mode. */
  function applyDraftTool(values: GalleryValues) {
    draftDetail.current = undefined;
    editChecked(checkedValues(editor, values), worn !== undefined);
  }
  function move(direction: "before" | "after") {
    const previous = edit[direction].at(-1);
    if (!previous) return;
    lastEdit.current.key = "";
    draftDetail.current = undefined;
    if (tab === "outfit" || previous.key !== look.key)
      submit({ look: previous, detail: undefined });
    fail("");
    say("");
    setEdit({
      look: previous,
      before:
        direction === "before"
          ? edit.before.slice(0, -1)
          : [...edit.before, look],
      after:
        direction === "after" ? edit.after.slice(0, -1) : [...edit.after, look],
    });
  }
  /** @param next - Clicked face or exact part chosen from the list. Null clears both views. */
  function choose(next: PartHit | null) {
    picked.current = next;
    highlight(next);
    const observation = next && session.observeSelection();
    try {
      engine.current?.select(next?.part ?? null);
      observation?.finish("ok");
    } catch (error) {
      observation?.finish("error", "PresentationFailed");
      throw error;
    }
    if (next === null)
      configure((o) => (o.isolate ? { ...o, isolate: false } : o));
    else {
      open("details");
      scroll.current?.scrollTo(0, 0);
    }
  }
  useLayoutEffect(() => {
    if (!canvas.current) return;
    try {
      engine.current = createViewer(canvas.current, choose);
      setTextureLimit(engine.current.maxTextureSize);
    } catch {
      fail(
        "WebGL could not start. Check hardware acceleration and reopen this model.",
      );
      wait(false);
    }
    return () => {
      engine.current?.dispose();
      engine.current = null;
    };
  }, []);
  useEffect(() => {
    // A live draft may be scheduled afterwards, but must not supersede
    // the explicit LOD pass before the resident pose has been handed off.
    if (!auto || !pending || buildingDetail) return;
    const timer = window.setTimeout(
      () => {
        submit({ look: { ...look }, detail: draftDetail.current });
      },
      item.heavy ? 480 : 180,
    );
    return () => {
      window.clearTimeout(timer);
    };
  }, [pending, auto, look, item.heavy, buildingDetail]);
  useEffect(() => {
    if (!engine.current) return;
    wait(true);
    fail("");
    const representation: GalleryRenderRequest = {
      ...(sourceQuality && { textureQuality: sourceQuality }),
      ...(geometryQuality && { geometryQuality }),
    };
    const controller=new AbortController();
    const cancel=session.request({ kind: "build", ...target, ...representation, ...(streaming?{streaming:true}:{}) }, async (r) => {
      if (r.kind === "error") {
        wait(false);fail(r.error);
        return;
      }
      if (r.kind !== "build" || !engine.current) return;
      try {
        const prior = applied.current;
        // Do not transplant a live door onto a different object, seed or
        // loaded preset. Only an explicit representation change is a handoff.
        const sameInstance =
          prior && (prior === target || sameInstanceDetail(prior, target, request.detail));
        const carry = sameInstance ? engine.current.interactions?.checkpoint() : undefined;
        // Only the explicit "load the entire district" fallback is staged. Ordinary models and
        // default distance streaming retain their existing lifetimes and GPU budgets.
        const view=engine.current;
        const staticDistrict=item.hasSpatial&&!streaming&&r.model.meshes.length>=64&&!r.model.rig&&!r.model.mechanisms
          &&!r.model.water?.length&&!r.model.lightControls?.length&&!r.model.emissionControls?.length&&r.model.presentation!=="space";
        const prepared=staticDistrict?await view.prepareStatic(r.model,controller.signal):undefined;
        if(controller.signal.aborted||engine.current!==view){prepared?.release();return;}
        let player:ReturnType<typeof view.setModel>;try{player=view.setModel(r.model,!prior,carry,prepared);}finally{prepared?.release();}
        wait(false);
        if (!player)
          open((current) =>
            current === "animation" || current === "motion"
              ? "parameters"
              : current,
          );
        const { interactions } = engine.current;
        if (!interactions)
          open((current) => (current === "interact" ? "parameters" : current));
        applied.current = target;
        if (draftDetail.current === request.detail) draftDetail.current = undefined;
        // Old face and draw numbers are not stable across LODs. Retain the
        // exact owner only if it still has actual triangles in this instance.
        const hit = sameInstance && picked.current
          ? engine.current.parts.byId.get(picked.current.part)?.first ?? null
          : null;
        picked.current = hit;
        highlight(hit);
        if (hit) engine.current.select(hit.part);
        else configure((o) => (o.isolate ? { ...o, isolate: false } : o));
        display({
          ...r,
          look: target,
          representation,
          player,
          interactions,
          parts: engine.current.parts,
          textureEdge: engine.current.reviewStats().largestMap,
        });
      } catch {
        if(controller.signal.aborted)return;wait(false);fail("Could not display the new geometry. Try another preset.");
      }
    });
    return ()=>{controller.abort();cancel();};
  }, [session, request, target, sourceQuality, geometryQuality,streaming,item.hasSpatial]);
  useEffect(()=>{const v=engine.current,p=displayed?.spatialPlan;if(!v||!p||!streaming||busy)return;
    let deadline=0,lastUpdate=0;let latest=emptyStats;
    const publish=()=>{deadline=0;lastUpdate=performance.now();setStreamStats(latest);};
    const active=new SpatialSession(p,(cellId,lod,done)=>session.request({kind:"cell",...target,cellId,lod},r=>done(r.kind==="cell"?r.model:undefined,r.kind==="cell"?r.buildMs:0)),
      changes=>v.appendCells(changes),next=>{latest=next;if(!next.queued||performance.now()-lastUpdate>230){if(deadline)clearTimeout(deadline);publish();}else if(!deadline)deadline=window.setTimeout(publish,230);});
    const unwatch=v.watchEye((x,y,z)=>active.update(x,y,z));return ()=>{if(deadline)clearTimeout(deadline);unwatch();active.close(false); // setModel/dispose replaces or frees retained draws atomically.
};
  },[session,displayed?.spatialPlan,target,streaming,busy]);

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
      if (range) {
        if (e.code === "Escape") enterRange(false);
        return;
      }
      if (
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        e.repeat ||
        (e.target instanceof Element &&
          e.target.closest("input,select,textarea"))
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
  }, [full, range]);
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
      const next = readLook(catalog, item, data);
      changeLook(
        next,
        !!next.outfit.length || !!look.outfit.length || next.key !== look.key,
      );
      open(next.outfit.length ? "outfit" : "parameters");
      say("Settings loaded.");
    } catch (e) {
      say(e instanceof Error ? e.message : "Invalid settings.");
    }
  }
  return (
    <main
      className={"model-viewer gallery" + (full ? " expanded" : "")}
      ref={root}
      data-model={entry.key}
      data-range={range}
      data-character={item.acceptsEquipment ? displayed?.look.key : undefined}
      data-fitting-actor={displayed?.fitting?.actor}
      data-fitting-body={
        displayed?.fitting
          ? displayed.fitting.reused
            ? "reused"
            : "prepared"
          : undefined
      }
      data-equipped={displayed?.look.outfit.map((p) => p.provider).join(" ")}
      data-motion={!range && tab === "motion"}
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
          aria-label={"Favorite " + entry.name}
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
          {range && displayed && engine.current && (
            <>
              <button
                className="flight-exit"
                onClick={() => {
                  enterRange(false);
                }}
              >
                <Icon name="close" size={15} />
                Exit flight
              </button>
              <Suspense
                fallback={<div className="stage-info">Opening flight…</div>}
              >
                <RangePanel
                  supportsDamage={supportsDamage}
                  look={displayed.look}
                  representation={displayed.representation}
                  viewer={engine.current}
                  session={session}
                />
              </Suspense>
            </>
          )}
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
            <div className="light-modes treatment-controls">
              <button
                aria-pressed={options.context !== false}
                aria-label="Contextual scene"
                title={
                  options.context !== false
                    ? "Show the neutral inspection stage"
                    : "Show this model in context"
                }
                onClick={() => {
                  configure({ ...options, context: options.context === false });
                }}
              >
                Scene
              </button>
              <select
                aria-label="Rendering quality"
                title={
                  nativeAtCurrentLod
                    ? "Rendering and source texture resolution · " +
                      (displayed?.textureEdge ? `${String(displayed.textureEdge)} px currently loaded` : "loading")
                    : targetCard?.inspectionMapsLod
                      ? "Rendering quality · source texture maps require Near LOD"
                      : "Rendering quality · fixed source maps"
                }
                disabled={range}
                data-texture-edge={displayed?.textureEdge ?? 0}
                value={options.quality}
                onChange={(event) => {
                  const quality = event.currentTarget.value;
                  if (isViewingQuality(quality))
                    configure({ ...options, quality });
                }}
              >
                <option value="eco">Eco</option>
                <option value="standard">Standard</option>
                <option value="hd">HD</option>
                <option value="ultra">Ultra HD</option>
              </select>
            </div>
            <div className="light-modes detail-controls">
              <span aria-hidden="true">{streaming?"LOD auto":"LOD"}</span>
              <select
                aria-label="Mesh LOD"
                title={
                  availableLod
                    ? "Mesh level of detail · independent of rendering quality"
                    : "This model does not expose alternate mesh levels here"
                }
                value={shownLod}
                disabled={!availableLod || lodLocked || streaming}
                onChange={(event) => {
                  changeDetail(event.currentTarget.value);
                }}
              >
                {availableLod ? (
                  availableLod.options.map(({ value, label }) => (
                    <option key={value} value={String(value)}>
                      {label}
                    </option>
                  ))
                ) : (
                  <option value="">Single detail</option>
                )}
              </select>
            </div>
            {item.hasSpatial && <div className="light-modes detail-controls"><button className="compact-btn" role="switch" aria-checked={streaming} aria-label="Игровые чанки" title="Вкл.: LOD по расстоянию и конечный радиус. Выкл.: весь район, ручной уровень детализации." onClick={()=>{const next=!streamFlag;setStreamFlag(next);setStreamStats(emptyStats);try{localStorage.setItem("models.gameChunks",next?"on":"off");}catch{}}}>{streaming?"Чанки: вкл.":"Чанки: выкл."}</button></div>}
            {hasGeometry && (
              <div className="light-modes detail-controls">
                <span aria-hidden="true">Geometry</span>
                <select
                  aria-label="Geometry quality"
                  title="Mesh budget at the selected distance LOD, independent of materials"
                  value={geometry}
                  disabled={range || busy}
                  onChange={(event) => {
                    const next = event.currentTarget.value;
                    if (next === "eco" || next === "standard" || next === "high" || next === "ultra")
                      setGeometry(next);
                  }}
                >
                  <option value="eco">Eco</option>
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                  <option value="ultra">Ultra</option>
                </select>
              </div>
            )}
            <button
              className="flight-open"
              disabled={dirty || busy || pending}
              title={
                dirty || pending
                  ? "Regenerate your draft to enable flight"
                  : "Fly around the current model"
              }
              onClick={() => {
                choose(null);
                enterRange(true);
              }}
            >
              <Icon name="fly" size={17} /> Flight mode
            </button>
            <ModelGames
              builder={item.key}
              values={currentRecipe.values}
              geometryQuality={geometry}
              disabled={!resident || dirty || busy || pending || !!error}
              report={say}
            />
          </div>
          {!range && selection && displayed?.interactions && (
            <SelectedPartAction player={displayed.interactions} part={selection.part} place="preview" />
          )}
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
              {options.context !== false && tab !== "motion" && (
                <option value="scene">Scene view</option>
              )}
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
          <div
            className="stage-info"
            role="status"
            data-triangles={(displayed?.summary.triangles??0)+(displayed?.spatialPlan&&streaming?streamStats.triangles:0)}
              data-game-chunks={streaming?"on":item.hasSpatial?"off":undefined} data-stream-queued={streaming?streamStats.queued:undefined} data-stream-near={streaming?streamStats.near:undefined} data-stream-mid={streaming?streamStats.mid:undefined} data-stream-far={streaming?streamStats.far:undefined} data-stream-overview={streaming?String(streamStats.overview):undefined} data-stream-bytes={streaming?streamStats.bytes:undefined} data-stream-build-ms={streaming?streamStats.milliseconds:undefined} data-stream-builds={streaming?streamStats.builds:undefined} data-stream-errors={streaming?streamStats.errors:undefined}
          >
            {busy
              ? "Building…"
              : dirty
                ? "Draft not applied"
                 : streaming && displayed.spatialPlan ? streamStats.overview ? "Обзор района · облегчённая схема" : "Ячейки: "+streamStats.near+" Near · "+streamStats.mid+" Mid · "+streamStats.far+" Far"+(streamStats.queued?" · загрузка "+streamStats.queued:"") : displayed.summary.triangles.toLocaleString() + " triangles"}
          </div>
          <span className="stage-hint">
            Drag to orbit · Ctrl + drag or scroll to zoom · Right-drag to pan · Click a part
          </span>
        </section>
        <aside className="model-inspector" aria-label="Model inspector">
          <div
            className={
              "inspector-tabs" +
              (displayed?.player ? " with-rig" : "") +
              (canDress ? " with-outfit" : "") +
              (displayed?.interactions ? " with-interactions" : "")
            }
          >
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
            {displayed?.interactions && (
              <button
                aria-pressed={tab === "interact"}
                onClick={() => {
                  choose(null);
                  open("interact");
                  scroll.current?.scrollTo(0, 0);
                }}
              >
                Interact
              </button>
            )}
            {canDress && (
              <button
                aria-pressed={tab === "outfit"}
                onClick={() => {
                  choose(null);
                  open("outfit");
                  scroll.current?.scrollTo(0, 0);
                }}
              >
                Outfit
              </button>
            )}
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
                disabled={displayed.look.key !== item.key}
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
            {!range &&
              tab === "motion" &&
              displayed?.player &&
              displayed.look.key === item.key &&
              engine.current &&
              dock.current && (
                <Suspense fallback={<p>Loading animation providers…</p>}>
                  <MotionEditor
                    player={displayed.player}
                    viewer={engine.current}
                    session={session}
                    item={item}
                    values={displayed.look.values}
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
            {!range && tab === "interact" && displayed?.interactions && (
              <InteractionPanel player={displayed.interactions} />
            )}
            {tab === "animation" && displayed?.player && (
              <RigInspector player={displayed.player} camera={camera} />
            )}
            {tab === "outfit" && (
              <OutfitPanel
                catalog={catalog}
                cards={cards}
                look={look}
                active={selected?.provider ?? ""}
                select={select}
                apply={(next) => {
                  changeLook(next, true);
                }}
              />
            )}
            {(tab === "parameters" || tab === "outfit") && (
              <>
                {tab === "parameters" && (
                  <ModelPrompt
                    key={"prompt:" + item.key}
                    item={item}
                    values={look.values}
                    inputRevision={inputRevision}
                    session={session}
                    generate={(values) => {
                      editChecked(values, true);
                    }}
                  />
                )}
                {tab === "parameters" && !!look.outfit.length && (
                  <p className="outfit-notice">
                    Editing the body under your outfit. Clear the outfit to
                    restore built-in clothing controls.
                  </p>
                )}
                {(tab === "parameters" || worn) && (
                  <Parameters
                    key={"controls:" + editor.key}
                    item={editor}
                    values={controls}
                    omit={
                      look.outfit.length
                        ? editor.equipmentOmitFields
                        : undefined
                    }
                    apply={apply}
                    onInput={() => {
                      markInput((revision) => revision + 1);
                    }}
                  />
                )}
                <div className="config-io">
                  <button
                    onClick={() => {
                      save(
                        new Blob([JSON.stringify(saveLook(look), null, 2)], {
                          type: "application/json",
                        }),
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
                parts={streaming&&displayed.spatialPlan&&engine.current?engine.current.parts:displayed.parts}
                selection={selection}
                player={displayed.interactions}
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
          {(tab === "parameters" || tab === "outfit") && (
            <div className="apply-model">
              <DraftTools
                noControls={tab === "outfit" && !worn}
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
                  applyDraftTool(variation(editor, controls));
                }}
                reset={() => {
                  applyDraftTool(editor.presets[0]?.values ?? {});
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
                    submit({ look: { ...look }, detail: draftDetail.current });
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
