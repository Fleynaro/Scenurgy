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
  /** Maximum concurrent realms. Stateful requests always use realm zero. */
  readonly workers?: number;
}

/** One host job whose output is checked by a typed task decoder. */
export interface ComputeJob<Result> {
  /** Stable host scheduling key, bounded to 256 UTF-16 code units. */
  readonly key: string;
  /** Scheduler urgency, with larger integers chosen first. */
  readonly priority: number;
  /** Every required input is present. No realm-local token or prior result is required. */
  readonly portable?: true;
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

/** An optional admission request. Capture only existing bounded source data,
 * never pre-encoded packets, transfer arrays or additional resident geometry. */
export interface DeferredComputeJob<Result>
  extends Pick<ComputeJob<Result>, "key" | "priority" | "reserveBytes" | "portable"> {
  /** Owning caller; waiting is never independent of its scope. */
  readonly signal: AbortSignal;
  /** Use a small metadata slot alongside the normal slot. This class
   * reserves at most 512 KiB and never transfers prepared inputs. */
  readonly small?: true;
  /** @param signal - Combined caller/pool lifetime. @returns A regular job's inputs and
   * decoder, prepared only after its full declared credit is charged. Asynchronous hashing
   * is allowed, but preparation must cooperate with cancellation and settle promptly. */
  readonly prepare: (signal: AbortSignal) => DeferredInput<Result> | Promise<DeferredInput<Result>>;
}

type DeferredInput<Result> = Omit<
  ComputeJob<Result>,
  "key" | "priority" | "reserveBytes" | "signal" | "portable"
>;

type AdmissionClass = "normal" | "portable" | "small" | "portable-small";

/** One metadata-only admission hold. Once started its charge is part of the ordinary ledger. */
interface DeferredAdmission {
  readonly bytes: number;
  readonly group: AdmissionClass;
  /** A retired factory can still own its bytes, but not a live waiting position. */
  readonly signal: AbortSignal;
  started: boolean;
  run(): void;
  cancel(): void;
  /** Convert to an ordinary pending entry without dropping the owned byte credit. */
  move(): void;
}

/** Internal erased job stores only closures that preserve the caller's result type. */
interface Pending {
  /** Monotonic reply fence, never reused during this pool's lifetime. */
  readonly id: number;
  /** Stable queue ordering key, independent of the reply ID. */
  readonly key: string;
  /** Host-assigned priority. */
  readonly priority: number;
  /** Opt-in to use a worker with no retained prior state. */
  readonly portable: boolean;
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
  span: OperationObservation | undefined;
  /** No result or cancel post is possible until this exact work is sent. */
  posted: boolean;
  /** A terminal reply is being decoded; duplicates and cancel posts are no longer relevant. */
  receiving: boolean;
  /** A reentrant close/failure rejects immediately but defers accounting until validation returns. */
  interruption?: { readonly outcome: Outcome; readonly reason: string };
}

/** One transport and its exact dispatch. A failure never clears another slot. */
interface ComputeSlot {
  worker?: ComputeWorkerPort | undefined;
  running?: Running | undefined;
}

/** Hard upper bound of a single opt-in small request, not additional pool bytes. */
const smallReservationBytes = 512 * 1024;

export const defaultComputePoolLimits: ComputePoolLimits = Object.freeze({
  jobs: 16,
  bytes: 8 * 1024 * 1024,
  buffers: 64,
  watchdogMs: 15_000,
});

/** A direct job fit this pool's per-job bound but was refused before
 * admission. No slot, Worker, bytes or realm-local handle changed. */
export class ComputeAdmissionBusy extends Error {
  constructor() {
    super("Compute pool budget exceeded");
  }
}

/**
 * Persistent compute pool with one queue and one byte ledger. Running work owns a slot.
 * A cancelled promise settles promptly while its slot remains reserved until
 * cooperative acknowledgement or the watchdog replaces the realm. A reply
 * retains its admission charge while the host's synchronous decoder owns it.
 * The player, Studio and chunk scheduler can share this transport.
 */
export class ComputePool {
  /** Launcher for a fresh realm after first demand or worker loss. */
  private readonly launch: () => ComputeWorkerPort;
  /** Pinned host admission and watchdog limits. */
  private readonly limits: Required<Omit<ComputePoolLimits, "workers">> & {
    readonly workers: 1 | 2;
  };
  /** Bounded queue sorted on dispatch, with stable priority and key ordering. */
  private readonly queue: Pending[] = [];
  /** Realm zero retains installed tokens. A second lazy realm serves portable jobs only. */
  private readonly slots: readonly [ComputeSlot, ComputeSlot?];
  /** Bytes charged to preparing, queued and running work. */
  private reserved = 0;
  /** Metadata only: ordinary and portable waiters, including small lanes, in arrival order,
   * plus the single retiring factory if any. Only the reserved head prepares. */
  private readonly deferred: DeferredAdmission[] = [];
  /** One converted head in the existing priority queue. Protect its eventual dispatch
   * from an endless stream of later jobs while allowing already accepted work to finish. */
  private deferredPending: { readonly entry: Pending; readonly group: AdmissionClass } | undefined;
  /** Monotonic dispatch ID allocation. */
  private nextId = 1;
  /** Closing is permanent for this owner. */
  private closed = false;
  /** No new realm may dispatch inside the previous realm's terminal callbacks. */
  private retiringRealm = false;
  /** Queue pumping must not re-enter while a worker is being acquired or posted to. */
  private dispatching = false;

  /**
   * @param launch - Factory for an idle worker realm. It must create no domain state.
   * @param limits - Bounded job count, byte reservation and watchdog duration.
   */
  public constructor(
    launch: () => ComputeWorkerPort,
    limits: ComputePoolLimits = defaultComputePoolLimits,
  ) {
    const buffers = limits.buffers ?? 64;
    const workers = limits.workers ?? 1;
    for (const cap of [limits.jobs, limits.bytes, buffers, limits.watchdogMs]) {
      if (!Number.isSafeInteger(cap) || cap < 1)
        throw new RangeError("Invalid compute pool budget");
    }
    if (limits.watchdogMs > 0x7fffffff) throw new RangeError("Invalid compute watchdog duration");
    if (workers !== 1 && workers !== 2) throw new RangeError("Invalid compute worker count");
    this.launch = launch;
    this.limits = { ...limits, buffers, workers };
    this.slots = workers === 2 ? [{}, {}] : [{}];
  }

  /** Entire transport reservation limit, including cancelled but still-owned work. */
  public get byteLimit(): number {
    return this.limits.bytes;
  }

  /** Maximum concurrent ready independent jobs, not a second memory allowance. */
  public get parallelism(): 1 | 2 {
    return this.limits.workers;
  }

  /**
   * @param job - Host-owned request. Inputs and transfer ownership remain reserved until settlement.
   * @returns Typed output or a failure due to admission, cancellation, watchdog or transport.
   */
  public submit<Result>(job: ComputeJob<Result>): Promise<Result> {
    return this.enqueue(job);
  }

  /** @param job - The regular delivery task. @param admission - Existing preparation credit, if any.
   * @returns The same running and decoder lifecycle for direct and deferred work. */
  private enqueue<Result>(job: ComputeJob<Result>, admission?: DeferredAdmission): Promise<Result> {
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
    // A later submitter cannot repeatedly consume freed bytes while the
    // admitted waiter drains previously accepted work. No extra input was
    // admitted with that waiter; the job scheduler is still this one queue.
    if (admission) {
      if (
        this.deferred[0] !== admission ||
        !admission.started ||
        admission.bytes !== job.reserveBytes ||
        this.retired(job.signal)
      )
        return Promise.reject(new DOMException("Compute job cancelled", "AbortError"));
    } else {
      if (job.reserveBytes > this.limits.bytes)
        return Promise.reject(new Error("Compute pool budget exceeded"));
      if (
        this.deferredPending ||
        this.deferred.some((waiting) => !waiting.started) ||
        !this.fits(job.reserveBytes)
      )
        return Promise.reject(new ComputeAdmissionBusy());
    }

    const id = this.nextId++;
    if (admission) admission.move();
    else this.reserved += job.reserveBytes;
    return new Promise<Result>((resolve, reject) => {
      const entry: Pending = {
        id,
        key: job.key,
        priority: job.priority,
        portable: job.portable === true,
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
      if (admission) this.deferredPending = { entry, group: admission.group };
      this.queue.push(entry);
      this.dispatch();
    });
  }

  /**
   * @param request - One metadata-only deferred preparation, within the same byte ceiling.
   * @returns The ordinary typed result after credit, preparation, worker and decoder settle.
   * Refuses excess pre-queue requests. A cancelled factory stays charged until it settles;
   * all accepted classes respect arrival order.
   */
  public submitDeferred<Result>(request: DeferredComputeJob<Result>): Promise<Result> {
    if (this.closed) return Promise.reject(new Error("Compute pool closed"));
    const { key, priority, reserveBytes: bytes, signal: owner, prepare, portable } = request;
    const small = request.small === true;
    // Serial compatibility keeps the original small lane. A parallel surface can
    // reserve two neighbouring metadata jobs alongside a single small stock job.
    const group: AdmissionClass = !small
      ? portable
        ? "portable"
        : "normal"
      : portable && this.parallelism === 2
        ? "portable-small"
        : "small";
    if (owner.aborted)
      return Promise.reject(new DOMException("Compute job cancelled", "AbortError"));
    if (
      !key.length ||
      key.length > 256 ||
      !Number.isSafeInteger(priority) ||
      !Number.isSafeInteger(bytes) ||
      bytes < 1 ||
      bytes > this.limits.bytes ||
      (small && bytes > smallReservationBytes) ||
      typeof prepare !== "function"
    )
      return Promise.reject(new RangeError("Invalid deferred compute job"));
    if (
      Number(this.deferredPending?.group === group) +
        this.deferred.filter((entry) => entry.group === group && !entry.signal.aborted).length >=
      (group === "portable-small" ? this.parallelism : 1)
    )
      return Promise.reject(new Error("Deferred compute admission occupied"));

    const stop = new AbortController();
    const signal = AbortSignal.any([owner, stop.signal]);
    return new Promise<Result>((resolve, reject) => {
      const admission: DeferredAdmission = {
        bytes,
        group,
        signal,
        started: false,
        run: () => {
          void build();
        },
        cancel: () => {
          stop.abort();
        },
        move: () => {
          finish(true);
        },
      };
      const finish = (moved = false) => {
        const index = this.deferred.indexOf(admission);
        if (index < 0) return;
        this.deferred.splice(index, 1);
        signal.removeEventListener("abort", cancel);
        if (admission.started && !moved) this.reserved -= bytes;
        // Conversion transfers the same credit and is about to install the
        // pending-queue fence. Only real release can wake here.
        if (!moved) this.wakeDeferred();
      };
      const cancel = () => {
        // Waiting did not allocate. A running factory may still own its
        // bytes even when the caller's promise is already rejected.
        reject(new DOMException("Compute job cancelled", "AbortError"));
        if (!admission.started) finish();
      };
      const build = async () => {
        try {
          signal.throwIfAborted();
          const input = await prepare(signal);
          signal.throwIfAborted();
          if (small && input.transfer?.length)
            throw RangeError("Small compute input cannot transfer");
          void this.enqueue(
            { ...input, key, priority, reserveBytes: bytes, signal, ...(portable && { portable }) },
            admission,
          ).then(resolve, reject);
        } catch (error) {
          reject(error instanceof Error ? error : new Error("Deferred compute preparation failed"));
        } finally {
          finish();
        }
      };
      this.deferred.push(admission);
      signal.addEventListener("abort", cancel, { once: true });
      this.wakeDeferred();
    });
  }

  /** @param signal - Exact job lifetime. @returns Whether an input callback could have retired the job. */
  private retired(signal: AbortSignal | undefined): boolean {
    return this.closed || signal?.aborted === true;
  }

  /** @param bytes - Proposed additional credit. @returns Whether one more job fits both caps. */
  private fits(bytes: number): boolean {
    return (
      this.queue.length +
        this.slots.reduce((count, slot) => count + Number(slot?.running !== undefined), 0) +
        Number(this.deferred[0]?.started === true) <
        this.limits.jobs && bytes <= this.limits.bytes - this.reserved
    );
  }

  /** Promote the existing waiter at a real capacity boundary only. The microtask
   * runs user preparation outside a decoder, abort callback or worker event. */
  private wakeDeferred(): void {
    const admission = this.deferred[0];
    // Do not let a newer high-priority factory jump an earlier converted
    // head while the existing queue still owns the worker slot.
    if (
      this.closed ||
      this.deferredPending ||
      !admission ||
      admission.started ||
      !this.fits(admission.bytes)
    )
      return;
    admission.started = true;
    this.reserved += admission.bytes;
    queueMicrotask(() => {
      admission.run();
    });
  }

  /**
   * End an unused transport epoch after its scoped borrowers have aborted.
   * The retained capacity owner is distinct from the Worker: a canceled
   * SHA/encoder or reentrant decoder may still hold its original charge.
   * A successor uses the same ledger and starts a fresh Worker only on dispatch.
   */
  public retireUnusedRealm(): void {
    if (this.closed || this.retiringRealm) return;
    this.retiringRealm = true;
    try {
      const error = new DOMException("Compute realm retired", "AbortError");
      for (const slot of this.slots) {
        if (!slot) continue;
        const run = slot.running;
        this.dropWorker(slot);
        if (run !== undefined && slot.running === run)
          this.interrupt(slot, run, error, "cancelled", "RealmRetired");
      }
    } finally {
      this.retiringRealm = false;
    }
    this.dispatch();
  }

  /**
   * Permanently close the owner and release its worker, queue and reservations.
   * Existing promises reject as cancelled. Late replies from this realm have
   * no way to mutate the next owner.
   */
  public dispose(): void {
    if (this.closed) return;
    this.closed = true;
    for (const waiter of [...this.deferred]) waiter.cancel();
    for (const slot of this.slots) if (slot) this.dropWorker(slot);
    const error = new DOMException("Compute pool released", "AbortError");
    while (this.queue.length !== 0) {
      const job = this.queue.pop();
      if (job !== undefined) {
        this.release(job);
        job.fail(error);
      }
    }
    for (const slot of this.slots)
      if (slot?.running) this.interrupt(slot, slot.running, error, "cancelled", "PoolDisposed");
  }

  /** @param job - Settled entry whose listener and admission accounting must be released exactly once. */
  private release(job: Pending): void {
    job.signal?.removeEventListener("abort", job.onAbort);
    if (this.deferredPending?.entry === job) this.deferredPending = undefined;
    this.reserved -= job.bytes;
    this.wakeDeferred();
  }

  /** @param slot - Owner of the terminal receipt. @param run - Its exact dispatch. */
  private endRunning(slot: ComputeSlot, run: Running): void {
    if (slot.running !== run) return;
    slot.running = undefined;
    clearTimeout(run.timer);
    this.release(run.job);
  }

  /** @param slot - Clear realm ownership before terminating, fencing even synchronous events. */
  private dropWorker(slot: ComputeSlot): void {
    const worker = slot.worker;
    slot.worker = undefined;
    try {
      worker?.dispose();
    } catch {
      // A lost transport cannot retain the queue or byte reservations.
    }
  }

  /** @param slot - Exact transport owner. @returns Its current or newly started realm. */
  private getWorker(slot: ComputeSlot): ComputeWorkerPort {
    if (slot.worker !== undefined) return slot.worker;
    const worker = this.launch();
    slot.worker = worker;
    worker.listen(
      (value) => {
        if (slot.worker === worker) this.receive(slot, value);
      },
      () => {
        if (slot.worker === worker) this.loseWorker(slot, "WorkerFailure");
      },
    );
    return worker;
  }

  /** Launch the highest-priority eligible job without bypassing any resource charge. */
  private dispatch(): void {
    if (this.dispatching) return;
    this.dispatching = true;
    try {
      while (!this.closed && !this.retiringRealm && this.queue.length !== 0) {
        const [primary, extra] = this.slots;
        const primaryFree = primary.running === undefined;
        const extraFree = extra !== undefined && extra.running === undefined;
        if (!primaryFree && !extraFree) break;
        this.queue.sort(
          (a, b) =>
            b.priority - a.priority || (a.key < b.key ? -1 : a.key > b.key ? 1 : a.id - b.id),
        );
        const index = primaryFree ? 0 : this.queue.findIndex((job) => job.portable);
        if (index < 0) break;
        const [job] = this.queue.splice(index, 1);
        if (!job) break;
        // Fill the primary first unless another primary-only job is waiting.
        // A single isolated independent request does not start a second realm.
        const slot =
          extraFree &&
          job.portable &&
          (!primaryFree || this.queue.some((pending) => !pending.portable))
            ? extra
            : primary;
        this.start(slot, job);
      }
    } finally {
      this.dispatching = false;
    }
  }

  /** @param slot - Chosen idle worker. @param job - Entry retaining the existing queue charge. */
  private start(slot: ComputeSlot, job: Pending): void {
    const timer = setTimeout(() => {
      if (slot.running?.job === job) this.loseWorker(slot, "Watchdog");
    }, this.limits.watchdogMs);
    // The shifted job already owns the slot. Even trusted observation
    // callbacks can synchronously submit, cancel or close the pool.
    const run: Running = { job, timer, span: undefined, posted: false, receiving: false };
    slot.running = run;
    if (this.deferredPending?.entry === job) {
      this.deferredPending = undefined;
      this.wakeDeferred();
    }
    try {
      run.span = job.observe?.();
    } catch {
      // Telemetry startup is independent of queue and worker ownership.
    }
    if (slot.running !== run) {
      // Reentrant teardown happened before an observation handle existed.
      this.finish(run, "cancelled", "DispatchRetired");
      return;
    }
    try {
      const worker = job.cancelled ? undefined : this.getWorker(slot);
      if (slot.running !== run) return;
      if (!worker || job.cancelled) {
        this.endRunning(slot, run);
        this.finish(run, "cancelled", "CancelledBeforeDispatch");
        return;
      }
      run.posted = true;
      worker.send(job.command, job.transfer);
    } catch {
      // A failed start or post cannot keep the slot reserved. Retry policy
      // belongs to the attempt owner because a transfer may have detached.
      if (slot.running === run) this.failRunning(slot, "DispatchFailed");
    }
  }

  /** @param job - Entry whose caller aborted or retired its branch. */
  private abort(job: Pending): void {
    job.cancelled = true;
    job.fail(new DOMException("Compute job cancelled", "AbortError"));
    const slot = this.slots.find((entry) => entry?.running?.job === job);
    if (slot?.running) {
      if (slot.running.receiving || !slot.running.posted) return;
      try {
        slot.worker?.send({ kind: "compute.cancel", version: 1, id: job.id }, []);
      } catch {
        this.loseWorker(slot, "CancelPostFailed");
      }
      return;
    }
    const queued = this.queue.indexOf(job);
    if (queued >= 0) {
      this.queue.splice(queued, 1);
      this.release(job);
    }
  }

  /** @param slot - Current worker owner. @param value - Untrusted transport reply. */
  private receive(slot: ComputeSlot, value: unknown): void {
    if (!isComputeReply(value)) {
      this.loseWorker(slot, "InvalidEnvelope");
      return;
    }
    const run = slot.running;
    // A reply can be obsolete across dispatches or reentrant during validation.
    if (run === undefined || !run.posted || value.id !== run.job.id || run.receiving) return;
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
    this.endRunning(slot, run);
    this.finish(run, run.interruption?.outcome ?? outcome, run.interruption?.reason ?? reason);
    this.dispatch();
  }

  /** @param slot - Failed transport. @param reason - Stable watchdog or transport classification. */
  private loseWorker(slot: ComputeSlot, reason: string): void {
    this.failRunning(slot, reason);
    this.dispatch();
  }

  /** @param slot - Failed worker only. @param reason - Stable replacement classification. */
  private failRunning(slot: ComputeSlot, reason: string): void {
    const run = slot.running;
    this.dropWorker(slot);
    if (run !== undefined && slot.running === run)
      this.interrupt(
        slot,
        run,
        new Error(reason),
        run.job.cancelled ? "cancelled" : "error",
        reason,
      );
  }

  /**
   * @param run - Exact current dispatch, still charged until its decoder exits.
   * @param slot - Owner of that exact dispatch.
   * @param error - Rejection emitted before any value from this dispatch can be delivered.
   * @param outcome - Terminal classification.
   * @param reason - Bounded telemetry reason.
   */
  private interrupt(
    slot: ComputeSlot,
    run: Running,
    error: Error,
    outcome: Outcome,
    reason: string,
  ): void {
    run.job.fail(error);
    if (run.receiving) {
      run.interruption ??= { outcome, reason };
      return;
    }
    this.endRunning(slot, run);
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
