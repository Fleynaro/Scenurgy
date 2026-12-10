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
  let closed = false;
  const dispose = (): void => {
    if (closed) return;
    closed = true;
    probe?.dispose();
    button.disabled = true;
    status.textContent = "Resources released";
    void telemetry.shutdown();
  };
  button.addEventListener("click", dispose, { once: true });
  window.addEventListener("pagehide", dispose, { once: true });
  try {
    const echo = await runWorkerProbe(telemetry, 1729);
    if (closed) return;
    const created = await createSceneProbe(canvas, telemetry);
    if (closed) { created.dispose(); return; }
    probe = created;
    // Wait for a paint opportunity after starting the actual render loop.
    await new Promise<void>((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(() => { resolve(); }); }); });
    if (closed) return;
    status.dataset.traceId = echo.traceId;
    status.textContent = "Foundation ready";
    button.disabled = false;
  } catch (error) {
    if (closed) return;
    probe?.dispose();
    status.textContent = "Foundation failed";
    console.error(error);
    await telemetry.shutdown();
  }
}

void boot().catch((error: unknown) => { console.error(error); });
