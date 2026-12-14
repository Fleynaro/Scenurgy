import type {
  AssetRig,
  MotionProvider,
  MotionRequest,
  MotionProgram,
  MotionFrame,
} from "@scenurgy/asset-sdk";
import type { GallerySession } from "./session";

/** @param session - Owns the existing single-worker queue and cancellation.
 * @param provider - Trusted installed module. Only ID and version cross realms.
 * @param rig - Geometry-free bind data. Discard embedded clips before cloning.
 * @param request - Validated authoring snapshot.
 * @returns An exact-time sampler. Bake one short playback horizon without
 * quantizing arbitrary seeks or interpolating a grip across a release. Long
 * clips remain seekable and incur no duration-proportional allocation. */
export function previewMotion(
  session: GallerySession,
  provider: MotionProvider,
  rig: AssetRig,
  request: MotionRequest,
): MotionProgram & { dispose(): void } {
  const program = provider.compile(rig, request);
  const cache = new Map<number, MotionFrame>();
  // A loaded performer holds up to 6 s of near-detail playback. Reduce the
  // frame count for large palettes, partners or heavily annotated scores.
  const size =
    rig.joints.length * (1 + (request.props?.filter((p) => p.shape === "actor").length ?? 0)) +
    (request.props?.length ?? 0) +
    request.tracks.length;
  const count = Math.min(
    181,
    Math.floor(request.duration * 30) + 1,
    Math.floor(16000 / Math.max(1, size)),
  );
  let closed = false;
  const release = session.request(
    {
      kind: "motion",
      provider: provider.id,
      version: provider.version,
      rig: { ...rig, clips: [] },
      request,
      count,
    },
    (result) => {
      if (!closed && result.kind === "motion")
        for (const frame of result.frames) cache.set(frame.time, frame);
    },
  );
  return {
    requiresExactSampling: program.requiresExactSampling ?? false,
    ...(program.joints ? { joints: program.joints } : {}),
    ...(program.intervals ? { intervals: program.intervals } : {}),
    sample(time, lod = 0, observations) {
      if (closed) throw Error("Disposed motion preview");
      return (
        (lod === 0 && !observations?.length ? cache.get(time) : undefined) ??
        program.sample(time, lod, observations)
      );
    },
    dispose() {
      if (!closed) {
        closed = true;
        release();
        cache.clear();
      }
    },
  };
}
