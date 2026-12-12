import type { OperationObservation } from "@scenurgy/telemetry";
import { isComputeReply } from "./compute-protocol";
import type { ComputeCommand } from "./compute-protocol";

/** Client-owned transport for exactly one worker realm. */
export interface ComputeWorkerPort {
  /**
   * @param receive - Accepts a structured-cloned reply for validation.
   * @param fail - Signals worker or message decoding failure.
   */
  listen(receive: (value: unknown) => void, fail: () => void): void;
  /** @param command - Typed control envelope. @param transfer - Input buffers handed to this realm. */
  send(command: ComputeCommand, transfer: readonly ArrayBuffer[]): void;
  /** Terminate the realm and release its event handlers. */
  dispose(): void;
}

/** Trusted resource envelope selected by the platform host. */
export interface ComputePoolLimits {
  /** Maximum queued plus running jobs in this pool. */
  readonly jobs: number;
  /** Maximum total byte reservations charged until each slice settles. */
  readonly bytes: number;
  /** Maximum transferred buffers in one job, including empty allocations. */
  readonly buffers?: number;
  /** Running watchdog in milliseconds, covering cancellation acknowledgement. */
  readonly watchdogMs: number;
}

/** One host job whose output is checked by a typed task decoder. */
export interface ComputeJob<Result> {
  /** Stable host scheduling key, bounded to 256 UTF-16 code units. */
  readonly key: string;
  /** Scheduler urgency, with larger integers chosen first. */
  readonly priority: number;
  /** Structured-clonable input owned by the pool until this request settles. */
  readonly input: unknown;
  /** Transferable input owned by the pool from admission until dispatch. */
  readonly transfer?: readonly ArrayBuffer[];
  /** Host reservation for estimated payloads and live temporary work, in bytes. */
  readonly reserveBytes: number;
  /** Optional caller lifecycle signal. */
  readonly signal?: AbortSignal;
  /** @param value - Worker output. @returns Validated value or throws on malformed output. */
  decode(value: unknown): Result;
  /** @returns Child dispatch observation under the caller's explicit trace context. */
  readonly observe?: () => OperationObservation;
}

/** Internal erased job stores only closures that preserve the caller's result type. */
interface Pending {
  /** Monotonic reply fence, never reused during this pool's lifetime. */
  readonly id: number;
  /** Stable queue ordering key, independent of the reply ID. */
  readonly key: string;
  /** Host-assigned priority. */
  readonly priority: number;
  /** Payload and transfers captured at admission. */
  readonly command: Extract<ComputeCommand, { kind: "compute.run" }>;
  /** Owned transferable buffers. */
  readonly transfer: readonly ArrayBuffer[];
  /** Bytes reserved during this attempt at transport and compute. */
  readonly bytes: number;
  /** Optional host abort observation. */
  readonly signal: AbortSignal | undefined;
  /** Removes queued work or requests cooperative cancellation of the active job. */
  readonly onAbort: () => void;
  /** Sends validated output to the typed job promise. */
  readonly deliver: (value: unknown) => void;
  /** Rejects the typed job promise with a bounded host reason. */
  readonly fail: (error: Error) => void;
  /** Optional factory for the running span. */
  readonly observe: (() => OperationObservation) | undefined;
  /** Whether the caller has retired the job while the worker can still own it. */
  cancelled: boolean;
}

type Outcome = "ok" | "error" | "cancelled";

/** Worker ownership extends through the host's validation of a terminal reply. */
interface Running {
  /** Pending entry removed from the queue on dispatch. */
  readonly job: Pending;
  /** Running watchdog owned by this exact dispatch. */
  readonly timer: ReturnType<typeof setTimeout>;
  /** Dispatch observation under the caller's context. */
  readonly span: OperationObservation | undefined;
  /** A terminal reply is being decoded; duplicates and cancel posts are no longer relevant. */
  receiving: boolean;
  /** A reentrant close/failure rejects immediately but defers accounting until validation returns. */
  interruption?: { readonly outcome: Outcome; readonly reason: string };
}

const defaultLimits: ComputePoolLimits = Object.freeze({
  jobs: 16,
  bytes: 8 * 1024 * 1024,
  buffers: 64,
  watchdogMs: 15_000,
});

/**
 * Single-worker persistent compute pool. Running work owns one worker slot.
 * A cancelled promise settles promptly while its slot remains reserved until
 * cooperative acknowledgement or the watchdog replaces the realm. A reply
 * retains its admission charge while the host's synchronous decoder owns it.
 * The player, Studio and chunk scheduler can share this transport.
 */
export class ComputePool {
  /** Launcher for a fresh realm after first demand or worker loss. */
  private readonly launch: () => ComputeWorkerPort;
  /** Pinned host admission and watchdog limits. */
  private readonly limits: Required<ComputePoolLimits>;
  /** Bounded queue sorted on dispatch, with stable priority and key ordering. */
  private readonly queue: Pending[] = [];
  /** Lazily started realm, reused across compatible requests. */
  private worker: ComputeWorkerPort | undefined;
  /** Live dispatch currently owning the worker. */
  private running: Running | undefined;
  /** Bytes charged to queued and running work. */
  private reserved = 0;
  /** Monotonic dispatch ID allocation. */
  private nextId = 1;
  /** Closing is permanent for this owner. */
  private closed = false;

  /**
   * @param launch - Factory for an idle worker realm. It must create no domain state.
   * @param limits - Bounded job count, byte reservation and watchdog duration.
   */
  public constructor(launch: () => ComputeWorkerPort, limits: ComputePoolLimits = defaultLimits) {
    const buffers = limits.buffers ?? 64;
    for (const cap of [limits.jobs, limits.bytes, buffers, limits.watchdogMs]) {
      if (!Number.isSafeInteger(cap) || cap < 1)
        throw new RangeError("Invalid compute pool budget");
    }
    if (limits.watchdogMs > 0x7fffffff) throw new RangeError("Invalid compute watchdog duration");
    this.launch = launch;
    this.limits = { ...limits, buffers };
  }

  /** Entire transport reservation limit, including cancelled but still-owned work. */
  public get byteLimit(): number {
    return this.limits.bytes;
  }

  /**
   * @param job - Host-owned request. Inputs and transfer ownership remain reserved until settlement.
   * @returns Typed output or a failure due to admission, cancellation, watchdog or transport.
   */
  public submit<Result>(job: ComputeJob<Result>): Promise<Result> {
    if (this.closed) return Promise.reject(new Error("Compute pool closed"));
    if (job.signal?.aborted === true)
      return Promise.reject(new DOMException("Compute job cancelled", "AbortError"));
    if ((job.transfer?.length ?? 0) > this.limits.buffers)
      return Promise.reject(new Error("Compute transfer limit exceeded"));
    const transfer = [...(job.transfer ?? [])];
    const transferBytes = transfer.reduce((sum, buffer) => sum + buffer.byteLength, 0);
    if (
      !Number.isSafeInteger(job.priority) ||
      job.key.length === 0 ||
      job.key.length > 256 ||
      !Number.isSafeInteger(job.reserveBytes) ||
      job.reserveBytes < transferBytes ||
      job.reserveBytes < 0 ||
      !Number.isSafeInteger(this.nextId) ||
      new Set(transfer).size !== transfer.length
    )
      return Promise.reject(new RangeError("Invalid compute job"));
    if (
      this.queue.length + Number(this.running !== undefined) >= this.limits.jobs ||
      job.reserveBytes > this.limits.bytes - this.reserved
    )
      return Promise.reject(new Error("Compute pool budget exceeded"));

    const id = this.nextId++;
    this.reserved += job.reserveBytes;
    return new Promise<Result>((resolve, reject) => {
      const entry: Pending = {
        id,
        key: job.key,
        priority: job.priority,
        command: { kind: "compute.run", version: 1, id, input: job.input },
        transfer,
        bytes: job.reserveBytes,
        signal: job.signal,
        onAbort: () => {
          this.abort(entry);
        },
        deliver: (value) => {
          const decoded = job.decode(value);
          job.signal?.throwIfAborted();
          resolve(decoded);
        },
        fail: reject,
        observe: job.observe,
        cancelled: false,
      };
      entry.signal?.addEventListener("abort", entry.onAbort, { once: true });
      this.queue.push(entry);
      this.dispatch();
    });
  }

  /**
   * Permanently close the owner and release its worker, queue and reservations.
   * Existing promises reject as cancelled. Late replies from this realm have
   * no way to mutate the next owner.
   */
  public dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.dropWorker();
    const error = new DOMException("Compute pool released", "AbortError");
    while (this.queue.length !== 0) {
      const job = this.queue.pop();
      if (job !== undefined) {
        this.release(job);
        job.fail(error);
      }
    }
    const run = this.running;
    if (run !== undefined) this.interrupt(run, error, "cancelled", "PoolDisposed");
  }

  /** @param job - Settled entry whose listener and admission accounting must be released exactly once. */
  private release(job: Pending): void {
    job.signal?.removeEventListener("abort", job.onAbort);
    this.reserved -= job.bytes;
  }

  /** @returns The released dispatch, if any, with its span left for the caller to finish. */
  private endRunning(): Running | undefined {
    const run = this.running;
    if (run === undefined) return undefined;
    this.running = undefined;
    clearTimeout(run.timer);
    this.release(run.job);
    return run;
  }

  /** Clear old realm ownership before terminating so even synchronous old events are fenced. */
  private dropWorker(): void {
    const worker = this.worker;
    this.worker = undefined;
    try {
      worker?.dispose();
    } catch {
      // A lost transport cannot retain the queue or byte reservations.
    }
  }

  /** @returns An idle realm or the current reusable realm. */
  private getWorker(): ComputeWorkerPort {
    if (this.worker !== undefined) return this.worker;
    const worker = this.launch();
    this.worker = worker;
    worker.listen(
      (value) => {
        if (this.worker === worker) this.receive(value);
      },
      () => {
        if (this.worker === worker) this.loseWorker("WorkerFailure");
      },
    );
    return worker;
  }

  /** Launch the highest priority ready job if this owner has an idle slot. */
  private dispatch(): void {
    if (this.closed || this.running !== undefined) return;
    while (this.queue.length !== 0) {
      this.queue.sort(
        (a, b) => b.priority - a.priority || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.id - b.id),
      );
      const job = this.queue.shift();
      if (job === undefined) break;
      let span: OperationObservation | undefined;
      try {
        span = job.observe?.();
      } catch {
        // Telemetry startup is independent of queue and worker ownership.
      }
      const timer = setTimeout(() => {
        if (this.running?.job === job) this.loseWorker("Watchdog");
      }, this.limits.watchdogMs);
      this.running = { job, timer, span, receiving: false };
      try {
        const worker = this.getWorker();
        worker.send(job.command, job.transfer);
        return;
      } catch {
        // A failed start or post cannot keep the slot reserved. Retry policy
        // belongs to the attempt owner because a transfer may have detached.
        this.failRunning("DispatchFailed");
      }
    }
  }

  /** @param job - Entry whose caller aborted or retired its branch. */
  private abort(job: Pending): void {
    job.cancelled = true;
    job.fail(new DOMException("Compute job cancelled", "AbortError"));
    if (this.running?.job === job) {
      if (this.running.receiving) return;
      try {
        this.worker?.send({ kind: "compute.cancel", version: 1, id: job.id }, []);
      } catch {
        this.loseWorker("CancelPostFailed");
      }
      return;
    }
    const queued = this.queue.indexOf(job);
    if (queued >= 0) {
      this.queue.splice(queued, 1);
      this.release(job);
    }
  }

  /** @param value - Worker reply from the currently owned realm. */
  private receive(value: unknown): void {
    if (!isComputeReply(value)) {
      this.loseWorker("InvalidEnvelope");
      return;
    }
    const run = this.running;
    // A reply can be obsolete across dispatches or reentrant during validation.
    if (run === undefined || value.id !== run.job.id || run.receiving) return;
    run.receiving = true;
    clearTimeout(run.timer);
    let outcome: Outcome = "ok";
    let reason = "Completed";
    if (run.job.cancelled || value.kind === "compute.cancelled") {
      run.job.fail(new DOMException("Compute job cancelled", "AbortError"));
      outcome = "cancelled";
      reason = "Cancelled";
    } else if (value.kind === "compute.failed") {
      run.job.fail(new Error("Compute job failed"));
      outcome = "error";
      reason = "TaskFailed";
    } else {
      try {
        run.job.deliver(value.output);
      } catch {
        if (run.job.signal?.aborted === true) {
          run.job.fail(new DOMException("Compute job cancelled", "AbortError"));
          outcome = "cancelled";
          reason = "CancelledDuringDecode";
        } else {
          run.job.fail(new Error("Invalid compute result"));
          outcome = "error";
          reason = "InvalidOutput";
        }
      }
    }
    // A decoder may synchronously settle other client lifetimes or submit
    // work. Only now are its returned buffers handed off or discarded.
    this.endRunning();
    this.finish(run, run.interruption?.outcome ?? outcome, run.interruption?.reason ?? reason);
    this.dispatch();
  }

  /** @param reason - Stable classification for a lost or unresponsive realm. */
  private loseWorker(reason: string): void {
    this.failRunning(reason);
    this.dispatch();
  }

  /** @param reason - Stable classification for replacement of the current realm. */
  private failRunning(reason: string): void {
    this.dropWorker();
    const run = this.running;
    if (run !== undefined)
      this.interrupt(run, new Error(reason), run.job.cancelled ? "cancelled" : "error", reason);
  }

  /**
   * @param run - Exact current dispatch, still charged until its decoder exits.
   * @param error - Rejection emitted before any value from this dispatch can be delivered.
   * @param outcome - Terminal classification.
   * @param reason - Bounded telemetry reason.
   */
  private interrupt(run: Running, error: Error, outcome: Outcome, reason: string): void {
    run.job.fail(error);
    if (run.receiving) {
      run.interruption ??= { outcome, reason };
      return;
    }
    this.endRunning();
    this.finish(run, outcome, reason);
  }

  /**
   * @param run - Dispatch whose worker slot and reservations have been released.
   * @param outcome - Terminal telemetry status.
   * @param reason - Bounded telemetry classification.
   */
  private finish(run: Running, outcome: Outcome, reason: string): void {
    try {
      run.span?.finish(outcome, reason, { "scenurgy.compute.reserved_bytes": run.job.bytes });
    } catch {
      // A failed exporter must not keep the worker slot unavailable.
    }
  }
}
