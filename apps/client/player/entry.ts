import { ContractFault, parseWorldSeed } from "@scenurgy/contracts";
import type { WorldSeed } from "@scenurgy/contracts";
import type { ComputePool } from "../compute/compute-pool";
import type { Telemetry } from "@scenurgy/telemetry";
import type { openTerrainWindow, TerrainWindowSource } from "../terrain/terrain-view";
import type { CheckpointSlot } from "../world/root-checkpoint-store";
import type * as TerrainCheckpoint from "./terrain-checkpoint";
import type { TerrainDraftContext, TerrainFormInput } from "./terrain-request";

type ReadyTerrain = Awaited<ReturnType<typeof openTerrainWindow>>;
type LaunchInput =
  | { readonly kind: "form"; readonly inputs: TerrainFormInput }
  | { readonly kind: "json"; readonly context: TerrainDraftContext; readonly text: string };
type Intent = { readonly kind: "new"; readonly input: LaunchInput } | { readonly kind: "continue" };

/** A retired attempt cannot update the current page, even if a WASM or storage promise
 * resolves after AbortController fired. Each attempt owns exactly one renderer and pool. */
interface Attempt {
  readonly signal: AbortController;
  readonly intent: Intent;
  pool?: ComputePool;
  telemetry?: Telemetry;
  view?: ReadyTerrain;
  storage?: typeof TerrainCheckpoint;
  /** undefined means unavailable storage; null is an observed empty slot. */
  base?: Pick<CheckpointSlot, "digest" | "generation"> | null;
  saving: boolean;
}

/** @param input - Detached form fields or original director bytes. @returns Shared admission result. */
async function reviewNew(input: LaunchInput) {
  const authoring = await import("./terrain-request");
  return input.kind === "form"
    ? authoring.authorTerrainRequest(input.inputs, crypto.randomUUID())
    : authoring.reviewTerrainRequest(input.context, input.text);
}

/** Start at the normal player route, without the diagnostic probe or its fixed inputs. */
function wirePlayer(): void {
  const form = document.querySelector("#world-form");
  const seedField = document.querySelector("#world-seed");
  const relief = document.querySelector("#world-relief");
  const unit = document.querySelector("#world-relief-unit");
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
    !(seedField instanceof HTMLInputElement) ||
    !(relief instanceof HTMLInputElement) ||
    !(unit instanceof HTMLSelectElement) ||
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
  let editorContext: TerrainDraftContext | undefined;

  /** @returns Detached typed form data, captured before any async generation work begins. */
  const fields = (): TerrainFormInput => ({
    seed: seedField.value,
    relief: relief.value,
    unit: unit.value,
  });

  /** A stale asynchronous review must not overwrite edits or reauthorize another root. */
  const retireEditor = (): void => {
    editEpoch++;
    editorContext = undefined;
    jsonField.disabled = true;
    generateJson.disabled = true;
    jsonField.value = "";
  };

  /** @param state - Owning attempt. @param message - Visible result, omitted during page exit. */
  const close = (state: Attempt, message?: string): void => {
    if (active !== state) return;
    active = undefined;
    // Abort before terminating the pool or releasing the viewer. All asynchronous completion
    // paths test the same fence before installing or updating controls.
    state.signal.abort();
    state.view?.dispose();
    state.pool?.dispose();
    if (state.telemetry) void state.telemetry.shutdown();
    canvas.hidden = hint.hidden = step.hidden = save.hidden = stop.hidden = true;
    step.disabled = save.disabled = stop.disabled = true;
    form.hidden = false;
    if (message !== undefined) status.textContent = message;
  };

  /** @param intent - Explicit create/continue choice. No background terrain startup occurs. */
  const open = async (intent: Intent): Promise<void> => {
    if (active) return;
    editEpoch++;
    const state: Attempt = { intent, signal: new AbortController(), saving: false };
    active = state;
    const { signal } = state.signal;
    form.hidden = true;
    delete status.dataset.requestHash;
    stop.hidden = false;
    stop.disabled = false;
    stop.textContent = "Cancel generation";
    storageStatus.textContent = "";
    status.textContent = intent.kind === "new" ? "Generating terrain…" : "Opening checkpoint…";
    try {
      // Parse and admit new draft bytes before requesting renderer or worker modules.
      // Opening an absent/unreadable checkpoint likewise does not need either resource.
      const reviewed = intent.kind === "new" ? await reviewNew(intent.input) : undefined;
      if (active !== state) return;
      const [storage, observe, settings] = await Promise.all([
        import("./terrain-checkpoint"),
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

      let source: TerrainWindowSource, seed: WorldSeed;
      if (intent.kind === "continue") {
        const prior = await storage.restorePlayerTerrain(instrument);
        if (active !== state) return;
        if (!prior) {
          close(state, "No saved world yet. Generate a world first.");
          return;
        }
        source = { kind: "restored", journal: prior };
        seed = prior.head().seed;
        // Preview camera input does not write World state. This first slice restores a
        // historical root as a fork but does not publish new checkpoint format for forks.
        storageStatus.textContent =
          "Checkpoint opened. Terrain exploration does not change the saved World.";
      } else {
        try {
          state.base = await storage.readPlayerTerrainSlot(instrument);
        } catch {
          // Do not reinterpret failed storage as an empty slot: exploration still works,
          // but offering replacement without knowing the old handle would be unsafe.
          storageStatus.textContent = "Checkpoint storage is unavailable. You can still explore.";
        }
        if (active !== state) return;
        if (!reviewed) throw Error("No admitted terrain request");
        source = { kind: "fresh", identity: reviewed.identity, command: reviewed.command };
        seed = reviewed.seed;
        status.dataset.requestHash = reviewed.hash;
        // The editor's fresh root was consumed by this attempt. A retry uses a newly
        // allocated root rather than creating another writer for a published identity.
        retireEditor();
      }

      const [compute, terrain] = await Promise.all([
        import("../compute/compute-browser"),
        import("../terrain/terrain-view"),
      ]);
      if (active !== state) return;
      state.pool = compute.createBrowserComputePool();
      canvas.hidden = false;
      const view = await terrain.openTerrainWindow(
        { canvas, status, step },
        seed,
        state.pool,
        state.telemetry,
        signal,
        source,
      );
      if (active !== state) {
        view.dispose();
        return;
      }
      state.view = view;
      hint.hidden = false;
      stop.textContent = "Close world";
      // Save is offered only after a real visible World and a known local slot state.
      if (intent.kind === "new" && state.base !== undefined) {
        save.hidden = false;
        save.disabled = false;
        save.textContent = state.base === null ? "Save checkpoint" : "Replace checkpoint";
      }
    } catch (error) {
      if (active !== state) return;
      console.error(error);
      close(
        state,
        intent.kind === "continue"
          ? "Could not open the saved world."
          : error instanceof ContractFault
            ? "Request rejected at " + error.path + "."
            : "Could not generate terrain with those requirements. The saved checkpoint was not changed.",
      );
    }
  };

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    seedField.setCustomValidity("");
    try {
      parseWorldSeed(seedField.value);
      void open({ kind: "new", input: { kind: "form", inputs: fields() } });
    } catch {
      seedField.setCustomValidity("Use a nonnegative whole-number seed without leading zeros.");
      seedField.reportValidity();
    }
  });
  seedField.addEventListener("input", () => {
    seedField.setCustomValidity("");
    retireEditor();
  });
  relief.addEventListener("input", retireEditor);
  unit.addEventListener("change", retireEditor);
  buildJson.addEventListener("click", () => {
    if (active || !form.reportValidity()) return;
    retireEditor();
    const ticket = editEpoch,
      snapshot = fields();
    void import("./terrain-request")
      .then((authoring) => authoring.authorTerrainRequest(snapshot, crypto.randomUUID()))
      .then((reviewed) => {
        if (active || ticket !== editEpoch) return;
        editorContext = { seed: reviewed.seed, identity: reviewed.identity };
        jsonField.value = reviewed.command;
        jsonField.disabled = false;
        generateJson.disabled = false;
        status.textContent = "Draft ready to review. No World has been generated.";
        jsonField.focus();
      })
      .catch((error: unknown) => {
        if (active || ticket !== editEpoch) return;
        status.textContent =
          error instanceof ContractFault
            ? "Request rejected at " + error.path + "."
            : "Check the seed and minimum relief.";
      });
  });
  generateJson.addEventListener("click", () => {
    if (active || !editorContext) return;
    void open({
      kind: "new",
      input: { kind: "json", context: editorContext, text: jsonField.value },
    });
  });
  stop.addEventListener("click", () => {
    const state = active;
    if (!state) return;
    close(
      state,
      state.view ? "World closed. You can generate another seed." : "World generation cancelled.",
    );
    seedField.focus();
  });
  save.addEventListener("click", () => {
    const state = active;
    if (!state?.view || !state.storage || state.base === undefined || state.saving) return;
    const { journal } = state.view,
      expected = state.base;
    const instrument = state.telemetry;
    if (!instrument) return;
    state.saving = true;
    save.disabled = true;
    storageStatus.textContent = "Saving checkpoint…";
    void state.storage
      .savePlayerTerrain(journal, expected, (phase) => instrument.observe(phase))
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
  window.addEventListener("pagehide", () => {
    if (active) close(active);
  });
  window.addEventListener("pageshow", (event) => {
    // A restored page must never show GPU state belonging to the retired document.
    if (event.persisted) status.textContent = "World closed. You can generate another seed.";
  });

  if (new URLSearchParams(location.search).get("continue") === "1") void open({ kind: "continue" });
}
wirePlayer();
