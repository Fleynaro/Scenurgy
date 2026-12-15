/**
 * Keep only a short FIFO of presented draws. On busy devices Babylon
 * can otherwise submit many views before the compositor applies pressure.
 * A seemingly cheap shader query behind those views then blocks JS until
 * the driver has caught up. Fences are advisory; never wait or force a
 * flush, and never couple camera time or packet reception to this queue.
 */
export class PresentationQueue {
  private readonly frames: { sync: WebGLSync; at: number }[] = [];
  private fault = false;
  private slow = false;

  /** @param gl - Public WebGL2 context of this canvas, absent on WebGL1. */
  constructor(private readonly gl: WebGL2RenderingContext | null) {}

  /** @param at - Monotonic frame time. Poll once per outstanding frame at
   * most, and return immediately on the first unfinished one. */
  poll(at: number) {
    const gl = this.gl;
    if (!gl || this.fault) return;
    if (gl.isContextLost()) {
      // The previous context already relinquished these invalid handles.
      this.frames.length = 0;
      this.slow = false;
      return;
    }
    while (this.frames.length) {
      const frame = this.frames[0];
      if (!frame) break;
      const status = gl.clientWaitSync(frame.sync, 0, 0);
      if (status === gl.WAIT_FAILED) {
        this.disable();
        return;
      }
      this.slow = at - frame.at > 50;
      if (status === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(frame.sync);
      this.frames.shift();
    }
  }

  /** Driver-backed material queries should start with a drained queue. */
  get clear() {
    return !this.frames.length;
  }

  /** A busy GPU gets the latest pose only, not a FIFO of obsolete views. */
  get available() {
    return this.frames.length < (this.slow ? 1 : 2);
  }

  /** @param at - Timestamp of the submitted view, measured before drawing. */
  submit(at: number) {
    const gl = this.gl;
    if (!gl || this.fault || gl.isContextLost() || !this.available) return;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    if (sync) this.frames.push({ sync, at });
    else this.disable();
  }

  private disable() {
    this.fault = true;
    this.dispose();
  }

  /** Drop outstanding syncs before releasing the parent context. */
  dispose() {
    const gl = this.gl;
    if (gl && !gl.isContextLost()) for (const { sync } of this.frames) gl.deleteSync(sync);
    this.frames.length = 0;
  }
}

/** Offer at most one extra slice between paint opportunities. A held key at
 * a real edge is still input, not an idle renderer. Use the browser's own
 * spare-time signal rather than raising the upload limit on every tick.
 * @param run - One existing bounded upload/retire slice, never a camera tick.
 * @param host - Optional driver. RAF alone remains sufficient for progress. */
export function spareSlice(
  run: () => void,
  host: Partial<Pick<Window, "requestIdleCallback" | "cancelIdleCallback">> = window,
) {
  let id: number | undefined;
  return {
    offer() {
      if (id !== undefined || !host.requestIdleCallback || !host.cancelIdleCallback) return;
      id = host.requestIdleCallback((deadline) => {
        id = undefined;
        // 6 ms at most for the slice target plus 3 ms margin for input.
        // The last indivisible GL call, like on RAF, may still overshoot.
        if (!deadline.didTimeout && deadline.timeRemaining() >= 9) run();
      });
    },
    cancel() {
      if (id !== undefined) host.cancelIdleCallback?.(id);
      id = undefined;
    },
  };
}

/** A final zero-input sample lets Single flight revoke a speculative
 * ticket even after the last moving frame consumed every dirty credit.
 * No timer, permanent redraw, or reliance on a keyboard-only keyup.
 * @param enabled - Restrict this policy to outdoor Single without a horizon.
 * @returns Whether the existing clock should sample this tick. */
export function sampleThroughRelease(enabled: boolean) {
  let trailing = false;
  return (pending: boolean) => {
    const sample = pending || trailing;
    trailing = enabled && pending;
    return sample;
  };
}
