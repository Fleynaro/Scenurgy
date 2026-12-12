import { expect, it, vi } from "vitest";
import { ComputePool } from "../../apps/client/compute/compute-pool";
import type { ComputeJob, ComputeWorkerPort } from "../../apps/client/compute/compute-pool";
import type { ComputeCommand, ComputeReply } from "../../apps/client/compute/compute-protocol";
import { isComputeCommand } from "../../apps/client/compute/compute-protocol";

/** Independent endpoint lets each test deliver, drop or replay a message at a precise boundary. */
class FakeWorker implements ComputeWorkerPort {
  /** Actual structured clones of every message submitted to this realm. */
  public readonly sent: ComputeCommand[] = [];
  /** Count of termination calls, retained after disposal to test late events. */
  public disposed = 0;
  /** Captured host listener available even after disposal for obsolete-realm regression tests. */
  private receive: ((reply: unknown) => void) | undefined;
  /** Captured transport failure listener. */
  private reportFailure: (() => void) | undefined;

  /** @param receive - Host message handler. @param fail - Host transport failure handler. */
  public listen(receive: (reply: unknown) => void, fail: () => void): void {
    this.receive = receive;
    this.reportFailure = fail;
  }

  /** @param command - Host control envelope. @param transfer - Buffers to detach at the send boundary. */
  public send(command: ComputeCommand, transfer: readonly ArrayBuffer[]): void {
    this.sent.push(structuredClone(command, { transfer: [...transfer] }));
  }

  /** Observe one owned realm shutdown. */
  public dispose(): void {
    this.disposed++;
  }

  /** @param reply - Value delivered to the host as if emitted by the worker. */
  public reply(reply: unknown): void {
    this.receive?.(reply);
  }

  /** Inject a transport crash independently of worker output. */
  public crash(): void {
    this.reportFailure?.();
  }
}

/**
 * @param key - Stable scheduling key and test input.
 * @param priority - Urgency of the queued job.
 * @param signal - Optional lifecycle cancellation.
 * @returns Job expecting a string output and reserving a fixed test charge.
 */
function job(key: string, priority = 0, signal?: AbortSignal): ComputeJob<string> {
  return {
    key,
    priority,
    input: key,
    reserveBytes: 8,
    ...(signal === undefined ? {} : { signal }),
    decode: (value) => {
      if (typeof value !== "string") throw new TypeError("Expected string");
      return value;
    },
  };
}

/**
 * @param worker - Realm receiving the requests.
 * @param index - Recorded request offset.
 * @param output - Value the independent test delivers for that request.
 */
function complete(worker: FakeWorker, index: number, output: unknown): void {
  const command = worker.sent[index];
  if (command?.kind !== "compute.run") throw new Error("Missing dispatched fixture job");
  worker.reply({
    kind: "compute.completed",
    version: 1,
    id: command.id,
    output,
  } satisfies ComputeReply);
}

it("reuses the worker, transfers ownership and bounds a stable priority queue", async () => {
  const worker = new FakeWorker();
  const launch = vi.fn(() => worker);
  const pool = new ComputePool(launch, { jobs: 3, bytes: 24, watchdogMs: 1000 });
  try {
    const payload = new ArrayBuffer(8);
    const first = pool.submit({ ...job("first"), input: payload, transfer: [payload] });
    expect(payload.byteLength).toBe(0);
    const later = pool.submit(job("z", 1));
    const earlier = pool.submit(job("a", 1));
    expect(worker.sent).toHaveLength(1);
    await expect(pool.submit(job("excess"))).rejects.toThrow("budget exceeded");
    complete(worker, 0, "first result");
    await expect(first).resolves.toBe("first result");
    expect(worker.sent[1]).toMatchObject({ input: "a" });
    // Replaying the previous dispatch cannot decode against the new job.
    complete(worker, 0, "duplicate");
    complete(worker, 1, "a result");
    complete(worker, 2, "z result");
    await expect(earlier).resolves.toBe("a result");
    await expect(later).resolves.toBe("z result");
    expect(launch).toHaveBeenCalledTimes(1);
  } finally {
    pool.dispose();
  }
  expect(worker.disposed).toBe(1);
});

it("frees queued cancellations immediately but holds a retired running slot until acknowledgement", async () => {
  const worker = new FakeWorker();
  const pool = new ComputePool(() => worker, { jobs: 2, bytes: 16, watchdogMs: 1000 });
  const active = new AbortController();
  const queued = new AbortController();
  try {
    const first = pool.submit(job("first", 0, active.signal));
    const removed = pool.submit(job("removed", 0, queued.signal));
    const queuedAbort = expect(removed).rejects.toMatchObject({ name: "AbortError" });
    queued.abort();
    await queuedAbort;
    const third = pool.submit(job("third"));
    const activeAbort = expect(first).rejects.toMatchObject({ name: "AbortError" });
    active.abort();
    await activeAbort;
    expect(worker.sent[1]).toEqual({ kind: "compute.cancel", version: 1, id: 1 });
    expect(worker.sent).toHaveLength(2);
    await expect(pool.submit(job("cannot exceed reservations"))).rejects.toThrow("budget exceeded");
    // The worker may finish just before its cancel message reaches the active
    // task. A tardy success acknowledges retirement but cannot escape the pool.
    complete(worker, 0, "discarded success");
    complete(worker, 2, "third result");
    await expect(third).resolves.toBe("third result");
    expect(worker.disposed).toBe(0);
  } finally {
    pool.dispose();
  }
});

it("replaces an unresponsive realm and discards old responses after watchdog recovery", async () => {
  vi.useFakeTimers();
  const old = new FakeWorker();
  const replacement = new FakeWorker();
  const workers = [old, replacement];
  const pool = new ComputePool(
    () => {
      const worker = workers.shift();
      if (worker === undefined) throw new Error("Unexpected extra realm");
      return worker;
    },
    { jobs: 2, bytes: 16, watchdogMs: 5 },
  );
  try {
    const first = pool.submit(job("stalled"));
    const waiting = pool.submit(job("waiting"));
    const deadline = expect(first).rejects.toThrow("Watchdog");
    await vi.advanceTimersByTimeAsync(5);
    await deadline;
    expect(old.disposed).toBe(1);
    expect(replacement.sent[0]).toMatchObject({ input: "waiting" });
    // Even a reply with the right active ID is invalid from an old realm.
    old.reply({ kind: "compute.completed", version: 1, id: 2, output: "wrong realm" });
    complete(replacement, 0, "valid result");
    await expect(waiting).resolves.toBe("valid result");
  } finally {
    pool.dispose();
    vi.useRealTimers();
  }
});

it("releases byte reservations on task validation failures, crash and disposal", async () => {
  const first = new FakeWorker();
  const second = new FakeWorker();
  const workers = [first, second];
  const pool = new ComputePool(
    () => {
      const worker = workers.shift();
      if (worker === undefined) throw new Error("Unexpected extra realm");
      return worker;
    },
    { jobs: 3, bytes: 16, watchdogMs: 1000 },
  );
  try {
    const invalid = pool.submit(job("invalid output"));
    const afterInvalid = pool.submit(job("following invalid decoder"));
    complete(first, 0, 42);
    await expect(invalid).rejects.toThrow("Invalid compute result");
    expect(first.sent[1]).toMatchObject({ input: "following invalid decoder" });
    complete(first, 1, "same realm recovered");
    await expect(afterInvalid).resolves.toBe("same realm recovered");
    const crashed = pool.submit(job("crashed"));
    const next = pool.submit(job("next"));
    await expect(pool.submit(job("too many reserved bytes"))).rejects.toThrow("budget exceeded");
    first.crash();
    await expect(crashed).rejects.toThrow("WorkerFailure");
    expect(second.sent[0]).toMatchObject({ input: "next" });
    const queued = pool.submit(job("queued at disposal"));
    const rejectedNext = expect(next).rejects.toMatchObject({ name: "AbortError" });
    const rejectedQueued = expect(queued).rejects.toMatchObject({ name: "AbortError" });
    pool.dispose();
    await rejectedNext;
    await rejectedQueued;
    await expect(pool.submit(job("closed"))).rejects.toThrow("closed");
  } finally {
    pool.dispose();
  }
  expect(first.disposed).toBe(1);
  expect(second.disposed).toBe(1);
});

it("rejects malformed or cross-version control messages before task handling", () => {
  expect(isComputeCommand({ kind: "compute.run", version: 1, id: 1, input: "task" })).toBe(true);
  expect(isComputeCommand({ kind: "compute.cancel", version: 1, id: 1 })).toBe(true);
  for (const input of [
    null,
    {},
    { kind: "compute.run", version: 1, id: 1 },
    { kind: "compute.cancel", version: 2, id: 1 },
    { kind: "compute.run", version: 1, id: -1, input: "task" },
  ]) {
    expect(isComputeCommand(input)).toBe(false);
  }
});

it("reports cancellation from inside a result decoder without retaining the worker slot", async () => {
  const worker = new FakeWorker();
  const pool = new ComputePool(() => worker, { jobs: 2, bytes: 16, watchdogMs: 1000 });
  const lifecycle = new AbortController();
  const finish = vi.fn();
  let decoded = 0;
  try {
    const validation = pool.submit({
      ...job("validate", 0, lifecycle.signal),
      decode: () => {
        if (++decoded === 1) complete(worker, 0, "nested duplicate");
        lifecycle.abort();
        return "retired";
      },
      observe: () => ({
        child: () => {
          throw new Error("Unexpected child");
        },
        finish,
      }),
    });
    const following = pool.submit(job("following"));
    const rejected = expect(validation).rejects.toMatchObject({ name: "AbortError" });
    complete(worker, 0, "pending validation");
    await rejected;
    expect(decoded).toBe(1);
    expect(worker.sent).toHaveLength(2); // No cancel for an already answered worker slice.
    expect(worker.sent[1]).toMatchObject({ kind: "compute.run", input: "following" });
    expect(finish).toHaveBeenCalledWith("cancelled", "CancelledDuringDecode", {
      "scenurgy.compute.reserved_bytes": 8,
    });
    complete(worker, 1, "next result");
    await expect(following).resolves.toBe("next result");
  } finally {
    pool.dispose();
  }
});

it("never delivers a decoded result after the shared pool is synchronously closed", async () => {
  const worker = new FakeWorker();
  const pool = new ComputePool(() => worker, { jobs: 2, bytes: 16, watchdogMs: 1000 });
  const finish = vi.fn();
  try {
    const validating = pool.submit({
      ...job("validating"),
      decode: () => {
        pool.dispose();
        return "value from a retired realm";
      },
      observe: () => ({
        child: () => {
          throw new Error("Unexpected child");
        },
        finish,
      }),
    });
    const waiting = pool.submit(job("waiting"));
    const rejected = expect(validating).rejects.toMatchObject({ name: "AbortError" });
    void rejected.catch(() => {});
    const queued = expect(waiting).rejects.toMatchObject({ name: "AbortError" });
    complete(worker, 0, "pre-close reply");
    await Promise.all([rejected, queued]);
    expect(worker.sent).toHaveLength(1);
    expect(worker.disposed).toBe(1);
    expect(finish).toHaveBeenCalledExactlyOnceWith("cancelled", "PoolDisposed", {
      "scenurgy.compute.reserved_bytes": 8,
    });
  } finally {
    pool.dispose();
  }
});
