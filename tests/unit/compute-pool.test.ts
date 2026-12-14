import { expect, it, vi } from "vitest";
import type { OperationObservation } from "@scenurgy/telemetry";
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

it("keeps one lazy head ahead of later admissions until both earlier jobs have really decoded", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 4, bytes: 24, watchdogMs: 1000 });
  const life = new AbortController();
  let made: ArrayBuffer | undefined, reentrant: Promise<string> | undefined;
  const prepare = vi.fn(() => {
    reentrant = pool.submit(job("reentrant", 100));
    void reentrant.catch(() => {});
    made = new ArrayBuffer(16);
    return {
      input: made,
      transfer: [made],
      decode: (value: unknown) => job("deferred").decode(value),
    };
  });
  const lane = { key: "deferred", priority: 0, reserveBytes: 24, signal: life.signal, prepare };
  try {
    const first = pool.submit({
      ...job("first"),
      decode(output) {
        // The decoder still owns the original transfer and must not wake a factory.
        expect(prepare).not.toHaveBeenCalled();
        return job("first").decode(output);
      },
    });
    const accepted = pool.submit(job("already-queued"));
    const next = pool.submitDeferred(lane);
    expect(prepare).not.toHaveBeenCalled();
    await expect(pool.submitDeferred(lane)).rejects.toThrow("admission occupied");
    await expect(pool.submit(job("early", 100))).rejects.toThrow("budget exceeded");
    complete(worker, 0, "first");
    await expect(first).resolves.toBe("first");
    for (let i = 0; i < 10; i++)
      await expect(pool.submit(job("later-" + String(i), 100))).rejects.toThrow("budget exceeded");
    expect(prepare).not.toHaveBeenCalled();
    expect(worker.sent[1]).toMatchObject({ input: "already-queued" });
    complete(worker, 1, "accepted");
    await expect(accepted).resolves.toBe("accepted");
    await expect.poll(() => worker.sent.length).toBe(3);
    expect(prepare).toHaveBeenCalledOnce();
    expect(made?.byteLength).toBe(0);
    await expect(reentrant).rejects.toThrow("budget exceeded");
    await expect(pool.submit(job("while-delivery-owns-it"))).rejects.toThrow("budget exceeded");
    complete(worker, 2, "new result");
    await expect(next).resolves.toBe("new result");
    const later = pool.submit({ ...job("exactly-full"), reserveBytes: 24 });
    await expect(pool.submit(job("would-prove-double-release"))).rejects.toThrow("budget exceeded");
    complete(worker, 3, "resumed");
    await expect(later).resolves.toBe("resumed");
  } finally {
    life.abort();
    pool.dispose();
  }
});

it("drops cancelled metadata without allocating or blocking ordinary admissions", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 3, bytes: 16, watchdogMs: 1000 });
  const life = new AbortController();
  const prepare = vi.fn(() => job("unused"));
  try {
    const first = pool.submit(job("existing"));
    const waiting = pool.submitDeferred({
      ...job("waiting"),
      reserveBytes: 16,
      signal: life.signal,
      prepare,
    });
    life.abort();
    await expect(waiting).rejects.toMatchObject({ name: "AbortError" });
    const second = pool.submit(job("now-fits"));
    expect(worker.sent).toHaveLength(1);
    complete(worker, 0, "existing");
    complete(worker, 1, "now-fits");
    await expect(first).resolves.toBe("existing");
    await expect(second).resolves.toBe("now-fits");
    expect(prepare).not.toHaveBeenCalled();
  } finally {
    pool.dispose();
  }
});

it.each([false, true])(
  "protects a converted head with loose byte headroom (cancel=%s)",
  async (cancel) => {
    const worker = new FakeWorker(),
      pool = new ComputePool(() => worker, { jobs: 5, bytes: 40, watchdogMs: 1000 });
    const owner = new AbortController();
    const prepare = vi.fn(() => job("protected"));
    try {
      const first = pool.submit(job("first"));
      const earlier = pool.submit(job("earlier", 1));
      const protectedJob = pool.submitDeferred({
        ...job("protected"),
        signal: owner.signal,
        prepare,
      });
      await expect.poll(() => prepare.mock.calls.length).toBe(1);
      expect(worker.sent).toHaveLength(1);
      // Both queue space and bytes are available, but a perpetual stream of
      // newly admitted priority-100 jobs must not starve this paid request.
      for (let i = 0; i < 10; i++)
        await expect(pool.submit(job("later-clearance-" + String(i), 100))).rejects.toThrow(
          "budget exceeded",
        );
      if (cancel) {
        owner.abort();
        await expect(protectedJob).rejects.toMatchObject({ name: "AbortError" });
      }
      complete(worker, 0, "first");
      await expect(first).resolves.toBe("first");
      expect(worker.sent[1]).toMatchObject({ input: "earlier" });
      complete(worker, 1, "earlier");
      await expect(earlier).resolves.toBe("earlier");
      const later = pool.submit(job("later", 100));
      if (!cancel) {
        expect(worker.sent[2]).toMatchObject({ input: "protected" });
        complete(worker, 2, "protected");
        await expect(protectedJob).resolves.toBe("protected");
      }
      complete(worker, cancel ? 2 : 3, "later");
      await expect(later).resolves.toBe("later");
    } finally {
      owner.abort();
      pool.dispose();
    }
  },
);

it("cancels the caller but keeps asynchronous preparation charged until its late result is discarded", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 2, bytes: 16, watchdogMs: 1000 });
  const life = new AbortController(),
    next = new AbortController();
  let completePreparation = () => {};
  const barrier = new Promise<void>((ready) => {
    completePreparation = ready;
  });
  let retained: ArrayBuffer | undefined;
  const successor = vi.fn(() => job("following"));
  try {
    const abandoned = pool.submitDeferred({
      key: "late",
      priority: 0,
      reserveBytes: 16,
      signal: life.signal,
      async prepare(own) {
        retained = new ArrayBuffer(16);
        await barrier; // adversarial delayed hash receipt, never gets transferred
        expect(own.aborted).toBe(true);
        return {
          input: retained,
          transfer: [retained],
          decode: (value: unknown) => job("late").decode(value),
        };
      },
    });
    await expect.poll(() => retained?.byteLength).toBe(16);
    life.abort();
    await expect(abandoned).rejects.toMatchObject({ name: "AbortError" });
    await expect(pool.submit(job("must-wait"))).rejects.toThrow("budget exceeded");
    const following = pool.submitDeferred({
      ...job("following"),
      reserveBytes: 16,
      signal: next.signal,
      prepare: successor,
    });
    void following.catch(() => {});
    await expect(
      pool.submitDeferred({
        ...job("would-double"),
        signal: next.signal,
        prepare: () => job("would-double"),
      }),
    ).rejects.toThrow("admission occupied");
    expect(successor).not.toHaveBeenCalled();
    expect(worker.sent).toHaveLength(0);
    completePreparation();
    await expect.poll(() => worker.sent.length).toBe(1);
    expect(successor).toHaveBeenCalledOnce();
    expect(retained?.byteLength).toBe(16);
    expect(worker.sent[0]).toMatchObject({ input: "following" });
    await expect(pool.submit(job("cannot-overallocate"))).rejects.toThrow("budget exceeded");
    complete(worker, 0, "resumed");
    await expect(following).resolves.toBe("resumed");
  } finally {
    completePreparation();
    life.abort();
    next.abort();
    pool.dispose();
  }
});

it("retires the unused realm inside decode and only then lets its successor take the same credit", async () => {
  const first = new FakeWorker(),
    replacement = new FakeWorker();
  const workers = [first, replacement];
  const pool = new ComputePool(
    () => {
      const worker = workers.shift();
      if (!worker) throw Error("Unexpected third compute epoch");
      return worker;
    },
    { jobs: 1, bytes: 8, watchdogMs: 1000 },
  );
  const old = new AbortController(),
    next = new AbortController();
  const prepare = vi.fn(() => job("replacement"));
  let following: Promise<string> | undefined;
  try {
    const retired = pool.submit({
      ...job("old", 0, old.signal),
      decode() {
        old.abort();
        pool.retireUnusedRealm();
        expect(first.disposed).toBe(1);
        following = pool.submitDeferred({ ...job("replacement"), signal: next.signal, prepare });
        void following.catch(() => {});
        expect(prepare).not.toHaveBeenCalled();
        expect(replacement.sent).toHaveLength(0);
        return "obsolete";
      },
    });
    const refused = expect(retired).rejects.toMatchObject({ name: "AbortError" });
    complete(first, 0, "retired geometry");
    await refused;
    await expect.poll(() => replacement.sent.length).toBe(1);
    expect(prepare).toHaveBeenCalledOnce();
    complete(first, 0, "late duplicate");
    complete(replacement, 0, "new geometry");
    expect(await following).toBe("new geometry");
    expect(first.disposed).toBe(1);
    expect(replacement.disposed).toBe(0);
  } finally {
    old.abort();
    next.abort();
    pool.dispose();
  }
});

it("a deferred dispatch observation cannot reenter an idle-looking worker slot", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 2, bytes: 24, watchdogMs: 1000 });
  const life = new AbortController();
  let sibling: Promise<string> | undefined;
  const observation: OperationObservation = { child: () => observation, finish() {} };
  try {
    const deferred = pool.submitDeferred({
      key: "prepared",
      priority: 0,
      reserveBytes: 8,
      signal: life.signal,
      prepare: () => ({
        ...job("prepared"),
        observe() {
          sibling = pool.submit(job("observer-sibling"));
          void sibling.catch(() => {});
          return observation;
        },
      }),
    });
    void deferred.catch(() => {});
    await expect.poll(() => sibling !== undefined).toBe(true);
    expect(worker.sent).toHaveLength(1);
    expect(worker.sent[0]).toMatchObject({ input: "prepared" });
    complete(worker, 0, "prepared");
    complete(worker, 1, "observer-sibling");
    await expect(deferred).resolves.toBe("prepared");
    await expect(sibling).resolves.toBe("observer-sibling");
  } finally {
    life.abort();
    pool.dispose();
  }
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

it("runs the bounded small waiter in accepted order without admitting a second of either class", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 3, bytes: 24, watchdogMs: 1000 });
  const life = new AbortController();
  /** @param key - Distinct order witness. @param bytes - Existing logical credit. */
  const request = (key: string, bytes: number) => ({
    key,
    priority: 10,
    reserveBytes: bytes,
    signal: life.signal,
    prepare: () => job(key),
  });
  try {
    const held = pool.submit(job("held", 0, life.signal));
    const heavy = pool.submitDeferred(request("heavy", 24));
    const small = pool.submitDeferred({ ...request("small", 8), small: true });
    await expect(pool.submitDeferred(request("second-heavy", 10))).rejects.toThrow("occupied");
    await expect(
      pool.submitDeferred({ ...request("second-small", 8), small: true }),
    ).rejects.toThrow("occupied");
    await expect(pool.submit(job("late-raw", 100))).rejects.toThrow("budget exceeded");
    expect(worker.sent).toHaveLength(1);
    complete(worker, 0, "held");
    await held;
    await expect.poll(() => worker.sent.length).toBe(2);
    expect(worker.sent[1]).toMatchObject({ input: "heavy" });
    const later = pool.submitDeferred({ ...request("later-heavy", 24), priority: 500 });
    await expect(pool.submit(job("late-raw-again", 900))).rejects.toThrow("budget exceeded");
    complete(worker, 1, "heavy");
    await heavy;
    await expect.poll(() => worker.sent.length).toBe(3);
    expect(worker.sent[2]).toMatchObject({ input: "small" });
    complete(worker, 2, "small");
    await expect(small).resolves.toBe("small");
    await expect.poll(() => worker.sent.length).toBe(4);
    expect(worker.sent[3]).toMatchObject({ input: "later-heavy" });
    complete(worker, 3, "later-heavy");
    await later;
  } finally {
    life.abort();
    pool.dispose();
  }
});

it("does not prepare a retired small waiter or retain a forbidden small input transfer", async () => {
  const worker = new FakeWorker(),
    pool = new ComputePool(() => worker, { jobs: 2, bytes: 1024 * 1024, watchdogMs: 1000 });
  const life = new AbortController(),
    retired = new AbortController();
  const prepare = vi.fn(() => job("retired"));
  try {
    const held = pool.submit({ ...job("held"), reserveBytes: 1024 * 1024 });
    const small = {
      key: "small",
      priority: 0,
      reserveBytes: 512 * 1024,
      small: true as const,
      signal: retired.signal,
      prepare,
    };
    await expect(
      pool.submitDeferred({ ...small, reserveBytes: small.reserveBytes + 1 }),
    ).rejects.toThrow("Invalid deferred compute job");
    const abandoned = pool.submitDeferred(small);
    retired.abort();
    await expect(abandoned).rejects.toMatchObject({ name: "AbortError" });
    expect(prepare).not.toHaveBeenCalled();
    const payload = new ArrayBuffer(16);
    const malformed = pool.submitDeferred({
      ...small,
      signal: life.signal,
      prepare: () => ({ ...job("wrong-packet"), transfer: [payload] }),
    });
    void malformed.catch(() => {});
    complete(worker, 0, "held");
    await held;
    await expect(malformed).rejects.toThrow("Small compute input cannot transfer");
    expect(payload.byteLength).toBe(16);
    expect(prepare).not.toHaveBeenCalled();
    const entire = pool.submit({ ...job("entire"), reserveBytes: 1024 * 1024 });
    expect(worker.sent).toHaveLength(2);
    complete(worker, 1, "entire");
    await entire;
  } finally {
    life.abort();
    retired.abort();
    pool.dispose();
  }
});

it.each([false, true])(
  "a full-size portable waiter shares one serial queue, portable first: %s",
  async (portableFirst) => {
    const worker = new FakeWorker();
    const pool = new ComputePool(() => worker, { jobs: 4, bytes: 32, watchdogMs: 1000 });
    const life = new AbortController();
    const first = portableFirst ? "preview" : "frontier";
    const second = portableFirst ? "frontier" : "preview";
    const prepare = vi.fn((key: string) => job(key));
    const demand = (key: string) => ({
      key,
      priority: 0,
      reserveBytes: 32,
      signal: life.signal,
      ...(key === "preview" && { portable: true as const }),
      prepare: () => prepare(key),
    });
    try {
      const held = pool.submit({ ...job("held"), reserveBytes: 32 });
      const earlier = pool.submitDeferred(demand(first));
      const later = pool.submitDeferred(demand(second));
      void earlier.catch(() => {});
      void later.catch(() => {});
      await expect(pool.submitDeferred(demand("preview"))).rejects.toThrow("occupied");
      await expect(pool.submitDeferred(demand("frontier"))).rejects.toThrow("occupied");
      expect(prepare).not.toHaveBeenCalled();
      expect(worker.sent).toHaveLength(1);
      complete(worker, 0, "held");
      await held;
      await expect.poll(() => worker.sent.length).toBe(2);
      expect(worker.sent[1]).toMatchObject({ input: first });
      complete(worker, 1, first);
      await expect(earlier).resolves.toBe(first);
      await expect.poll(() => worker.sent.length).toBe(3);
      expect(worker.sent[2]).toMatchObject({ input: second });
      complete(worker, 2, second);
      await expect(later).resolves.toBe(second);
    } finally {
      life.abort();
      pool.dispose();
    }
  },
);

it("runs independent cells concurrently without moving retained jobs or multiplying credit", async () => {
  const primary = new FakeWorker(),
    spare = new FakeWorker(),
    replacement = new FakeWorker();
  const realms = [primary, spare, replacement];
  const pool = new ComputePool(
    () => {
      const next = realms.shift();
      if (!next) throw Error("Unexpected compute slot");
      return next;
    },
    { jobs: 3, bytes: 24, workers: 2, watchdogMs: 1000 },
  );
  try {
    const source = pool.submit(job("open-retained-source"));
    const reader = pool.submit(job("consume-retained-source", 100));
    const portable = pool.submit({ ...job("detached-landscape"), portable: true });
    void portable.catch(() => {});
    expect(primary.sent).toHaveLength(1);
    expect(spare.sent[0]).toMatchObject({ input: "detached-landscape" });
    await expect(pool.submit(job("above-common-cap"))).rejects.toThrow("budget exceeded");
    // Even the correct source job ID may not be delivered from another realm.
    spare.reply({ kind: "compute.completed", version: 1, id: 1, output: "wrong" });
    spare.crash();
    await expect(portable).rejects.toThrow("WorkerFailure");
    expect(primary.disposed).toBe(0);
    expect(spare.disposed).toBe(1);
    const retry = pool.submit({ ...job("second-detached-cell"), portable: true });
    spare.reply({ kind: "compute.completed", version: 1, id: 4, output: "obsolete" });
    complete(replacement, 0, "valid elsewhere");
    await expect(retry).resolves.toBe("valid elsewhere");
    complete(primary, 0, "primary source");
    complete(primary, 1, "retained reader");
    await expect(source).resolves.toBe("primary source");
    await expect(reader).resolves.toBe("retained reader");
  } finally {
    pool.dispose();
  }
  expect(primary.disposed).toBe(1);
  expect(replacement.disposed).toBe(1);
});

it("caps two independent waiters and keeps both retirement charges until actual terminal receipts", async () => {
  const primary = new FakeWorker(),
    spare = new FakeWorker();
  const realms = [primary, spare];
  const pool = new ComputePool(
    () => {
      const next = realms.shift();
      if (!next) throw Error("Unexpected compute slot");
      return next;
    },
    { jobs: 2, bytes: 16, workers: 2, watchdogMs: 1000 },
  );
  const first = new AbortController(),
    other = new AbortController(),
    next = new AbortController();
  const prepared = vi.fn((key: string) => job(key));
  const cell = (key: string) => ({
    key,
    priority: 0,
    reserveBytes: 8,
    signal: next.signal,
    portable: true as const,
    small: true as const,
    prepare: () => prepared(key),
  });
  try {
    const left = pool.submit({ ...job("left", 0, first.signal), portable: true });
    const right = pool.submit({ ...job("right", 0, other.signal), portable: true });
    const leftAbort = expect(left).rejects.toMatchObject({ name: "AbortError" });
    const rightAbort = expect(right).rejects.toMatchObject({ name: "AbortError" });
    first.abort();
    other.abort();
    await Promise.all([leftAbort, rightAbort]);
    const west = pool.submitDeferred(cell("west"));
    const east = pool.submitDeferred(cell("east"));
    await expect(pool.submitDeferred(cell("unbounded"))).rejects.toThrow("admission occupied");
    expect(prepared).not.toHaveBeenCalled();
    complete(spare, 0, "obsolete right");
    await expect.poll(() => spare.sent.length).toBe(3);
    expect(prepared.mock.calls).toEqual([["west"]]);
    complete(primary, 0, "obsolete left");
    await expect.poll(() => primary.sent.length).toBe(3);
    expect(prepared.mock.calls).toEqual([["west"], ["east"]]);
    complete(primary, 2, "east");
    complete(spare, 2, "west");
    await expect(west).resolves.toBe("west");
    await expect(east).resolves.toBe("east");
  } finally {
    pool.dispose();
  }
});
