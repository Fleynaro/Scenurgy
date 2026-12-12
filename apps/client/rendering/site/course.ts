import type { Scene } from "@babylonjs/core/scene";
import type { Telemetry, TraceCarrier } from "@scenurgy/telemetry";
import {
  courseGeometryDigest,
  type CourseReader,
} from "@scenurgy/settlement-pack/specialists/course";
import type { ComputePool } from "../../compute/compute-pool";
import { coursePacket } from "../../compute/site";
import { createSolidRayQuery } from "../../physics/physical-ray";
import { readSiteSurfaces } from "./physical-surfaces";
import { installSiteGround, siteWalker } from "./native-ground";

/** Disposable, read-only prepublication port. The caller owns the empty
 * inspection scene and its lifetime, separate from any player's current scene.
 * @param scene - Dedicated right-handed V2 physics scene with no other bodies.
 * @param pool - Exact independently linked installation. @param telemetry - Host diagnostics.
 * @param trace - Current execution span. @param pause - Optional cooperative frame yield.
 * @returns Fresh body/reader leases. A mismatch is never replaced by a synthetic floor. */
export function courseReader(
  scene: Scene,
  pool: ComputePool,
  telemetry: Telemetry,
  trace: TraceCarrier,
  pause: () => Promise<void> = () => new Promise<void>((resume) => setTimeout(resume, 0)),
): CourseReader {
  return async (job, signal) => {
    const { geometry, digest } = await coursePacket(pool, job, telemetry, trace, signal);
    if ((await courseGeometryDigest(job.challenge, geometry)) !== digest) return;
    signal.throwIfAborted();
    const surfaces = await readSiteSurfaces(geometry, job.plan, signal, pause);
    const contact = surfaces?.contacts.find((c) => c.owner === null);
    if (!contact || !surfaces) return;
    const ground = await installSiteGround(scene, job.plan, surfaces, signal, pause);
    if (!ground) return;
    try {
      const ray = createSolidRayQuery(scene, () => ground.current(), 1, siteWalker.endpointError);
      return {
        pause,
        geometry,
        digest,
        contact,
        challenge: job.challenge,
        cast(from, to) {
          const hit = ray({ ...ground.current(), from, to });
          return hit.kind === "Hit" ? hit : undefined;
        },
        reset(centre) {
          const result = ground.controller.reset(ground.current(), centre);
          return result.kind === "Placed" ? result.pose : undefined;
        },
        move(axes) {
          ground.advance();
          const result = ground.controller.step(ground.current(), axes);
          return result.kind === "Moved" ? result.pose : undefined;
        },
        dispose: () => {
          ground.dispose();
        },
      };
    } catch (error) {
      ground.dispose();
      throw error;
    }
  };
}
