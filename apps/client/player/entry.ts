import type { GenerationDecision } from "@scenurgy/generation";
import type { GenerationEvidence } from "@scenurgy/generation/planning";
import { readEvidence, type InspectionRun } from "./inspector/run";
import type { PromptBridge } from "./WorldPrompt";
import { ContractFault, parseWorldSeed } from "@scenurgy/contracts";
import type { Telemetry } from "@scenurgy/telemetry";
import type { CheckpointSlotStamp } from "../world/root-checkpoint-store";
import type * as Checkpoint from "./checkpoint";
import { bindRequirementDialog } from "./requirement-dialog";
import { bindPresetFiles } from "./preset-files";
import { bindTextReview } from "./text-review";
import { bindAmendment } from "./amendment";
import { retainedScoutControl, type RetainedScoutControl } from "./retained-scout-control";
import { bindCapabilityForm } from "./form";
import { PlayerPlanningFault, PlayerRefusal, renewPlayerDraft } from "./capabilities/contract";
import type {
  EditablePlayerRequest,
  PlayerCapability,
  PlayerDraftContext,
  PlayerFields,
  PlayerSource,
  PlayerView,
} from "./capabilities/contract";

type LaunchInput =
  | { readonly kind: "form"; readonly seed: string; readonly parameters: PlayerFields }
  | { readonly kind: "json"; readonly context: PlayerDraftContext; readonly text: string };
type Intent =
  | { readonly kind: "new"; readonly capability: PlayerCapability; readonly input: LaunchInput }
  | { readonly kind: "continue" };

/** A retired attempt cannot update the current page, even if a WASM or storage promise
 * resolves after AbortController fired. Each attempt owns exactly one projection and any workers it requested. */
interface Attempt {
  readonly signal: AbortController;
  telemetry?: Telemetry;
  view?: PlayerView;
  storage?: typeof Checkpoint;
  /** undefined means unavailable storage; null is an observed empty slot. */
  base?: CheckpointSlotStamp | null;
  /** Admitted Director input to return for editing if the launch never opens its view. */
  retry?: EditablePlayerRequest;
  /** Kept under the attempt fence so a late worker cannot replace the next report. */
  report?: InspectionRun;
  saving: boolean;
  /** A live or retired command claim is not representable in a checkpoint. */
  amending?: boolean;
}

/** Review is pure admission. Neither the form nor Director JSON may import a renderer or
 * start work before its host-appointed authority and raw wire bytes have been validated. */
function reviewNew(capability: PlayerCapability, input: LaunchInput) {
  return input.kind === "form"
    ? capability.author(input.seed, crypto.randomUUID(), input.parameters)
    : capability.review(input.context, input.text);
}

/** The viewer toolbar borrows presentation/read controls, never a World writer. */
export interface PlayerPresentation {
  readonly flight: PlayerView["flight"];
  readonly scout: RetainedScoutControl | undefined;
}

/** Mount the authoring controls once per route, keeping admitted drafts outside React renders.
 * @param expose - The visible renderer's inspection capability, cleared before shutdown.
 * @param prompt - Bridge to the React review panel for this editor lifetime.
 * @param publish - Replace the route's single visible diagnostic snapshot.
 * @param preview - Open an admitted draft independently from the last run.
 * @returns Retire a complete route, including in-flight reviews, workers and storage reads. */
export function wirePlayer(
  expose: (visible: PlayerPresentation | undefined) => void,
  prompt: PromptBridge,
  publish: (run: InspectionRun | undefined) => void,
  preview: (draft: InspectionRun) => void,
): () => void {
  const form = document.querySelector("#world-form");
  const inspectDraft = document.querySelector("#inspect-draft");
  const formGenerate = document.querySelector("#world-create");
  const seedField = document.querySelector("#world-seed");
  const basic = document.querySelector("#basic-requirements");
  const edited = document.querySelector("#edited-source");
  const useBasic = document.querySelector("#use-basic");
  const editFields = document.querySelector("#edit-as-fields");
  const selector = document.querySelector("#world-capability");
  const group = document.querySelector("#world-parameters");
  const jsonField = document.querySelector("#world-json");
  const buildJson = document.querySelector("#world-build-json");
  const generateJson = document.querySelector("#world-generate-json");
  const canvas = document.querySelector("#viewport");
  const status = document.querySelector("#status");
  const step = document.querySelector("#terrain-step");
  const save = document.querySelector("#world-save");
  const stop = document.querySelector("#world-stop");
  const hint = document.querySelector("#terrain-camera-hint");
  const storageStatus = document.querySelector("#storage-status");
  if (
    !(form instanceof HTMLFormElement) ||
    !(inspectDraft instanceof HTMLButtonElement) ||
    !(formGenerate instanceof HTMLButtonElement) ||
    !(seedField instanceof HTMLInputElement) ||
    !(basic instanceof HTMLFieldSetElement) ||
    !(edited instanceof HTMLElement) ||
    !(useBasic instanceof HTMLButtonElement) ||
    !(editFields instanceof HTMLButtonElement) ||
    !(selector instanceof HTMLSelectElement) ||
    !(group instanceof HTMLElement) ||
    !(jsonField instanceof HTMLTextAreaElement) ||
    !(buildJson instanceof HTMLButtonElement) ||
    !(generateJson instanceof HTMLButtonElement) ||
    !(canvas instanceof HTMLCanvasElement) ||
    !(status instanceof HTMLElement) ||
    !(step instanceof HTMLButtonElement) ||
    !(save instanceof HTMLButtonElement) ||
    !(stop instanceof HTMLButtonElement) ||
    !(hint instanceof HTMLElement) ||
    !(storageStatus instanceof HTMLElement)
  )
    throw Error("Missing player controls");

  let active: Attempt | undefined;
  let editEpoch = 0;
  let editorContext: { capability: PlayerCapability; context: PlayerDraftContext } | undefined;
  const authors = bindCapabilityForm(selector, group);
  let loadingPreset = false;
  let pendingText = false;
  let pendingCreation = false;

  // A matching seed says nothing about which draft is active. Both launch paths
  // must wait for admission, even when lazy catalog loading takes several frames.
  const syncLaunch = (): void => {
    inspectDraft.disabled = formGenerate.disabled = loadingPreset || pendingText || pendingCreation;
    generateJson.disabled = loadingPreset || pendingText || pendingCreation || !editorContext;
  };
  /** @param replacing - A file or example will replace the active draft if still current.
   * @returns Only this ticket can release the launch controls after an asynchronous read. */
  const nextEdit = (replacing = false): number => {
    loadingPreset = replacing;
    syncLaunch();
    return ++editEpoch;
  };

  /** @param advanced - A live edited draft can express obligations absent from the basic fields.
   * Show its authoritative source, rather than displaying stale defaults as current requirements. */
  const showEditedSource = (advanced: boolean): void => {
    basic.hidden = basic.disabled = advanced;
    edited.hidden = !advanced;
    const adapter = editorContext?.capability.editFields;
    editFields.hidden = !advanced || !adapter;
    if (adapter) editFields.textContent = adapter.label;
    buildJson.disabled = advanced;
  };

  /** A stale asynchronous review must not overwrite edits or reauthorize another root. */
  const retireEditor = (): void => {
    nextEdit();
    invalidateText();
    prompt.invalidate?.();
    invalidateRequirements();
    editorContext = undefined;
    showEditedSource(false);
    jsonField.disabled = true;
    syncLaunch();
    jsonField.value = "";
  };

  /** @param view - Exact opened view, never a copied camera or root. */
  const showView = (view: PlayerView) => {
    expose({ flight: view.flight, scout: retainedScoutControl(view) });
  };

  /** @param state - Owning attempt. @param message - Visible result, omitted during page exit. */
  const close = (state: Attempt, message?: string): void => {
    if (active !== state) return;
    active = undefined;
    expose(undefined);
    // Abort before terminating the pool or releasing the viewer. All asynchronous completion
    // paths test the same fence before installing or updating controls.
    state.signal.abort();
    state.view?.dispose();
    status.dataset.visualReady = "false";
    status.dataset.collisionReady = "false";
    if (state.telemetry) void state.telemetry.shutdown();
    canvas.style.removeProperty("visibility");
    canvas.hidden = hint.hidden = step.hidden = save.hidden = stop.hidden = true;
    step.disabled = save.disabled = stop.disabled = true;
    form.hidden = false;
    const retry = state.retry;
    if (retry) {
      delete state.retry;
      delete status.dataset.requestHash;
      const draft = renewPlayerDraft(retry.request);
      installEditor(retry.capability, draft.context, draft.command);
    }
    if (message !== undefined)
      status.textContent = message + (retry ? " Your requirements are open in Director JSON." : "");
  };

  /** @param intent - Explicit create/continue choice. No background terrain startup occurs. */
  const open = async (intent: Intent): Promise<void> => {
    if (active || loadingPreset) return;
    invalidateRequirements();
    invalidateText();
    prompt.invalidate?.();
    nextEdit();
    const state: Attempt = { signal: new AbortController(), saving: false };
    const decisions: GenerationDecision[] = [];
    active = state;
    publish(undefined);
    const { signal } = state.signal;
    form.hidden = true;
    window.scrollTo(0, 0);
    // Do not let stale terrain contact/mesh diagnostics leak into a different projection.
    for (const name of status.getAttributeNames())
      if (name.startsWith("data-")) status.removeAttribute(name);
    stop.hidden = false;
    stop.disabled = false;
    stop.textContent = "Cancel generation";
    storageStatus.textContent = "";
    status.textContent = intent.kind === "new" ? "Generating world…" : "Opening checkpoint…";
    try {
      // Parse and admit new draft bytes before requesting renderer or worker modules.
      // Opening an absent/unreadable checkpoint likewise does not need either resource.
      const reviewed =
        intent.kind === "new" ? await reviewNew(intent.capability, intent.input) : undefined;
      if (active !== state) return;
      if (reviewed && intent.kind === "new") {
        state.report = {
          phase: "Generating",
          trace: decisions,
          installation: intent.capability.id,
          title: intent.capability.title,
          seed: reviewed.seed,
          request: reviewed,
          ...(reviewed.ir && { lock: reviewed.ir.catalog }),
        };
        publish(state.report);
      }
      const [storage, observe, settings] = await Promise.all([
        import("./checkpoint"),
        import("@scenurgy/telemetry"),
        import("../diagnostics/telemetry-config"),
      ]);
      if (active !== state) return;
      state.storage = storage;
      state.telemetry = new observe.Telemetry(
        "scenurgy.player",
        import.meta.env.DEV,
        settings.telemetryOptions(),
      );
      const instrument = (phase: string) => {
        if (!state.telemetry) throw Error("Player telemetry not initialized");
        return state.telemetry.observe(phase);
      };

      let source: PlayerSource, capability: PlayerCapability;
      if (intent.kind === "continue") {
        const prior = await storage.restorePlayerWorld(instrument);
        if (active !== state) return;
        if (!prior) {
          close(state, "No saved world yet. Generate a world first.");
          return;
        }
        const continuation = prior.capability.checkpointContinuation === true;
        if (continuation) state.base = prior.stamp;
        source = {
          kind: "restored",
          journal: prior.journal,
          ...(continuation && { checkpointWritable: true as const }),
          ...(prior.viewpoint && { viewpoint: prior.viewpoint }),
          ...(prior.simulation && { simulation: prior.simulation }),
        };
        capability = prior.capability;
        storageStatus.textContent = continuation
          ? "Checkpoint opened. Save to keep new interactions."
          : "Checkpoint opened. Exploration does not change the saved World.";
      } else {
        try {
          state.base = await storage.readPlayerSlot(instrument);
        } catch {
          // Do not reinterpret failed storage as an empty slot: exploration still works,
          // but offering replacement without knowing the old handle would be unsafe.
          storageStatus.textContent = "Checkpoint storage is unavailable. You can still explore.";
        }
        if (active !== state) return;
        if (!reviewed) throw Error("No admitted World request");
        capability = intent.capability;
        source = { kind: "fresh", request: reviewed };
        status.dataset.requestHash = reviewed.hash;
        // The editor's fresh root was consumed by this attempt. A retry uses a newly
        // allocated root rather than creating another writer for a published identity.
        if (intent.input.kind === "json") state.retry = { capability, request: reviewed };
        retireEditor();
      }

      canvas.setAttribute("aria-label", capability.viewportLabel);
      canvas.hidden = false;
      let evidence: GenerationEvidence | undefined;
      const inspect = (value: GenerationEvidence) => {
        if (active === state && !signal.aborted) evidence = value;
      };
      const telemetry = state.telemetry;
      const view = await capability.open(
        source,
        {
          canvas,
          status,
          step,
          inspect,
          trace: (decision) => {
            if (active === state && !signal.aborted) decisions.push(decision);
          },
        },
        state.telemetry,
        signal,
      );
      if (active !== state) {
        view.dispose();
        return;
      }
      state.view = view;
      const head = view.journal.head();
      const restored = source.kind === "restored";
      state.report = {
        installation: capability.id,
        title: capability.title,
        phase: restored ? "Restored" : "Committed",
        ...(decisions.length && { trace: decisions.slice() }),
        seed: head.seed,
        revision: head.revision,
        lock: head.catalog,
        ...(reviewed && { request: reviewed }),
        evidence: readEvidence(view.journal, evidence, restored),
      };
      publish(state.report);
      showView(view);
      delete state.retry;
      hint.textContent = capability.cameraHint;
      hint.hidden = false;
      stop.textContent = "Close world";
      // Save is offered only after a real visible World and a known local slot state.
      if (
        (intent.kind === "new" || (source.kind === "restored" && source.checkpointWritable)) &&
        state.base !== undefined
      ) {
        save.hidden = false;
        save.disabled = false;
        save.textContent = state.base === null ? "Save checkpoint" : "Replace checkpoint";
      }
      /** @param displayed - Verified view with a fresh approval port for its current head. */
      const bindLiveAmendment = (displayed: PlayerView) => {
        if (intent.kind !== "new" || !displayed.amendment || !step.parentElement) return;
        const { journal } = displayed;
        let readback: GenerationEvidence | undefined;
        let before: ReturnType<typeof journal.snapshot> | undefined,
          previousReport: InspectionRun | undefined,
          previousSource: string | undefined,
          previousHash: string | undefined;
        // Receipts can advance without a geometric change. Compare the entire
        // original read view and writer/semantic coordinates, not cursor equality.
        const unchanged = () => {
          const { head, view } = journal.snapshot();
          const prior = before?.head;
          return (
            prior &&
            view === before?.view &&
            head.world === prior.world &&
            head.timeline === prior.timeline &&
            head.catalog === prior.catalog &&
            head.writerEpoch === prior.writerEpoch &&
            head.revision === prior.revision &&
            head.nextSequence === prior.nextSequence
          );
        };
        bindAmendment(displayed.amendment, {
          parent: step.parentElement,
          signal,
          reserve() {
            if (active !== state || state.saving || state.amending || state.view !== displayed)
              return false;
            before = journal.snapshot();
            previousReport = state.report;
            previousSource = status.dataset.worldSource;
            previousHash = status.dataset.requestHash;
            state.amending = true;
            save.disabled = true;
            storageStatus.textContent = "";
            decisions.length = 0;
            delete state.report;
            publish(undefined);
            expose(undefined);
            return true;
          },
          retire() {
            // The old flight, signed observer and navigation are pinned to their original
            // revision. Never point them at the new head, even while a shader is loading.
            delete state.view;
            displayed.dispose();
            for (const key of status.getAttributeNames())
              if (key.startsWith("data-")) status.removeAttribute(key);
            status.dataset.visualReady = status.dataset.collisionReady = "false";
            status.textContent = "View unavailable until the updated World is verified.";
            canvas.style.visibility = "hidden";
            hint.hidden = true;
          },
          project(refusal) {
            if (refusal && !unchanged()) throw Error("Refusal changed the World");
            // Verify the same journal using the recovery path. This route still
            // owns the live writer and can offer a new review after display succeeds.
            readback = undefined;
            return capability.open(
              { kind: "restored", journal, continueLiveEdits: true },
              {
                canvas,
                status,
                step,
                inspect: (value) => {
                  if (active === state && !signal.aborted) readback = value;
                },
                trace: (decision) => {
                  if (active === state && !signal.aborted) decisions.push(decision);
                },
              },
              telemetry,
              signal,
            );
          },
          install(next, request, refusal) {
            if (refusal && !unchanged()) {
              next.dispose();
              close(state, "The World changed. Close without replacing the saved checkpoint.");
              return;
            }
            const updated = journal.head();
            state.view = next;
            status.dataset.worldSource = refusal ? (previousSource ?? "fresh") : "amended";
            if (!refusal) status.dataset.requestHash = request.hash;
            else if (previousHash) status.dataset.requestHash = previousHash;
            canvas.style.removeProperty("visibility");
            hint.hidden = false;
            if (refusal) {
              // Keep the committed request; a classified rejection is never an
              // installed result or a replacement command in the inspector.
              if (previousReport) state.report = previousReport;
              status.textContent = refusal + " No change committed.";
            } else
              state.report = {
                installation: capability.id,
                title: capability.title,
                phase: "Committed",
                trace: decisions.slice(),
                seed: updated.seed,
                revision: updated.revision,
                lock: updated.catalog,
                request,
                evidence: readEvidence(journal, readback, false),
              };
            state.amending = false;
            publish(state.report);
            showView(next);
            save.disabled = state.base === undefined;
            bindLiveAmendment(next);
          },
        });
      };
      bindLiveAmendment(view);
    } catch (error) {
      if (active !== state) return;
      console.error(error);
      const notice =
        intent.kind === "continue"
          ? "Could not open the saved world."
          : error instanceof PlayerPlanningFault
            ? error.message
            : error instanceof ContractFault
              ? "Request rejected at " + error.path + "."
              : "Could not generate world with those requirements. The saved checkpoint was not changed.";
      if (intent.kind === "new") {
        publish({
          installation: intent.capability.id,
          title: intent.capability.title,
          seed: intent.input.kind === "form" ? intent.input.seed : intent.input.context.seed,
          ...state.report,
          phase: "Stopped",
          notice: error instanceof PlayerRefusal ? error.message : notice,
        });
      }
      close(state, notice);
    }
  };

  /** Snapshot the one current editable request before preparing any detached result. */
  const readDraft = async (): Promise<EditablePlayerRequest> => {
    if (active || (!editorContext && !form.reportValidity())) throw Error("Invalid active form");
    const capability = editorContext?.capability ?? authors.current();
    // An explicitly edited JSON draft remains the base for additive translation. A new
    // form context always comes from this capability and never from parsed editor fields.
    const request = editorContext
      ? await capability.review(editorContext.context, jsonField.value)
      : await capability.author(seedField.value, crypto.randomUUID(), authors.values());
    return { capability, request };
  };
  /** @param capability - Independently selected installation. @param context - Freshly granted root.
   * @param command - Editable source bytes kept verbatim and readmitted on each use.
   * @param showJson - Explicit JSON handoff versus a structured edit ready for ordinary generation. */
  const installEditor = (
    capability: PlayerCapability,
    context: PlayerDraftContext,
    command: string,
    showJson = true,
  ): void => {
    retireEditor();
    editorContext = { capability, context };
    showEditedSource(true);
    jsonField.value = command;
    jsonField.disabled = false;
    syncLaunch();
    const details = jsonField.closest("details");
    if (details && showJson) details.open = true;
    const text = document.querySelector("#text-tools");
    if (text instanceof HTMLDetailsElement) text.open = false;
    if (showJson) jsonField.focus();
    else formGenerate.focus();
  };
  const invalidateText = bindTextReview(
    readDraft,
    (pending) => {
      pendingText = pending;
      syncLaunch();
    },
    ({ capability, request }, command) => {
      void open({
        kind: "new",
        capability,
        input: { kind: "json", context: request, text: command },
      });
    },
    ({ capability, request }, command) => {
      installEditor(capability, request, command);
      status.textContent = "Edit the interpreted request before generating.";
    },
  );
  prompt.editor = {
    current: authors.installed,
    seed: () => seedField.value,
    pending: (blocked) => {
      pendingCreation = blocked;
      syncLaunch();
    },
    accept: (offer, generate) => {
      if (active || loadingPreset) return;
      selector.value = offer.capability.id;
      retireEditor();
      authors.update(offer.values, { capability: offer.capability });
      if (generate) {
        void open({
          kind: "new",
          capability: offer.capability,
          input: { kind: "json", context: offer.request, text: offer.request.command },
        });
      } else if (offer.values) {
        status.textContent = "New requirements loaded. Review or adjust them before generation.";
        basic.querySelector<HTMLElement>("input,select,[role=grid]")?.focus();
      } else {
        installEditor(offer.capability, offer.request, offer.request.command);
        status.textContent = "Director requirements ready to edit.";
      }
    },
  };
  const invalidateRequirements = bindRequirementDialog(
    readDraft,
    (draft) => {
      installEditor(draft.capability, draft.request, draft.request.command, false);
      status.textContent = "Changes applied to the current draft. Ready to generate or edit again.";
      if (draft.capability.editFields?.link) reopenForm(true);
    },
    () => !formGenerate.disabled,
  );
  bindPresetFiles(
    readDraft,
    (draft, example) => {
      // Switching to the installed capability refreshes its form controls. The advanced
      // imported bytes remain the active draft until the user explicitly edits those fields.
      selector.value = draft.capability.id;
      selector.dispatchEvent(new Event("change"));
      seedField.value = draft.request.seed;
      seedField.setCustomValidity("");
      installEditor(draft.capability, draft.request, draft.request.command, !example);
      const gallery = document.querySelector("#ready-examples");
      if (gallery instanceof HTMLDetailsElement) gallery.open = false;
      status.textContent = example
        ? example.title + " ready. Generate the world or edit its requirements."
        : "Review the imported JSON before generating. Changing a form requirement starts a new draft.";
    },
    nextEdit,
    (ticket) => {
      if (ticket !== editEpoch) return;
      loadingPreset = false;
      syncLaunch();
    },
    (ticket) => !active && ticket === editEpoch,
    () => !formGenerate.disabled,
  );
  form.addEventListener("input", () => {
    invalidateRequirements();
    nextEdit();
  });
  jsonField.addEventListener("input", () => {
    invalidateText();
    prompt.invalidate?.();
    if (editorContext) showEditedSource(true);
  });
  /** @param automatic - Structured Apply may keep the map open without changing focus.
   * Plain JSON edits still require explicit review. A stale async check never replaces
   * authoritative bytes, field edits or the recipient chosen by a subsequent import. */
  const reopenForm = (automatic: boolean): void => {
    const editor = editorContext,
      adapter = editor?.capability.editFields;
    if (active || !editor || !adapter) return;
    const ticket = nextEdit();
    void editor.capability
      .review(editor.context, jsonField.value)
      .then(async (request) => {
        const values = await adapter.recover(request);
        if (values) return { values };
        const linked = await adapter.link?.(request);
        return { values: linked?.fields, linked };
      })
      .then(({ values, linked }) => {
        if (active || ticket !== editEpoch || editor !== editorContext) return;
        if (!values) {
          if (automatic) return;
          status.textContent =
            "This request uses requirements outside the sketch controls. Edit it with structured requirements or Director JSON.";
          return;
        }
        authors.reopen(values, {
          capability: editor.capability,
          ...(linked && { fields: linked }),
        });
        retireEditor();
        status.textContent = linked
          ? "Spatial sketch and linked requirements are both active."
          : "Spatial sketch opened with the reviewed requirements.";
        if (!automatic) group.querySelector<HTMLElement>("[role=grid]")?.focus();
      })
      .catch((error: unknown) => {
        if (automatic || active || ticket !== editEpoch || editor !== editorContext) return;
        status.textContent =
          error instanceof ContractFault
            ? "Request rejected at " + (error.path || "/") + "."
            : "Could not open this request in the form.";
      });
  };
  editFields.addEventListener("click", () => {
    reopenForm(false);
  });
  useBasic.addEventListener("click", () => {
    retireEditor();
    status.textContent = "Basic form values restored.";
    basic.querySelector<HTMLElement>("input, select")?.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (formGenerate.disabled) return;
    seedField.setCustomValidity("");
    try {
      parseWorldSeed(seedField.value);
      if (editorContext) {
        void open({
          kind: "new",
          capability: editorContext.capability,
          input: { kind: "json", context: editorContext.context, text: jsonField.value },
        });
        return;
      }
      void open({
        kind: "new",
        capability: authors.current(),
        input: { kind: "form", seed: seedField.value, parameters: authors.values() },
      });
    } catch {
      seedField.setCustomValidity("Use a nonnegative whole-number seed without leading zeros.");
      seedField.reportValidity();
    }
  });
  seedField.addEventListener("input", () => {
    seedField.setCustomValidity("");
    retireEditor();
  });
  selector.addEventListener("change", () => {
    retireEditor();
    prompt.invalidate?.(true);
  });
  group.addEventListener("input", retireEditor);
  group.addEventListener("change", retireEditor);
  // Preview uses the same input as Generate world. Never publish a stale
  // interpretation, replace the previous report or allocate a writer.
  inspectDraft.addEventListener("click", () => {
    const epoch = editEpoch;
    if (active || inspectDraft.disabled) return;
    void readDraft()
      .then(({ capability, request }) => {
        if (active || epoch !== editEpoch) return;
        preview({
          installation: capability.id,
          title: capability.title,
          seed: request.seed,
          phase: "Draft",
          request,
          ...(request.ir && { lock: request.ir.catalog }),
        });
      })
      .catch((error: unknown) => {
        if (active || epoch !== editEpoch) return;
        status.textContent =
          error instanceof ContractFault
            ? "Request rejected at " + error.path + "."
            : "Check the seed and world requirements.";
      });
  });
  buildJson.addEventListener("click", () => {
    if (active || !form.reportValidity()) return;
    retireEditor();
    const ticket = editEpoch,
      capability = authors.current();
    void capability
      .author(seedField.value, crypto.randomUUID(), authors.values())
      .then((reviewed) => {
        if (active || ticket !== editEpoch) return;
        invalidateText();
        prompt.invalidate?.();
        editorContext = {
          capability,
          context: { seed: reviewed.seed, identity: reviewed.identity },
        };
        jsonField.value = reviewed.command;
        jsonField.disabled = false;
        syncLaunch();
        status.textContent = "Draft ready to review. No World has been generated.";
        jsonField.focus();
      })
      .catch((error: unknown) => {
        if (active || ticket !== editEpoch) return;
        status.textContent =
          error instanceof ContractFault
            ? "Request rejected at " + error.path + "."
            : "Check the seed and world requirements.";
      });
  });
  generateJson.addEventListener("click", () => {
    if (active || !editorContext) return;
    void open({
      kind: "new",
      capability: editorContext.capability,
      input: { kind: "json", context: editorContext.context, text: jsonField.value },
    });
  });
  stop.addEventListener("click", () => {
    const state = active;
    if (!state) return;
    if (!state.view && state.report) publish({ ...state.report, phase: "Cancelled" });
    close(
      state,
      state.view ? "World closed. You can generate another seed." : "World generation cancelled.",
    );
    if (!editorContext) seedField.focus();
  });
  save.addEventListener("click", () => {
    const state = active;
    if (
      !state?.view ||
      !state.storage ||
      state.base === undefined ||
      state.saving ||
      state.amending
    )
      return;
    const { journal } = state.view,
      expected = state.base;
    const instrument = state.telemetry;
    if (!instrument) return;
    state.saving = true;
    save.disabled = true;
    storageStatus.textContent = "Saving checkpoint…";
    void state.storage
      .savePlayerWorld(
        journal,
        expected,
        (phase) => instrument.observe(phase),
        state.view.viewpoint?.(),
        state.view.simulation?.(),
      )
      .then((stored) => {
        if (active !== state) return;
        if (stored === undefined) {
          storageStatus.textContent =
            "Another tab changed the checkpoint. Open Continue before replacing it.";
          return;
        }
        state.base = stored;
        save.textContent = "Replace checkpoint";
        storageStatus.textContent = "Checkpoint saved.";
      })
      .catch((error: unknown) => {
        if (active !== state) return;
        console.error(error);
        storageStatus.textContent =
          "Checkpoint could not be saved. Any previous checkpoint was kept.";
      })
      .finally(() => {
        if (active !== state) return;
        state.saving = false;
        save.disabled = false;
      });
  });
  const lifetime = new AbortController();
  const retire = (): void => {
    invalidateRequirements();
    invalidateText();
    prompt.invalidate?.();
    nextEdit();
    if (active) close(active);
  };
  window.addEventListener("pagehide", retire, { signal: lifetime.signal });
  window.addEventListener(
    "pageshow",
    (event) => {
      // A restored page must never show GPU state belonging to the retired document.
      if (event.persisted) status.textContent = "World closed. You can generate another seed.";
    },
    { signal: lifetime.signal },
  );

  const route = new URLSearchParams(location.search);
  if (route.get("continue") === "1") void open({ kind: "continue" });
  else {
    // Select only an existing trusted form. Navigating never submits a command.
    const choice = route.get("type");
    if (choice && Array.from(selector.options).some((o) => o.value === choice)) {
      selector.value = choice;
      prompt.invalidate?.(true);
      authors.update();
    }
  }
  return () => {
    delete prompt.editor;
    lifetime.abort();
    retire();
  };
}
