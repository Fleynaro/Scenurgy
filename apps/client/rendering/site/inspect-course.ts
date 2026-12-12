import { NullEngine } from "@babylonjs/core/Engines/nullEngine";
import { Scene } from "@babylonjs/core/scene";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import type { CourseReader } from "@scenurgy/settlement-pack/specialists/course";
import type { ComputePool } from "../../compute/compute-pool";
import { enableNativePhysics } from "../../physics/native-scene";
import { courseReader } from "./course";

/** Build a separate contact-only scene. NullEngine supplies Babylon's transform
 * lifetime without allocating a second WebGL context. All bodies, casts and
 * continuous movement still require real Havok V2. This does not mark the
 * player's later WebGL viewport or its optional walking mode as ready.
 * @param pool - One bounded worker from the opening attempt.
 * @param telemetry - Current client diagnostics, outliving this lease.
 * @param trace - Owner's context for the existing worker and mesh spans.
 * @returns A single-use inspection scene per proposal, including cold replay. */
export function inspectCourse(
  pool: ComputePool,
  telemetry: Telemetry,
  trace: TraceCarrier,
): CourseReader {
  return async (job, signal) => {
    signal.throwIfAborted();
    const engine = new NullEngine();
    let leased = false;
    try {
      const scene = new Scene(engine);
      scene.useRightHandedSystem = true;
      const live = () => !signal.aborted && !scene.isDisposed;
      if (!(await enableNativePhysics(scene, live))) return;
      signal.throwIfAborted();
      const lease = await courseReader(scene, pool, telemetry, trace)(job, signal);
      if (!lease) return;
      // Keep the native frame alive through the independent final hash and
      // terminal check. Never race engine teardown with a half-cooked body.
      leased = true;
      return {
        ...lease,
        dispose() {
          if (!leased) return;
          leased = false;
          try {
            lease.dispose();
          } finally {
            engine.dispose();
          }
        },
      };
    } finally {
      // Babylon disposes this engine's private scene (and only that scene).
      if (!leased) engine.dispose();
    }
  };
}
