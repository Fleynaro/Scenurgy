import { ComputePool, defaultComputePoolLimits } from "./compute-pool";

/** Keep one realm when the platform cannot afford another V8/module heap.
 * Browser hints are not mobile release measurements; missing CPU hints default
 * to the conservative serial path, and a reported low memory tier stays serial. */
function browserParallelism(): 1 | 2 {
  if (typeof window === "undefined") return 1;
  const hardware: Navigator & { readonly deviceMemory?: number } = window.navigator;
  return hardware.hardwareConcurrency >= 4 && (hardware.deviceMemory ?? 8) > 4 ? 2 : 1;
}

/**
 * Create the client compute owner without starting a worker. The first request
 * starts a realm and subsequent jobs share it until disposal or loss.
 * One additional realm can work on independent surfaces under the same limits.
 *
 * @returns Lazy compute pool for the owning entry point.
 */
export function createBrowserComputePool(): ComputePool {
  return new ComputePool(
    () => {
      const worker = new Worker(new URL("./compute.worker.ts", import.meta.url), {
        type: "module",
      });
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
    },
    { ...defaultComputePoolLimits, workers: browserParallelism() },
  );
}

/** One module admission budget, including factories still unwinding between
 * transport epochs. An empty ledger holds no Worker or view. Stateful work still
 * needs its own bounded token and explicit retirement, separate from the loan. */
const shared = createBrowserComputePool();
let borrowers = 0;

/**
 * @param owner - Active view lifetime. An already closed view cannot acquire.
 * @returns Scoped submission methods and idempotent release. The first job, not the
 * loan, starts the worker. The last release retires the whole realm immediately.
 */
export function acquireBrowserCompute(owner: AbortSignal) {
  owner.throwIfAborted();
  borrowers++;
  const lifetime = new AbortController();

  /** Retire just this view. The pool keeps cancelled running work charged
   * until it hears back or loses the worker, even if a sibling is waiting. */
  function release() {
    if (lifetime.signal.aborted) return;
    owner.removeEventListener("abort", release);
    lifetime.abort();
    if (--borrowers === 0) shared.retireUnusedRealm();
  }
  owner.addEventListener("abort", release, { once: true });
  const port: Pick<ComputePool, "byteLimit" | "parallelism" | "submit" | "submitDeferred"> = {
    /** Report the common ceiling, not a second reservation for this borrower. */
    get byteLimit() {
      return shared.byteLimit;
    },
    /** Available independent work slots, under the same global byte ceiling. */
    get parallelism() {
      return shared.parallelism;
    },
    /** @param job - Same scheduling and transfer contract as direct submission.
     * @returns The owner's typed result, or cancellation if either lifetime ends. */
    submit(job) {
      if (lifetime.signal.aborted)
        return Promise.reject(new DOMException("Compute loan released", "AbortError"));
      // Keep per-attempt cancellation independent of both this view's other
      // jobs and jobs using the same transport on behalf of another view.
      const signal = job.signal ? AbortSignal.any([lifetime.signal, job.signal]) : lifetime.signal;
      return shared.submit({ ...job, signal });
    },
    /** @param job - Metadata-only deferred request. @returns The same pool receipt scoped to this loan. */
    submitDeferred(job) {
      if (lifetime.signal.aborted)
        return Promise.reject(new DOMException("Compute loan released", "AbortError"));
      const signal = AbortSignal.any([lifetime.signal, job.signal]);
      return shared.submitDeferred({ ...job, signal });
    },
  };
  return { port, release };
}
