import { follow } from "../../generation/follow";
import type { FrameData, VectorGateway, WindowRequest } from "../../generation/gateway";
import type { WindowLease, WindowStream } from "../../generation/residency";
import type { ResidentGround } from "./ground";
import type { DrivePose } from "./physics-contract";

/** @param job - Resumable initial GPU uploads or CPU contact index.
 * @param signal - Request-local cancellation.
 * @param timings - Optional main-thread slice costs, excluding yield gaps.
 * @returns Only a completed job.
 * Each GL call or index section is indivisible. Bound both work and bytes,
 * yielding to input even when the source consists of tiny draw calls. */
export async function sliced<T>(
  job: Generator<number, T> | Generator<void, T>,
  signal: AbortSignal,
  timings?: { longestMs: number },
): Promise<T> {
  try {
    for (;;) {
      signal.throwIfAborted();
      const start = performance.now(),
        deadline = start + 3;
      let bytes = 0;
      for (let i = 0; i < 64; i++) {
        const next = job.next();
        if (next.done) {
          if (timings) timings.longestMs = Math.max(timings.longestMs, performance.now() - start);
          return next.value;
        }
        if (typeof next.value === "number") bytes += next.value;
        if (bytes >= 2 * 1024 * 1024 || performance.now() >= deadline) break;
      }
      if (timings) timings.longestMs = Math.max(timings.longestMs, performance.now() - start);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  } catch (e) {
    job.throw(e);
    throw e;
  }
}

/** @param args - One session's foreground lease, including its independent
 * worker coordinator. @param initial - Released on first shift. @returns A floating-origin follower driven by the car,
 * not the camera. The native coverage test remains the solver's job.
 * Speculative positions are never returned to the solver as contacts. */
export function rollingWindow(
  args: {
    request: WindowRequest;
    stream: WindowStream;
    gateway: VectorGateway;
    ground: ResidentGround;
    notify: (message: string) => void;
    publish(frame: FrameData, lease: WindowLease): void;
  },
  initial: WindowLease,
) {
  const { request, stream, gateway, ground, notify } = args;
  let lease = initial,
    canPublish = false;
  let cook: AbortController | undefined;
  // The stock follower's starting eye is observer-local. Never give
  // ground vehicles a visual flight runway or distant collision permission.
  const range = follow({ position: [0, 0, 0], yaw: 0, pitch: 0 }, request.center, request.radius, {
    anticipate: true,
    canPublish: () => canPublish,
    load(center) {
      const controller = (cook = new AbortController());
      const candidate = gateway
        .generate({ ...request, center }, (message) => {
          if (!controller.signal.aborted) notify(message);
        })
        .then(async (frame) => {
          controller.signal.throwIfAborted();
          await sliced(ground.prepare(frame), controller.signal);
          return frame;
        });
      return stream.prepare(candidate, lease);
    },
    cancel() {
      cook?.abort();
      cook = undefined;
      gateway.cancel();
      ground.cancel();
      stream.cancel();
    },
    notice: notify,
    replace(frame) {
      // This runs only after both the exact CPU candidate and its warmed
      // GPU counterpart passed every check. No await between the commits.
      lease = stream.commit(frame);
      ground.commit(frame);
      cook = undefined;
      args.publish(frame, lease);
    },
  });
  return {
    /** @param p - Global centre. @param submit - A view can be drawn this turn. */
    follow(p: Pick<DrivePose, "x" | "y" | "z" | "speed" | "yaw">, submit: boolean) {
      canPublish = submit;
      range.project([p.x, p.y, p.z], [Math.sin(p.yaw) * p.speed, Math.cos(p.yaw) * p.speed]);
    },
    get origin() {
      return lease.origin;
    },
    get status() {
      return range.status();
    },
    dispose() {
      range.close();
      stream.cancel();
    },
  };
}
