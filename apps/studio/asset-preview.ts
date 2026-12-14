import { createSurfacePalette } from "@scenurgy/asset-runtime";
import { furnitureFinishes } from "@scenurgy/furniture-pack";
import { furnitureSelection } from "../client/assets/preview/furniture-selection";
import { Telemetry } from "@scenurgy/telemetry";
import { createBrowserComputePool } from "../client/compute/compute-browser";
import { telemetryOptions } from "../client/diagnostics/telemetry-config";
import {
  decodeAssetPreview,
  studioPreviewBuildBudget,
  studioPreviewPartLimit,
} from "../client/assets/preview/asset-preview-protocol";
import type {
  AssetPreviewWork,
  AssetPreviewChoice,
} from "../client/assets/preview/asset-preview-protocol";
import type { AssetPreviewRenderer } from "../client/assets/preview/asset-preview-renderer";

/** Required Studio controls scoped to this one preview lifetime. */
interface AssetPreviewElements {
  /** Loading, readiness and failure feedback. */ readonly status: HTMLElement;
  /** Canvas owned by the current preview. */ readonly canvas: HTMLCanvasElement;
  /** Stop worker and renderer and release resource ownership. */ readonly release: HTMLButtonElement;
  /** One explicit measurement action. */ readonly measure: HTMLButtonElement;
  /** Actual resources shown for diagnosis. */ readonly diagnosis: HTMLElement;
  /** Canonical reproducible preview camera choices. */ readonly view: HTMLSelectElement;
}

/**
 * Prepare the actual provider on the shared worker and open a local viewer.
 * The caller owns the Setup controls. This function owns every listener,
 * compute lease and Babylon resource created for one isolated asset view.
 * @param elements - Verified Studio DOM elements.
 * @param choice - Assigned style, finish and physical render level.
 * @param onClose - Restores the caller's setup UI once the resources are released.
 */
export async function startAssetPreview(
  elements: AssetPreviewElements,
  choice: AssetPreviewChoice,
  onClose: () => void,
): Promise<void> {
  const { status, canvas, release, measure, diagnosis, view } = elements;
  const telemetry = new Telemetry("scenurgy.studio", import.meta.env.DEV, telemetryOptions());
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const pool = createBrowserComputePool();
  const span = telemetry.start("studio.asset.preview", {
    "scenurgy.asset.preview.class": choice.object,
  });
  const trace = telemetry.inject(span);
  let renderer: AssetPreviewRenderer | undefined;
  let spanFinished = false;
  const { card, params } = furnitureSelection(choice);
  const name = card.name;
  status.textContent = `Building ${choice.object} preview`;
  diagnosis.textContent = "";
  delete status.dataset.view;
  canvas.setAttribute("aria-label", `Generated ${choice.object} preview`);
  release.disabled = false;
  measure.disabled = true;
  view.disabled = true;

  /** @param outcome - Terminal preview initialization outcome. */
  function finish(outcome: "ok" | "error" | "cancelled"): void {
    if (spanFinished) return;
    spanFinished = true;
    telemetry.finish(span, outcome);
  }

  /** @param message - Current status after release. @param failed - Whether initialization failed. */
  function close(message: string, failed = false): void {
    if (signal.aborted) return;
    lifecycle.abort();
    pool.dispose();
    renderer?.dispose();
    status.textContent = message;
    release.disabled = true;
    measure.disabled = true;
    view.disabled = true;
    onClose();
    finish(failed ? "error" : "cancelled");
    void telemetry.shutdown();
  }
  release.addEventListener(
    "click",
    () => {
      close("Resources released");
    },
    { signal },
  );
  window.addEventListener(
    "pagehide",
    () => {
      close("Resources released");
    },
    { signal, once: true },
  );
  try {
    const work: AssetPreviewWork = {
      kind: "preview.asset",
      schemaVersion: 1,
      ...choice,
      trace,
    };
    const asset = await pool.submit({
      key: "preview.asset",
      priority: 0,
      input: work,
      signal,
      reserveBytes: studioPreviewBuildBudget.bytes,
      observe: () => telemetry.observe("compute.dispatch", telemetry.extract(trace)),
      decode: (value) =>
        decodeAssetPreview(value, span.spanContext().traceId, studioPreviewPartLimit),
    });
    signal.throwIfAborted();
    const { createAssetGroupRenderer, previewViews } = await import(
      "../client/assets/preview/asset-preview-renderer"
    );
    signal.throwIfAborted();
    // Resolve the provider's intrinsic palette from the same example parameters.
    // The Studio reference scene only needs the basic PBR factors; Models
    // additionally owns optional surface textures and context composition.
    const surface = createSurfacePalette(
      Object.entries(furnitureFinishes(choice.object, params, choice.level)).map(
        ([appearance, finish]) => ({
          appearance,
          version: 1,
          albedo: { space: "srgb8", hex: "#" + finish.rgb.toString(16).padStart(6, "0") },
          roughness: finish.roughness,
          metallic: finish.metallic ?? 0,
        }),
      ),
    );
    renderer = await createAssetGroupRenderer(
      canvas,
      [{ geometry: asset }],
      telemetry,
      signal,
      trace,
      undefined,
      surface,
    );
    const active = renderer;
    await active.setView("Perspective");
    signal.throwIfAborted();
    status.dataset.view = "Perspective";
    status.dataset.recipe = asset.digest;
    status.dataset.parts = String(asset.meshes.length);
    status.dataset.triangles = String(asset.triangles);
    view.value = "Perspective";
    view.disabled = false;
    view.addEventListener(
      "change",
      () => {
        const selected = previewViews.find((candidate) => candidate === view.value);
        if (selected === undefined) return;
        void active
          .setView(selected)
          .then(() => {
            if (!signal.aborted && view.value === selected) status.dataset.view = selected;
          })
          .catch((error: unknown) => {
            if (!signal.aborted) {
              console.error(error);
              close(`${name} preview failed`, true);
            }
          });
      },
      { signal },
    );
    canvas.addEventListener(
      "click",
      (event) => {
        // MouseEvent coordinates are relative to the viewport. Subtract the
        // canvas origin and border before passing CSS pixels to Babylon.
        const rect = canvas.getBoundingClientRect();
        const hit = active.pick(
          event.clientX - rect.left - canvas.clientLeft,
          event.clientY - rect.top - canvas.clientTop,
        );
        diagnosis.textContent =
          hit === undefined ? "No construction part here" : JSON.stringify(hit);
      },
      { signal },
    );
    measure.addEventListener(
      "click",
      () => {
        diagnosis.textContent = JSON.stringify(active.report());
      },
      { signal },
    );
    measure.disabled = false;
    status.textContent = `${name} preview ready`;
    finish("ok");
  } catch (error) {
    if (!signal.aborted) {
      console.error(error);
      close(`${name} preview failed`, true);
    }
  }
}
