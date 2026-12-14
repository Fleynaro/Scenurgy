import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "./capabilities/contract";
import type { EditablePlayerRequest } from "./capabilities/contract";
import { presetCards } from "./examples/result-manifest";
import { examples } from "./examples/catalog";
import type { PlayerExample } from "./examples/catalog";
import { resolvePlayerCatalog } from "./capabilities/registry";

/** @param bytes - Untrusted declarative input, packaged or supplied locally.
 * @returns Newly authorized, fully admitted draft. No provider has run yet. */
export async function rebindPlayerPreset(bytes: string): Promise<EditablePlayerRequest> {
  const codec = await import("@scenurgy/world-host/generation-presets");
  const preset = codec.readGenerationPreset(bytes);
  const suffix = crypto.randomUUID();
  const context = allocatePlayerDraft(preset.seed, suffix);
  // The file can name only a metadata digest. It never chooses a module, menu ID,
  // frame, continuity, World address or command idempotency key.
  const { capability } = await resolvePlayerCatalog(preset.lock, context);
  const { metadata, authority } = await capability.admission(context);
  const rebound = await preset.rebind(
    metadata,
    authority,
    parseDurableId("player:generate-" + suffix, ""),
  );
  return { capability, request: { ...context, ...rebound } };
}

/** @param readDraft - Validate current editable bytes, including any advanced Director fields.
 * @param install - Replace the visible editor only after successful readmission to a fresh root.
 * @param begin - Acquire a ticket fenced by all edits, competing file actions and generation.
 * @param finish - Release a still-current read, including failed admission.
 * @param current - True only for the latest ticket while the form remains active.
 * @param canSave - False while a visible text clause still requires explicit review/transfer. */
export function bindPresetFiles(
  readDraft: () => Promise<EditablePlayerRequest>,
  install: (draft: EditablePlayerRequest, example?: PlayerExample) => void,
  begin: (replacing: boolean) => number,
  finish: (ticket: number) => void,
  current: (ticket: number) => boolean,
  canSave: () => boolean,
): void {
  const save = document.querySelector("#preset-download"),
    file = document.querySelector("#preset-file"),
    status = document.querySelector("#preset-status");
  if (
    !(save instanceof HTMLButtonElement) ||
    !(file instanceof HTMLInputElement) ||
    !(status instanceof HTMLElement)
  )
    throw Error("Missing preset controls");
  /** @param name - Fixed operation; never log file names, content or user seeds.
   * @param prepare - Pure asynchronous preparation. Its returned synchronous action may
   * affect the DOM/download only after the final editor fence. Failures keep the prior draft.
   * @param output - Accessible feedback beside the originating control. */
  const run = async (
    name: "player.preset.import" | "player.preset.export" | "player.preset.example",
    prepare: () => Promise<() => void>,
    output: HTMLElement = status,
  ): Promise<void> => {
    const ticket = begin(name !== "player.preset.export");
    output.textContent = "";
    let telemetry: Telemetry | undefined, span: OperationObservation | undefined;
    let outcome: "ok" | "cancelled" | "error" = "error";
    try {
      const [observe, settings] = await Promise.all([
        import("@scenurgy/telemetry"),
        import("../diagnostics/telemetry-config"),
      ]);
      telemetry = new observe.Telemetry(
        "scenurgy.player",
        import.meta.env.DEV,
        settings.telemetryOptions(),
      );
      span = telemetry.observe(name);
      if (!current(ticket)) {
        outcome = "cancelled";
        return;
      }
      const apply = await prepare();
      if (!current(ticket)) {
        outcome = "cancelled";
        return;
      }
      apply();
      outcome = "ok";
    } catch (error) {
      if (current(ticket))
        output.textContent =
          error instanceof ContractFault
            ? "Preset rejected (" +
              error.code +
              ") at " +
              (error.path || "/") +
              ". " +
              error.message
            : "Could not use this preset. Check its JSON, installed catalog and current requirements.";
    } finally {
      finish(ticket);
      span?.finish(outcome);
      if (telemetry) void telemetry.shutdown();
    }
  };
  save.addEventListener("click", () => {
    if (!canSave()) {
      status.textContent =
        "Wait for preset loading to finish. For text, choose Edit interpreted JSON or close text input to save the current draft.";
      return;
    }
    void run("player.preset.export", async () => {
      const [{ capability, request }, codec] = await Promise.all([
        readDraft(),
        import("@scenurgy/world-host/generation-presets"),
      ]);
      const { metadata, authority } = await capability.admission(request);
      const bytes = await codec.exportGenerationPreset(request.command, metadata, authority);
      return () => {
        const url = URL.createObjectURL(new Blob([bytes], { type: "application/json" }));
        try {
          const link = document.createElement("a");
          link.href = url;
          link.download = "scenurgy-" + capability.id + "-" + request.seed.slice(0, 39) + ".json";
          link.click();
          status.textContent = "Custom preset ready to download.";
        } finally {
          // Defer release until the navigation task has acquired the Blob.
          setTimeout(() => {
            URL.revokeObjectURL(url);
          }, 0);
        }
      };
    });
  });
  const choices = document.querySelector("#example-choices"),
    feedback = document.querySelector("#example-status");
  if (!(choices instanceof HTMLElement) || !(feedback instanceof HTMLElement))
    throw Error("Missing example controls");
  // The legacy list and the illustrated library use exactly the same asynchronous
  // ticket, fresh authority and validation. A preview or a filter is never a load.
  const choose = (example: PlayerExample, output: HTMLElement): void => {
    void run(
      "player.preset.example",
      async () => {
        const draft = await rebindPlayerPreset(example.source);
        return () => {
          install(draft, example);
        };
      },
      output,
    );
  };
  const library = document.querySelector("#preset-library"),
    notice = document.querySelector("#library-status");
  if (library instanceof HTMLDialogElement && notice instanceof HTMLElement) {
    // Delegate because React remounts filtered cards. Only a known immutable UI
    // key may leave the dialog, never source text or a user-selected catalog.
    library.addEventListener("click", (event) => {
      if (!library.open || !(event.target instanceof Element)) return;
      const button = event.target.closest("button[data-load-preset]");
      if (!button || !library.contains(button)) return;
      const key = button.getAttribute("data-load-preset");
      const selected = presetCards.find(({ example }) => example.id === key);
      if (!selected) return;
      const preview = library.querySelector("dialog[open]");
      if (preview instanceof HTMLDialogElement) preview.close();
      library.close();
      choose(selected.example, notice);
    });
  }
  for (const example of examples) {
    const button = document.createElement("button");
    button.type = "button";
    const title = document.createElement("strong"),
      description = document.createElement("span");
    title.textContent = example.title;
    description.textContent = example.description;
    button.setAttribute("aria-label", example.title);
    button.append(title, description);
    button.addEventListener("click", () => {
      choose(example, feedback);
    });
    choices.append(button);
  }
  file.addEventListener("change", () => {
    const selected = file.files?.item(0);
    file.value = "";
    if (!selected) return;
    void run("player.preset.import", async () => {
      const codec = await import("@scenurgy/world-host/generation-presets");
      if (selected.size > codec.maxPresetBytes)
        throw new ContractFault("BudgetExceeded", "", "Preset exceeds 64 KiB");
      const draft = await rebindPlayerPreset(
        new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer()),
      );
      return () => {
        install(draft);
        status.textContent = "Preset loaded for review.";
      };
    });
  });
}
