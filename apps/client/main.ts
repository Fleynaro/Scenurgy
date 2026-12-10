import { Telemetry } from "@scenurgy/telemetry";
import { createSceneProbe } from "./scene-probe";
import type { SceneProbe } from "./scene-probe";
import { runWorkerProbe } from "./worker-probe";

/** Boot the actual browser smoke path; never advertise a generator as ready here. */
async function boot(): Promise<void> {
  const canvas = document.querySelector("#viewport");
  const status = document.querySelector("#status");
  const button = document.querySelector("#dispose");
  const measure = document.querySelector("#measure");
  const diagnostics = document.querySelector("#diagnostics");
  if (!(canvas instanceof HTMLCanvasElement) || !(status instanceof HTMLElement) || !(button instanceof HTMLButtonElement) || !(measure instanceof HTMLButtonElement) || !(diagnostics instanceof HTMLElement)) {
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
    measure.disabled = true;
    status.textContent = "Resources released";
    void telemetry.shutdown();
  };
  button.addEventListener("click", dispose, { once: true });
  window.addEventListener("pagehide", dispose, { once: true });
  try {
    const rawSeed = new URLSearchParams(location.search).get("seed");
    const seed = rawSeed === null ? 1729 : Number(rawSeed);
    if ((rawSeed !== null && !/^\\d+$/.test(rawSeed)) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      throw new RangeError("Invalid fixture seed");
    }
    const echo = await runWorkerProbe(telemetry, seed, lifecycle.signal);
    if (lifecycle.signal.aborted) return;
    const created = await createSceneProbe(canvas, telemetry);
    if (lifecycle.signal.aborted) { created.dispose(); return; }
    probe = created;
    // Wait for a paint opportunity after starting the actual render loop.
    await new Promise<void>((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(() => { resolve(); }); }); });
    if (lifecycle.signal.aborted) return;
    status.dataset.traceId = echo.traceId;
    status.dataset.echoSeed = String(echo.seed);
    status.dataset.transferBytes = String(echo.transferBytes);
    status.dataset.workerMs = String(echo.elapsedMs);
    measure.addEventListener("click", () => {
      diagnostics.textContent = JSON.stringify(created.snapshot());
    });
    measure.disabled = false;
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
