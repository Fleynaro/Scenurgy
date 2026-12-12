import { countOpticalWork } from "../../perception/work";
import type { QualifiedSymbol } from "@scenurgy/contracts";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import { acquireBrowserCompute } from "../../compute/compute-browser";
import type { ComputeJob, ComputePool } from "../../compute/compute-pool";
import { observeSurfaceField } from "../../perception/surface-observation";
import type { SightPose, SurfaceObservation } from "../../perception/surface-observation";
import { installWorkerOptics } from "../../perception/worker/client";
import type { WorkerOpticalSnapshot } from "../../perception/worker/wire";

/** Angular synthetic observer policy in radians and metres, independent of the orbit camera, device or frame rate. */
const policy = {
  horizontalFov: Math.PI / 2,
  verticalFov: Math.PI / 3,
  range: 16,
  near: 0.04,
  minTransmission: 0.2,
  minSamples: 2,
};

/** @param snapshot - Host-certified complete optical membership/coverage for the visible local frame.
 * @param vocabulary - Installed observer-authorized names for visible appearances. Missing matches yield generic surfaces.
 * @param current - Exact live World head/epoch check independent of the camera.
 * @param telemetry - Player's local OTel facade. @param parent - Source attempt's distributed trace.
 * @param lifetime - Player's owning lifecycle. @returns A lazy observer with an exact token and transport loan.
 * No worker starts on orbit, frame draws or save. A failed install can be retried on another explicit request. */
export function createPlayerSensor(
  snapshot: WorkerOpticalSnapshot,
  vocabulary: ReadonlyMap<QualifiedSymbol, string>,
  current: () => boolean,
  telemetry: Telemetry,
  parent: TraceCarrier,
  lifetime: AbortSignal,
) {
  let installed: ReturnType<typeof installWorkerOptics> | undefined;
  const local = new AbortController(),
    transport = new AbortController();
  let port: Pick<ComputePool, "submit"> | undefined,
    settling = 0;
  /** Close only this sensor's transport loan after its token release settles.
   * Other borrowers, including queued terrain or floor work, own their own lifetimes. */
  function releaseWhenIdle(): void {
    if (!local.signal.aborted || settling !== 0) return;
    port = undefined;
    transport.abort();
  }
  const pool: Pick<ComputePool, "submit"> = {
    /** @param job - Already scoped optics install, batch or token-specific release.
     * @returns The existing shared queue receipt. No new credit or scheduler. */
    submit<Result>(job: ComputeJob<Result>): Promise<Result> {
      if (transport.signal.aborted)
        return Promise.reject(new DOMException("Optical transport retired", "AbortError"));
      // Holding a sensor does not reserve anything. Take a loan only on the
      // first request and keep it through the last bounded cleanup operation.
      port ??= acquireBrowserCompute(transport.signal).port;
      settling++;
      return port.submit(job).finally(() => {
        --settling;
        releaseWhenIdle();
      });
    },
  };
  const appearances = new Map(
    snapshot.instances.map((i) => [
      i.id,
      new Map(
        i.prepared.construction.slots.map((s) => [
          s.id,
          { part: s.part, cue: vocabulary.get(s.appearance) },
        ]),
      ),
    ]),
  );
  countOpticalWork("snapshot");
  function dispose(): void {
    if (local.signal.aborted) return;
    // Aborting the sensor immediately revokes/fences results and enqueues the
    // existing idempotent token release. Do not abort that release's loan at
    // the same time: a different view may keep the underlying worker alive.
    local.abort();
    installed = undefined;
    releaseWhenIdle();
    lifetime.removeEventListener("abort", dispose);
  }
  lifetime.addEventListener("abort", dispose, { once: true });
  if (lifetime.aborted) dispose();
  return {
    dispose,
    /** @param eye - Local first-person eye, independent of the inspection camera.
     * @param currentEye - Rechecked at delivery to avoid speaking after a turn or step.
     * @param signal - Per-request UI ownership. @returns Only the observer's public cue projection. */
    async observe(
      eye: SightPose,
      currentEye: () => boolean,
      signal: AbortSignal,
    ): Promise<SurfaceObservation> {
      const job = AbortSignal.any([signal, local.signal]),
        live = () => currentEye() && current();
      return observeSurfaceField(
        eye,
        policy,
        async (segments, request) => {
          const pending = (installed ??= installWorkerOptics(
            pool,
            telemetry,
            snapshot,
            () => (current() ? snapshot.stamp : undefined),
            local.signal,
            parent,
          ));
          try {
            const lease = await pending;
            // Even an already-resolved installation yields to the event loop.
            // A step, turn or exit in that gap must not enqueue a stale batch.
            // The session-owned index itself is independent of this eye.
            if (request.aborted || !live())
              return { kind: "Unknown", reason: request.aborted ? "Cancelled" : "StaleSnapshot" };
            const reading = await lease.query(segments, request);
            if (
              reading.kind === "Unknown" &&
              reading.reason === "WorkerUnavailable" &&
              installed === pending
            ) {
              // A worker can restart at unchanged World revision. A later request must reinstall
              // the pinned geometry instead of indefinitely reusing a dead token.
              installed = undefined;
              lease.dispose();
            }
            return reading;
          } catch {
            if (installed === pending) installed = undefined;
            return {
              kind: "Unknown",
              reason: request.aborted
                ? "Cancelled"
                : !current()
                  ? "StaleSnapshot"
                  : "WorkerUnavailable",
            };
          }
        },
        (surface) => {
          const match = appearances.get(surface.instance)?.get(surface.slot);
          return match?.part === surface.part ? match.cue : undefined;
        },
        live,
        job,
        telemetry.observe("perception.surface-observation", telemetry.extract(parent)),
      );
    },
  };
}
