import { Telemetry } from "@scenurgy/telemetry";
import { telemetryOptions } from "./diagnostics/telemetry-config";
import type { runStaticGenerationProbe } from "./diagnostics/static-generation-probe";
import { runWorkerProbe } from "./diagnostics/worker-probe";
import { acquireBrowserCompute } from "./compute/compute-browser";

import type { PlayerView } from "./player/capabilities/contract";

/** Boot one diagnostic view. Studio calls the same entry explicitly, without the player router.
 * @param owner - Optional route lifetime in addition to pagehide and explicit release.
 * @param expose - Publish the terrain camera only after the first usable view.
 * @returns Completion of initial setup or a bounded failure reported in the probe. */
export async function boot(
  owner?: AbortSignal,
  expose?: (flight: PlayerView["flight"]) => void,
): Promise<void> {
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
    expose?.(undefined);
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
    if (params.get("terrain") === "1") {
      const step = document.querySelector("#terrain-step");
      if (!(step instanceof HTMLButtonElement)) throw new Error("Missing terrain demand control");
      button.disabled = false;
      const [{ openTerrainWindow }, { parseWorldSeed }] = await Promise.all([
        import("./terrain/terrain-view"),
        import("@scenurgy/contracts"),
      ]);
      if (isClosed()) return;
      canvas.setAttribute("aria-label", "Generated terrain window");
      status.setAttribute("aria-label", "Terrain status");
      const terrain = await openTerrainWindow(
        { canvas, status, step },
        parseWorldSeed(seed),
        compute,
        telemetry,
        lifecycle.signal,
      );
      probe = terrain;
      if (isClosed()) {
        probe.dispose();
        return;
      }
      expose?.(terrain.flight);
      measure.addEventListener("click", () => {
        diagnostics.textContent = JSON.stringify(probe?.snapshot());
      });
      measure.disabled = false;
      return;
    }
    const echo = await runWorkerProbe(compute, telemetry, seed, lifecycle.signal);
    if (isClosed()) return;
    if (params.get("logical") === "1") {
      const { runLogicalProbe } = await import("./diagnostics/logical-probe");
      if (isClosed()) return;
      const logical = await runLogicalProbe(compute, telemetry, lifecycle.signal);
      if (isClosed()) return;
      status.dataset.logicalBinding = logical.binding;
      status.dataset.logicalSpan = logical.workerSpanId;
      status.dataset.logicalContradiction = logical.contradiction;
    }
    let generated: Awaited<ReturnType<typeof runStaticGenerationProbe>> | undefined;
    if (params.get("static") === "1") {
      const run = (await import("./diagnostics/static-generation-probe")).runStaticGenerationProbe;
      if (isClosed()) return;
      generated = await run(
        compute,
        telemetry,
        lifecycle.signal,
        params.get("checkpoint") ?? undefined,
      );
      if (isClosed()) return;
      status.dataset.staticRevision = String(generated.revision);
      status.dataset.staticOwner = generated.owner;
      status.dataset.staticRecipe = generated.recipe;
      if (generated.contacts !== undefined)
        status.dataset.staticContacts = String(generated.contacts);
      if (generated.checkpoint !== undefined)
        status.dataset.staticCheckpoint = generated.checkpoint;
      if (generated.continuation !== undefined)
        status.dataset.staticContinuation = generated.continuation;
      // A storage-only oracle must work without a GPU. This mode still runs
      // the real solver/worker and rematerializes the accepted geometry; it
      // reports storage readiness explicitly, never visual/physics readiness.
      if (generated.checkpoint !== undefined && params.get("inspect") === "checkpoint") {
        status.dataset.checkpointTriangles = String(generated.view.geometry.triangles);
        status.textContent = "Checkpoint ready";
        button.disabled = false;
        releaseCompute();
        return;
      }
    }
    // Keep the shell and cancellation fence responsive before loading Babylon/WASM.
    if (isClosed()) return;
    if (generated === undefined) {
      const { createSceneProbe } = await import("./diagnostics/scene-probe");
      if (isClosed()) return;
      probe = await createSceneProbe(canvas, telemetry);
    } else {
      const { openCommittedView } = await import("./rendering/committed-view");
      if (isClosed()) return;
      probe = await openCommittedView(
        canvas,
        status,
        generated.view,
        telemetry,
        lifecycle.signal,
        generated.trace,
        diagnostics,
      );
    }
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
