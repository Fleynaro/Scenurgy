import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { createAssetPreviewRenderer, previewViews } from "../assets/preview/asset-preview-renderer";
import type { WorldAssetView } from "../world/world-asset-view";

/**
 * Install prechecked render buffers from a recovered World binding. The
 * camera and probe read this scene only after the geometry is active.
 * @param canvas - Browser viewport owned by this reference view.
 * @param status - Element that exposes the completed camera paint barrier.
 * @param worldView - Owned geometry and the authoritative placement.
 * @param telemetry - Client trace exporter.
 * @param signal - Request lifetime fencing installation and DOM interaction.
 * @param trace - Distributed context spanning admission and rematerialization.
 * @param diagnostics - On-demand surface information output.
 * @returns Resident view release and actual rendered resource measurement.
 */
export async function openCommittedView(
  canvas: HTMLCanvasElement,
  status: HTMLElement,
  worldView: WorldAssetView,
  telemetry: Telemetry,
  signal: AbortSignal,
  trace: TraceCarrier,
  diagnostics: HTMLElement,
) {
  const label = document.querySelector("#world-camera-control");
  const select = document.querySelector("#world-camera");
  if (!(label instanceof HTMLLabelElement) || !(select instanceof HTMLSelectElement))
    throw new Error("Missing committed view camera controls");
  const renderer = await createAssetPreviewRenderer(
    canvas,
    worldView.geometry,
    telemetry,
    signal,
    trace,
    worldView.binding.pose,
  );
  try {
    // Disposal also rejects a pending canonical camera paint when the
    // document closes before this ready view is returned to the caller.
    signal.addEventListener("abort", renderer.dispose, { once: true });
    await renderer.setView("Perspective");
    signal.throwIfAborted();
    for (const view of previewViews) select.add(new Option(view, view));
    select.value = "Perspective";
    status.dataset.staticView = "Perspective";
    canvas.setAttribute("aria-label", "Committed generated asset");
    label.hidden = false;
    select.disabled = false;
    select.addEventListener(
      "change",
      () => {
        const view = previewViews.find((candidate) => candidate === select.value);
        if (view === undefined) return;
        void renderer
          .setView(view)
          .then(() => {
            if (!signal.aborted && view === select.value) status.dataset.staticView = view;
          })
          .catch((error: unknown) => {
            if (!signal.aborted) console.error(error);
          });
      },
      { signal },
    );
    canvas.addEventListener(
      "click",
      (event) => {
        const rect = canvas.getBoundingClientRect();
        const hit = renderer.pick(
          event.clientX - rect.left - canvas.clientLeft,
          event.clientY - rect.top - canvas.clientTop,
        );
        diagnostics.textContent =
          hit === undefined ? "No construction part here" : JSON.stringify(hit);
      },
      { signal },
    );
    return {
      dispose: () => {
        signal.removeEventListener("abort", renderer.dispose);
        select.disabled = true;
        renderer.dispose();
      },
      snapshot: renderer.report,
    };
  } catch (error) {
    // If the visual barrier fails after installation, release those
    // resources without changing the logical binding.
    renderer.dispose();
    signal.removeEventListener("abort", renderer.dispose);
    throw error;
  }
}
