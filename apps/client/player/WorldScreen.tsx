import { lazy, memo, Suspense, useLayoutEffect, useState } from "react";
import type { InspectionRun } from "./inspector/run";
import { WorldPrompt } from "./WorldPrompt";
import { PresetLauncher, PresetLibrary } from "./examples/PresetLibrary";
import { PreviewExamples } from "./examples/PreviewExamples";
import type { PromptBridge } from "./WorldPrompt";
import { wirePlayer, type PlayerPresentation } from "./entry";
import { suspendPresentation } from "../rendering/presentation";
import { Icon } from "../ui/Icon";
import { WorkspaceHeader } from "../ui/Workspace";
import { FlightViewport } from "./FlightViewport";
import { RequirementDialog } from "./RequirementDialog";
import { ScoutTerrain } from "./ScoutTerrain";
import "./play.css";
import "./site-editor/editor.css";

const GeneratorInspector = lazy(() => import("./inspector/GeneratorInspector"));

/** The controls are intentionally uncontrolled. Draft bytes, validation and edit epochs
 * have a single owner even when an asynchronous view replaces the flight toolbar. */
const Authoring = memo(function Authoring({ bridge }: { readonly bridge: PromptBridge }) {
  /** Draw a new unsigned seed and invalidate pending reviews like a manual edit. */
  function randomize(): void {
    const field = document.getElementById("world-seed");
    if (!(field instanceof HTMLInputElement)) return;
    field.value = String(crypto.getRandomValues(new Uint32Array(1))[0]);
    field.dispatchEvent(new Event("input", { bubbles: true }));
    field.focus();
  }
  return (
    <>
      <form id="world-form">
        <div className="world-heading">
          <svg
            className="chart-fragment"
            viewBox="0 0 480 142"
            fill="none"
            stroke="currentColor"
            aria-hidden="true"
          >
            {Array.from({ length: 19 }, (_, i) => (
              <path
                key={i}
                transform={"translate(" + String(i * 3) + " " + String(i * 7) + ")"}
                strokeOpacity={i % 5 === 0 ? 0.35 : 0.15}
                d="M-48 75C46 124 95 62 144 45S217 64 282 -9S335 27 407 -25S448 -3 513 -68"
              />
            ))}
            <g transform="translate(391,74)">
              <circle r="32" strokeDasharray="1 4" strokeOpacity=".65" />
              <circle r="25" strokeOpacity=".5" />
              <path d="m6-21 1 34-9-9-12 3Z" fill="var(--surface)" />
              <path d="M6-21-2 4l-12 3Z" fill="currentColor" />
            </g>
          </svg>
          <h1>Explore a world</h1>
          <p>Describe your world, start with an example or set your own requirements.</p>
          <PresetLauncher />
        </div>
        <div className="world-setup">
          <div className="world-fields">
            <div className="world-type">
              <label htmlFor="world-capability">World type</label>
              <select id="world-capability" aria-label="World type" />
            </div>
            <div>
              <label htmlFor="world-seed">World seed</label>
              <div className="seed-input">
                <input
                  id="world-seed"
                  name="seed"
                  defaultValue="41017"
                  inputMode="numeric"
                  maxLength={39}
                  required
                />
                <button
                  type="button"
                  title="Randomize seed"
                  aria-label="Randomize seed"
                  onClick={randomize}
                >
                  <Icon name="seed" />
                </button>
              </div>
            </div>
          </div>
          <WorldPrompt bridge={bridge} />
          <fieldset id="basic-requirements">
            <legend>Requirements</legend>
            <div id="world-parameters"></div>
          </fieldset>
          <div id="edited-source" hidden>
            <p>
              Edited requirements are active. Changing the seed or world type starts a new draft.
            </p>
            <button id="edit-as-fields" type="button" hidden>
              Edit form fields
            </button>
            <button id="use-basic" type="button">
              Use basic form values
            </button>
          </div>

          <div className="author-actions">
            <button id="requirements-open" type="button">
              <Icon name="sliders" />
              Edit structured requirements
            </button>
            <button id="inspect-draft" type="button" aria-haspopup="dialog">
              <Icon name="search" size={18} /> Inspect draft
            </button>
            <button className="workspace-primary" id="world-create" type="submit">
              Generate world
              <Icon name="arrow" />
            </button>
          </div>
        </div>
        <aside className="world-tools" aria-label="World authoring tools">
          <details id="ready-examples">
            <summary>
              <Icon name="library" />
              <span>Ready-made examples</span>
            </summary>
            <PresetLauncher compact />
            <PreviewExamples />
            <div id="example-choices"></div>
            <p role="status" aria-label="Example status" id="example-status"></p>
          </details>
          <details id="text-tools" name="description-mode">
            <summary>
              <Icon name="text" />
              <span>Describe more requirements</span>
            </summary>
            <label htmlFor="intent-prompt">Additional requirements in your own words</label>
            <textarea
              id="intent-prompt"
              aria-describedby="intent-disclosure"
              rows={3}
              maxLength={4096}
              placeholder="For example, require at least two metres between the highest and lowest ground."
            ></textarea>
            <p id="intent-disclosure">
              Review sends your text, editable requirements and catalog terms to the translator
              configured by this host.
            </p>
            <div className="intent-actions">
              <button id="intent-review" type="button">
                Review interpretation
              </button>
              <button id="intent-cancel" type="button" hidden>
                Discard interpretation
              </button>
            </div>
            <p id="intent-status" role="status" aria-label="Interpretation status"></p>
            <section id="intent-result" aria-label="Reviewed requirements" hidden>
              <h2>Interpreted requirements</h2>
              <ul id="intent-items"></ul>
              <h3>Assumptions</h3>
              <ul id="intent-assumptions"></ul>
              <div className="intent-actions">
                <button id="intent-generate" type="button">
                  Generate reviewed world
                </button>
                <button id="intent-edit" type="button">
                  Edit interpreted JSON
                </button>
              </div>
            </section>
          </details>
          <details id="preset-tools">
            <summary>
              <Icon name="folder" />
              <span>Custom presets</span>
            </summary>
            <p>
              Save this seed and its requirements as a file, or open a preset to review it in a new
              world.
            </p>
            <button id="preset-download" type="button">
              Download custom preset
            </button>
            <label htmlFor="preset-file">Open preset file</label>
            <input id="preset-file" type="file" accept=".json,application/json" />
            <p id="preset-status" role="status" aria-label="Preset status"></p>
          </details>
          <details id="director-tools">
            <summary>
              <Icon name="code" />
              <span>Director JSON</span>
            </summary>
            <p>
              Build a request for the current seed and review or edit its requirements before
              generation.
            </p>
            <button id="world-build-json" type="button">
              Build JSON draft
            </button>
            <label htmlFor="world-json">World.Generate JSON</label>
            <textarea id="world-json" rows={9} spellCheck={false} disabled></textarea>
            <button id="world-generate-json" type="button" disabled>
              Generate from JSON
            </button>
          </details>
        </aside>
      </form>
      <PresetLibrary />
      <RequirementDialog />
    </>
  );
});

/** @returns One editor and one viewport for the lifetime of the route. Opening the
 * viewer keeps the editor mounted so typed fields and retry grants survive. */
export default function WorldScreen() {
  const [visible, expose] = useState<PlayerPresentation>();
  const [run, publish] = useState<InspectionRun>();
  const [inspector, show] = useState<"rules" | "overview" | InspectionRun>();
  const [bridge] = useState<PromptBridge>(() => ({}));
  useLayoutEffect(() => wirePlayer(expose, bridge, publish, show), [bridge]);
  // Cover the lazy import as well as the open dialog. Releasing the canvas is
  // independent of catalog success, a changed run, Escape or route disposal.
  const inspecting = inspector !== undefined;
  useLayoutEffect(() => {
    if (!inspecting) return;
    const canvas = document.getElementById("viewport");
    return canvas instanceof HTMLCanvasElement ? suspendPresentation(canvas) : undefined;
  }, [inspecting]);
  return (
    <main className="workspace world-screen">
      <WorkspaceHeader>
        <button
          type="button"
          className="rule-launch"
          onClick={() => {
            show("rules");
          }}
          aria-haspopup="dialog"
        >
          <Icon name="layers" size={18} /> Rule explorer
        </button>
        {run && (
          <button
            type="button"
            className="report-launch"
            onClick={() => {
              show("overview");
            }}
            aria-haspopup="dialog"
          >
            <Icon name="panel" size={18} /> Generation report
          </button>
        )}
      </WorkspaceHeader>
      {inspector && (
        <Suspense fallback={<span role="status">Opening inspector…</span>}>
          <GeneratorInspector
            start={typeof inspector === "string" ? inspector : "overview"}
            run={typeof inspector === "string" ? run : inspector}
            close={() => {
              show(undefined);
            }}
          />
        </Suspense>
      )}
      <Authoring bridge={bridge} />
      <FlightViewport flight={visible?.flight} hidden>
        <p id="status" role="status" aria-label="World status" aria-live="polite">
          Choose a world type and seed.
        </p>
        {visible?.scout && <ScoutTerrain control={visible.scout} />}
      </FlightViewport>
      <div className="world-actions">
        <button id="terrain-step" type="button" hidden disabled>
          View eastern terrain
        </button>
        <button id="world-save" type="button" hidden disabled>
          Save checkpoint
        </button>
        <button id="world-stop" type="button" hidden disabled>
          Cancel generation
        </button>
      </div>
      <p id="terrain-camera-hint" hidden />
      <p id="storage-status" role="status" aria-label="Checkpoint status" aria-live="polite" />
    </main>
  );
}
