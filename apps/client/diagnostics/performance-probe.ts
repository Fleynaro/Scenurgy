/** Bounded frame timing summary, in milliseconds. */
export interface FrameSnapshot {
  /** Total recorded intervals since construction. */
  readonly count: number;
  /** Intervals retained in the recent window. */
  readonly windowSize: number;
  /** Mean recent interval, or zero before the first measurement. */
  readonly meanMs: number;
  /** Presented-frame rate estimate from recent frame intervals; zero if unavailable. */
  readonly meanFps: number;
  /** Recent nearest-rank 95th percentile, or zero before the first measurement. */
  readonly p95Ms: number;
  /** Recent nearest-rank 99th percentile, or zero before measurement. */
  readonly p99Ms: number;
  /** Maximum recent interval. */
  readonly maxMs: number;
}

/** Fixed-size ring keeps hot-loop work and memory constant, independent of session length. */
export class FrameWindow {
  private readonly samples: Float64Array;
  private cursor = 0;
  private count = 0;
  private previous: number | undefined;

  /**
   * @param capacity - Maximum recent intervals; bounded to keep report sorting inexpensive.
   */
  public constructor(capacity = 240) {
    if (!Number.isInteger(capacity) || capacity < 1 || capacity > 4096) {
      throw new RangeError("Invalid frame window capacity");
    }
    this.samples = new Float64Array(capacity);
  }

  /**
   * Record a monotonic frame timestamp; first timestamp establishes the origin.
   * @param nowMs - Monotonic clock timestamp in milliseconds.
   */
  public record(nowMs: number): void {
    if (!Number.isFinite(nowMs) || (this.previous !== undefined && nowMs < this.previous)) {
      throw new RangeError("Frame clock must be finite and monotonic");
    }
    if (this.previous !== undefined) {
      this.samples[this.cursor] = nowMs - this.previous;
      this.cursor = (this.cursor + 1) % this.samples.length;
      this.count += 1;
    }
    this.previous = nowMs;
  }

  /**
   * Summarize only on demand, never sort/allocate on each render frame.
   * @returns Recent distribution plus lifetime interval count.
   */
  public snapshot(): FrameSnapshot {
    const windowSize = Math.min(this.count, this.samples.length);
    if (windowSize === 0) return { count: 0, windowSize: 0, meanMs: 0, meanFps: 0, p95Ms: 0, p99Ms: 0, maxMs: 0 };
    const sorted = this.samples.slice(0, windowSize).sort();
    const sum = sorted.reduce((total, value) => total + value, 0);
    return {
      count: this.count,
      windowSize,
      meanMs: sum / windowSize,
      meanFps: sum > 0 ? 1000 * windowSize / sum : 0,
      p95Ms: sorted[Math.ceil(windowSize * 0.95) - 1] ?? 0,
      p99Ms: sorted[Math.ceil(windowSize * 0.99) - 1] ?? 0,
      maxMs: sorted[windowSize - 1] ?? 0,
    };
  }
}

/** Browser long-task availability is explicit: unsupported is not a measured zero. */
export interface LongTaskSnapshot {
  /** Whether the browser exposes the longtask entry type. */
  readonly supported: boolean;
  /** Delivered long-task entries. */
  readonly count: number;
  /** Total reported duration in milliseconds. */
  readonly totalMs: number;
}

/** Aggregates browser long tasks without retaining unbounded entry arrays. */
export class LongTaskCounter {
  private count = 0;
  private totalMs = 0;
  private readonly observer: PerformanceObserver | undefined;

  /** Subscribe only when the browser exposes the Long Tasks API. */
  public constructor() {
    if (typeof PerformanceObserver === "undefined" || !PerformanceObserver.supportedEntryTypes.includes("longtask")) return;
    this.observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        this.count += 1;
        this.totalMs += entry.duration;
      }
    });
    this.observer.observe({ type: "longtask", buffered: true });
  }

  /** @returns Snapshot of delivered observations, not a claim of complete GPU timing. */
  public snapshot(): LongTaskSnapshot {
    return { supported: this.observer !== undefined, count: this.count, totalMs: this.totalMs };
  }

  /** Disconnect to prevent callbacks after ownership ends. */
  public dispose(): void {
    this.observer?.disconnect();
  }
}
