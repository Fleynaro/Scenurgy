import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "./telemetry-config";
import type { SceneProbe } from "./scene-probe";
import { runWorkerProbe } from "./worker-probe";
import { createBrowserComputePool } from "./compute-browser";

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
  const telemetry = new Telemetry("scenurgy.client", import.meta.env.DEV, telemetryOptions());
  const compute = createBrowserComputePool();
  let probe: SceneProbe | undefined;
  // AbortSignal models lifecycle changes from DOM callbacks across await boundaries.
  const lifecycle = new AbortController();
  // Read the live signal through a function: asynchronous DOM callbacks can
  // invalidate earlier checks, even though TS control-flow analysis cannot see them.
  const isClosed = (): boolean => lifecycle.signal.aborted;
  const dispose = (): void => {
    if (isClosed()) return;
    lifecycle.abort();
    compute.dispose();
    probe?.dispose();
    button.disabled = true;
    measure.disabled = true;
    status.textContent = "Resources released";
    void telemetry.shutdown();
  };
  button.addEventListener("click", dispose, { once: true });
  window.addEventListener("pagehide", dispose, { once: true });
  try {
    const params = new URLSearchParams(location.search);
    const rawSeed = params.get("seed");
    const seed = rawSeed === null ? 1729 : Number(rawSeed);
    if ((rawSeed !== null && !/^[0-9]+$/.test(rawSeed)) || !Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) {
      throw new RangeError("Invalid fixture seed");
    }
    const echo = await runWorkerProbe(compute, telemetry, seed, lifecycle.signal);
    if (isClosed()) return;
    if(params.get("logical")==="1") {
      const {runLogicalProbe}=await import("./logical-probe");
      const logical=await runLogicalProbe(compute,telemetry,lifecycle.signal);
      if(isClosed())return;
      status.dataset.logicalBinding=logical.binding;
      status.dataset.logicalSpan=logical.workerSpanId;
      status.dataset.logicalContradiction=logical.contradiction;
    }
    if (params.get("static") === "1") {
      const { runStaticGenerationProbe } = await import("./static-generation-probe");
      const generated = await runStaticGenerationProbe(compute, telemetry, lifecycle.signal);
      if (isClosed()) return;
      status.dataset.staticRevision = String(generated.revision);
      status.dataset.staticOwner = generated.owner;
      status.dataset.staticRecipe = generated.recipe;
      status.dataset.staticContacts = String(generated.contacts);
    }
    // Keep the shell and cancellation fence responsive before loading Babylon/WASM.
    const { createSceneProbe } = await import("./scene-probe");
    if (isClosed()) return;
    const created = await createSceneProbe(canvas, telemetry);
    if (isClosed()) { created.dispose(); return; }
    probe = created;
    // Wait for a paint opportunity after starting the actual render loop.
    await new Promise<void>((resolve) => { requestAnimationFrame(() => { requestAnimationFrame(() => { resolve(); }); }); });
    if (isClosed()) return;
    status.dataset.traceId = echo.traceId;
    status.dataset.echoSeed = String(echo.seed);
    status.dataset.seedDigest = echo.seedDigest;
    status.dataset.transferBytes = String(echo.transferBytes);
    status.dataset.workerMs = String(echo.elapsedMs);
    measure.addEventListener("click", () => {
      diagnostics.textContent = JSON.stringify(created.snapshot());
    });
    measure.disabled = false;
    status.textContent = "Foundation ready";
    button.disabled = false;
  } catch (error) {
    if (isClosed()) return;
    compute.dispose();
    probe?.dispose();
    status.textContent = "Foundation failed";
    console.error(error);
    await telemetry.shutdown();
  }
}

void boot().catch((error: unknown) => { console.error(error); });
