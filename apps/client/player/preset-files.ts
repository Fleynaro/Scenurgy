import type { OperationObservation, Telemetry } from "@scenurgy/telemetry";
import { ContractFault, parseDurableId } from "@scenurgy/contracts";
import { allocatePlayerDraft } from "./capabilities/contract";
import type { PlayerCapability, ReviewedPlayerRequest } from "./capabilities/contract";
import { resolvePlayerCatalog } from "./capabilities/registry";

/** An admitted draft and the independently installed adapter responsible for it. */
export interface EditablePlayerRequest {
  /** Host installation used to obtain the independent grant. */
  readonly capability: PlayerCapability;
  /** Source command and its checked root. */
  readonly request: ReviewedPlayerRequest;
}

/** @param readDraft - Validate current editable bytes, including any advanced Director fields.
 * @param install - Replace the visible editor only after successful readmission to a fresh root.
 * @param begin - Acquire a ticket fenced by all edits, competing file actions and generation.
 * @param current - True only for the latest ticket while the form remains active.
 * @param canSave - False while a visible text clause still requires explicit review/transfer. */
export function bindPresetFiles(
  readDraft: () => Promise<EditablePlayerRequest>,
  install: (draft: EditablePlayerRequest) => void,
  begin: () => number,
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
   * affect the DOM/download only after the final editor fence. Failures keep the prior draft. */
  const run = async (
    name: "player.preset.import" | "player.preset.export",
    prepare: () => Promise<() => void>,
  ): Promise<void> => {
    const ticket = begin();
    status.textContent = "";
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
        status.textContent =
          error instanceof ContractFault
            ? "Preset rejected (" +
              error.code +
              ") at " +
              (error.path || "/") +
              ". " +
              error.message
            : "Could not use this preset. Check its JSON, installed catalog and current requirements.";
    } finally {
      span?.finish(outcome);
      if (telemetry) void telemetry.shutdown();
    }
  };
  save.addEventListener("click", () => {
    if (!canSave()) {
      status.textContent =
        "Choose Edit interpreted JSON to save a translation, or close text input to save the current draft.";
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
  file.addEventListener("change", () => {
    const selected = file.files?.item(0);
    file.value = "";
    if (!selected) return;
    void run("player.preset.import", async () => {
      const codec = await import("@scenurgy/world-host/generation-presets");
      if (selected.size > codec.maxPresetBytes)
        throw new ContractFault("BudgetExceeded", "", "Preset exceeds 64 KiB");
      const preset = codec.readGenerationPreset(
        new TextDecoder("utf-8", { fatal: true }).decode(await selected.arrayBuffer()),
      );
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
      return () => {
        install({ capability, request: { ...context, ...rebound } });
        status.textContent = "Preset loaded for review.";
      };
    });
  });
}
