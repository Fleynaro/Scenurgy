import { Telemetry } from "@scenurgy/telemetry";
import { createSceneProbe } from "./scene-probe";
import type { SceneProbe } from "./scene-probe";
import { runWorkerProbe } from "./worker-probe";

/** Boot the actual browser smoke path; never advertise a generator as ready here. */
async function boot(): Promise<void> {
  const canvas = document.querySelector("#viewport");
  const status = document.querySelector("#status");
  const button = document.querySelector("#dispose");
  if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLElement) || !(button instanceof HTMLButtonElement)) {
    throw new Error("Missing foundation UI elements");
  }
  const telemetry = new Telemetry("scenurgy.client", import.meta.env.DEV);
  let probe: SceneProbe | undefined;
  // AbortSignal models lifecycle changes from DOM callbacks across await boundaries.
  const lifecycle = new AbortController();
  const dispose = (): void => {
    if (lifecycle.signal.aborted) return;
    lifecycle.abort();
    probe?.dispose();
    button.disabled = true;
    status.textContent = "Resources released";
    void telemetry.shutdown();
  };
  button.addEventListener("click", dispose, { once: true });
  window.addEventListener("pagehide", dispose, { once: true });
  try {
    const echo = await runWorkerProbe(telemetry, 1729);
    if (lifecycle.signal.aborted) return;
    const created = await createSceneProbe(canvas, telemetry);
    if (lifecycle.signal.aborted) { created.dispose(); return; }
    probe = created;
    // Wait for a paint opportunity after starting the actual render loop.
    await new Promise<void>((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(() => { resolve(); }); }); });
    if (lifecycle.signal.aborted) return;
    status.dataset.traceId = echo.traceId;
    status.textContent = "Foundation ready";
    button.disabled = false;
  } catch (error) {
    if (lifecycle.signal.aborted) return;
    probe?.dispose();
    status.textContent = "Foundation failed";
    console.error(error);
    await telemetry.shutdown();
  }
}

void boot().catch((error: unknown) => { console.error(error); });
