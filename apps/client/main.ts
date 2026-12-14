import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "./diagnostics/telemetry-config";
import { runWorkerProbe } from "./diagnostics/worker-probe";
import { acquireBrowserCompute } from "./compute/compute-browser";

/** Boot one diagnostic view. Studio calls the same entry explicitly, without the shell router.
 * @param owner - Optional route lifetime in addition to pagehide and explicit release.
 * @returns Completion of initial setup or a bounded failure reported in the probe. */
export async function boot(owner?: AbortSignal): Promise<void> {
  if (owner?.aborted) return;
  const canvas = document.querySelector("#viewport");
  const status = document.querySelector("#status");
  const button = document.querySelector("#dispose");
  const measure = document.querySelector("#measure");
  const diagnostics = document.querySelector("#diagnostics");
  if (
    !(canvas instanceof HTMLCanvasElement) ||
    !(status instanceof HTMLElement) ||
    !(button instanceof HTMLButtonElement) ||
    !(measure instanceof HTMLButtonElement) ||
    !(diagnostics instanceof HTMLElement)
  ) {
    throw new Error("Missing foundation UI elements");
  }
  const telemetry = new Telemetry("scenurgy.client", import.meta.env.DEV, telemetryOptions());
  let probe: { readonly dispose: () => void; readonly snapshot: () => unknown } | undefined;
  // AbortSignal models lifecycle changes from DOM callbacks across await boundaries.
  const lifecycle = new AbortController();
  const { port: compute, release: releaseCompute } = acquireBrowserCompute(lifecycle.signal);
  // Read the live signal through a function: asynchronous DOM callbacks can
  // invalidate earlier checks, even though TS control-flow analysis cannot see them.
  const isClosed = (): boolean => lifecycle.signal.aborted;
  const dispose = (): void => {
    if (isClosed()) return;
    lifecycle.abort();
    releaseCompute();
    probe?.dispose();
    button.disabled = true;
    measure.disabled = true;
    status.textContent = "Resources released";
    void telemetry.shutdown();
  };
  const untilReleased = { once: true, signal: lifecycle.signal };
  button.addEventListener("click", dispose, untilReleased);
  window.addEventListener("pagehide", dispose, untilReleased);
  owner?.addEventListener("abort", dispose, untilReleased);
  try {
    const params = new URLSearchParams(location.search);
    const rawSeed = params.get("seed");
    const seed = rawSeed === null ? 1729 : Number(rawSeed);
    if (
      (rawSeed !== null && !/^[0-9]+$/.test(rawSeed)) ||
      !Number.isInteger(seed) ||
      seed < 0 ||
      seed > 0xffffffff
    ) {
      throw new RangeError("Invalid fixture seed");
    }
    const echo = await runWorkerProbe(compute, telemetry, seed, lifecycle.signal);
    if (isClosed()) return;
    // Keep the shell and cancellation fence responsive before loading Babylon/WASM.
    const { createSceneProbe } = await import("./diagnostics/scene-probe");
    if (isClosed()) return;
    probe = await createSceneProbe(canvas, telemetry);
    const active = probe;
    if (isClosed()) {
      active.dispose();
      return;
    }
    // Wait for a paint opportunity after starting the actual render loop.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
    if (isClosed()) return;
    status.dataset.traceId = echo.traceId;
    status.dataset.echoSeed = String(echo.seed);
    status.dataset.seedDigest = echo.seedDigest;
    status.dataset.transferBytes = String(echo.transferBytes);
    status.dataset.workerMs = String(echo.elapsedMs);
    measure.addEventListener("click", () => {
      diagnostics.textContent = JSON.stringify(active.snapshot());
    });
    measure.disabled = false;
    status.textContent = "Foundation ready";
    button.disabled = false;
  } catch (error) {
    if (isClosed()) return;
    dispose();
    status.textContent = "Foundation failed";
    console.error(error);
  }
}
