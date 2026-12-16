import { checkedGraphics, saveDrawDistance, type DriveDisplay, type DriveGraphicsControls } from "./graphics";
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
    graphics: DriveDisplay;
    invalidate(): void;
    stream: WindowStream;
    gateway: VectorGateway;
    ground: ResidentGround;
    notify: (message: string) => void;
    publish(frame: FrameData, lease: WindowLease): void;
  },
  initial: WindowLease,
) {
  const { stream, gateway, ground, notify } = args;
  let request = args.request;
  let updating = false,
    closed = false;
  let lease = initial,
    canPublish = false;
  let cook: AbortController | undefined;
  // The stock follower's starting eye is observer-local. Never give
  // ground vehicles a visual flight runway or distant collision permission.
  function followCurrent() {
    return follow({ position: [0, 0, 0], yaw: 0, pitch: 0 }, request.center, request.radius, {
      anticipate: true,
      canPublish: () => canPublish,
      load(center) {
        return prepare({ ...request, center }, notify);
      },
      cancel,
      notice: notify,
      replace: publish,
    });
  }
  function prepare(candidateRequest: WindowRequest, progress: (text: string) => void) {
    const controller = (cook = new AbortController());
    const candidate = gateway
      .generate(candidateRequest, (message) => {
        if (!controller.signal.aborted) progress(message);
      })
      .then(async (frame) => {
        controller.signal.throwIfAborted();
        await sliced(ground.prepare(frame), controller.signal);
        args.graphics.prepareSky?.(frame);
        return frame;
      });
    return stream.prepare(candidate, lease);
  }
  function cancel() {
    cook?.abort();
    cook = undefined;
    gateway.cancel();
    ground.cancel();
    stream.cancel();
    args.graphics.cancelSky?.();
  }
  function publish(frame: FrameData) {
    // This runs only after both the exact CPU candidate and its warmed
    // GPU counterpart passed every check. No await between the commits.
    lease = stream.commit(frame);
    ground.commit(frame);
    cook = undefined;
    request = { ...request, center: frame.center, lod: frame.lod };
    args.publish(frame, lease);
  }
  // Never cache this value across an await. Closing a drive may abort its
  // speculative work while the pause panel is still waiting for admission.
  const unavailable = () => closed || updating;
  let range = followCurrent();
  const graphics: DriveGraphicsControls = {
    getGraphics: () => ({ ...args.graphics.current(), lod: request.lod, horizon: request.horizon ?? 0, hour: request.hour }),
    async setGraphics(chosen, progress = notify) {
      if (unavailable()) throw Error("Driving graphics are unavailable.");
      const next = checkedGraphics(chosen);
      const horizon = next.horizon ?? request.horizon ?? 0;
      const hour = next.hour ?? request.hour;
      const rebuild = next.lod !== request.lod || horizon !== (request.horizon ?? 0) || hour !== request.hour;
      updating = true;
      try {
        if (rebuild) {
          // Never let a speculative neighbour overwrite this transaction.
          // The old lease, including tyre support, stays live on failure.
          range.close();
          const frame = await prepare({ ...request, lod: next.lod, horizon, hour }, progress);
          if (closed) throw new DOMException("Drive closed.", "AbortError");
          publish(frame);
          request = { ...request, horizon, hour };
          saveDrawDistance(horizon);
        }
        args.graphics.apply(next, lease);
        args.invalidate();
      } catch (error) {
        if (rebuild) cancel();
        throw error;
      } finally {
        updating = false;
        if (rebuild && !closed) range = followCurrent();
      }
    },
  };
  return {
    graphics,
    get updating() {
      return updating;
    },
    /** @param p - Global centre. @param submit - A view can be drawn this turn. */
    follow(p: Pick<DrivePose, "x" | "y" | "z" | "speed" | "yaw">, submit: boolean) {
      if (unavailable()) return;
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
      closed = true;
      range.close();
      if (updating) cancel();
      else stream.cancel();
    },
  };
}
