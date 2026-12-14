# Browser compute transport

[Parent overview](../README.md)

Owns the persistent worker transport, admitted job queue, transfer limits, cancel/timeout behavior and the versioned command envelope. Jobs do not write World state or own Babylon resources.

**Entry point:** [compute-browser.ts](compute-browser.ts). The worker entry retains the normal Vite module-worker URL. Run the foundation browser worker probe or unit compute-pool tests.

Studio, the reference probe, bound asset views and optical observations
borrow submit-only ports from `acquireBrowserCompute` on the same page.
The world editor separately owns a [dedicated generation worker](../generation/README.md)
with the same bounded transport primitives, but a distinct job protocol.
Overlapping lifetimes share the existing queue, reservations
and watchdog, not a second scheduler. Releasing one port cancels its jobs without
closing another port. A reply still owns the slot and its byte reservation while the
host's synchronous decoder validates transferred buffers. Reentrant cancellation or
close rejects that exact job and cannot release the reservation twice. Only after
validation does successful output become the caller's responsibility. The last
release fences and terminates its worker realms immediately; no worker starts just to
hold a port. The module retains the same capacity ledger between loans: a
cancelled encoder or decoder that still owns bytes does not create an independent
budget for a successor. Only already-settling work is retained, not an idle Worker,
old view, source cache, or authorized old reply.

The player optic token remains scoped to its exact capture. It borrows through its
bounded release receipt rather than starting a second realm or terminating a sibling's
worker. A
[pre-admission refusal](compute-pool.ts) at the job/byte limit or behind a
waiting admission consumes no job, credit or transfer. It gives an unavailable
observation without discarding a still-current index or launching a retry.
Once there is room, the next explicit same-stamp observation only casts again.
If the native index is genuinely missing or the reply invalid, the original
invalidation and fresh-install path still applies. None of these outcomes
alters World state or grants sight after an eye or source lifetime has retired.

Only the primary realm holds retained optical indexes. Portable jobs
may use a second realm when the configured scheduling and byte limits
allow it. A crash or invalid envelope retires only the owning slot; an
old reply cannot reach another decoder. A single-worker host follows the
same fencing rules.

`submitDeferred` is the opt-in backpressure path. The pool accepts one ordinary
metadata waiter, one full-size portable waiter and one optional `small` metadata
waiter, in their arrival order, without any allocated wire input. With two
workers, up to two additional portable-small waiters can supply independent
cells. They join the same FIFO and do not consume the stock producer's small
position. The portable waiter does not reserve a second worker; it also shares
the exact serial queue on a one-Worker host. Both small classes have a
512 KiB maximum and cannot transfer prepared input buffers.
While waiting, earlier admitted jobs continue to dispatch; a late direct job
cannot take needed credit. Only the head reserves bytes and prepares. Conversion
to the existing worker queue keeps its credit and protects dispatch from later
admission without jumping already queued priorities. A live waiter above its
class limit is refused explicitly.
Cancellation drops a waiter or revokes the active result. A retiring preparation
retains its charge and physical head position until it settles, but does not
occupy its class's one live waiting position. Only bounded cooperative factories
are supported; the pool cannot reclaim buffers held by a never-settling caller.
Direct `submit` behavior is unchanged outside this opt-in admission fence.
Dispatch latches each slot before invoking diagnostics so reentrant observers
cannot reuse an occupied slot or undo its credit.

[Static optical snapshots](../perception/README.md#shared-worker-execution) use one bounded realm-local index. Installing, casting and releasing are ordinary read-only compute jobs with explicit trace context.

The [compute pool unit tests](../../../tests/unit/compute-pool.test.ts) exercise
cancellation, duplicates, disposal and one-slot recovery during validation.
