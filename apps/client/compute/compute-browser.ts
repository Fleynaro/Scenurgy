import { ComputePool } from "./compute-pool";

/**
 * Create the client compute owner without starting a worker. The first request
 * starts a dedicated realm and subsequent jobs share it until disposal or loss.
 *
 * @returns Lazy compute pool for the owning entry point.
 */
export function createBrowserComputePool(): ComputePool {
  return new ComputePool(() => {
    const worker = new Worker(new URL("./compute.worker.ts", import.meta.url), { type: "module" });
    return {
      listen: (receive, fail) => {
        // Browser Worker replies are asynchronous tasks, never callbacks
        // reentering the pool's dispatch operation.
        worker.addEventListener("message", (event: MessageEvent<unknown>) => {
          receive(event.data);
        });
        worker.addEventListener("messageerror", fail);
        worker.addEventListener("error", fail);
      },
      send: (command, transfer) => {
        worker.postMessage(command, [...transfer]);
      },
      dispose: () => {
        worker.terminate();
      },
    };
  });
}

/** One module realm and admission budget. Resident state can borrow this worker
 * only with its own bounded token and explicit retirement, separate from the loan. */
let active: { readonly pool: ComputePool; users: number } | undefined;

/**
 * @param owner - Active view lifetime. An already closed view cannot acquire.
 * @returns Scoped submission methods and idempotent release. The first job, not the
 * loan, starts the worker. The last release retires the whole realm immediately.
 */
export function acquireBrowserCompute(owner: AbortSignal) {
  owner.throwIfAborted();
  const session = (active ??= { pool: createBrowserComputePool(), users: 0 });
  session.users++;
  const lifetime = new AbortController();

  /** Retire just this view. The pool keeps cancelled running work charged
   * until it hears back or loses the worker, even if a sibling is waiting. */
  function release() {
    if (lifetime.signal.aborted) return;
    owner.removeEventListener("abort", release);
    lifetime.abort();
    if (--session.users === 0) {
      active = undefined;
      session.pool.dispose();
    }
  }
  owner.addEventListener("abort", release, { once: true });
  const port: Pick<ComputePool, "byteLimit" | "submit" | "submitDeferred"> = {
    /** Report the common ceiling, not a second reservation for this borrower. */
    get byteLimit() {
      return session.pool.byteLimit;
    },
    /** @param job - Same scheduling and transfer contract as direct submission.
     * @returns The owner's typed result, or cancellation if either lifetime ends. */
    submit(job) {
      if (lifetime.signal.aborted)
        return Promise.reject(new DOMException("Compute loan released", "AbortError"));
      // Keep per-attempt cancellation independent of both this view's other
      // jobs and jobs using the same transport on behalf of another view.
      const signal = job.signal ? AbortSignal.any([lifetime.signal, job.signal]) : lifetime.signal;
      return session.pool.submit({ ...job, signal });
    },
    /** @param job - Metadata-only deferred request. @returns The same pool receipt scoped to this loan. */
    submitDeferred(job) {
      if (lifetime.signal.aborted)
        return Promise.reject(new DOMException("Compute loan released", "AbortError"));
      const signal = AbortSignal.any([lifetime.signal, job.signal]);
      return session.pool.submitDeferred({ ...job, signal });
    },
  };
  return { port, release };
}
