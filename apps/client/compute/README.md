# Browser compute transport

[Parent overview](../README.md)

Owns the persistent worker realm, admitted job queue, transfer limits, cancel/timeout behavior and the versioned command envelope. Jobs do not write World state or own Babylon resources.

**Entry point:** [compute-browser.ts](compute-browser.ts). The worker entry retains the normal Vite module-worker URL. Run the foundation browser worker probe or unit compute-pool tests.

Streamed elevation, furnishing and player sight borrow submit-only ports from `acquireBrowserCompute`
in the same page realm. Overlapping lifetimes share the existing queue, reservations
and watchdog, not a second scheduler. Releasing one port cancels its jobs without
closing another port. A reply still owns the slot and its byte reservation while the
host's synchronous decoder validates transferred buffers. Reentrant cancellation or
close rejects that exact job and cannot release the reservation twice. Only after
validation does successful output become the caller's responsibility. The last
release fences and terminates that realm immediately; no worker starts just to
hold a port. The module retains the same capacity ledger between loans: a
cancelled encoder or decoder that still owns bytes does not create an independent
budget for a successor. Only already-settling work is retained, not an idle Worker,
old view, source cache, or authorized old reply.
The player optic token remains scoped to its exact capture. It borrows through its
bounded release receipt rather than starting a second realm or terminating a sibling's
worker. The [terrain and resident optics probe](../../../tests/integration/perception/player-compute.test.ts)
holds an actual terrain receipt, exercises shared resource pressure, retries an
unavailable optical batch and drains the exact token release on the same worker.
This is not cross-tab sharing or migration of other dedicated deployments.

`submitDeferred` is the opt-in backpressure path. The pool accepts one ordinary
metadata waiter and one optional `small` metadata waiter, in their arrival
order, without any allocated wire input. The small class has a 512 KiB maximum
and cannot transfer input buffers. Neither slot changes the shared 8 MiB total.
While waiting, earlier admitted jobs continue to dispatch; a late direct job
cannot take needed credit. Only the head reserves bytes and prepares. Conversion
to the existing worker queue keeps its credit and protects dispatch from later
admission without jumping already queued priorities. A second live waiter of either
class is refused explicitly.
Cancellation drops a waiter or revokes the active result. A retiring preparation
retains its charge and physical head position until it settles, but does not
occupy its class's one live waiting position. Only bounded cooperative factories
are supported; the pool cannot reclaim buffers held by a never-settling caller.
Direct `submit` behavior is unchanged outside this opt-in admission fence.
[Ordinary landscape flight](../terrain/generation/README.md) applies the small
class to its existing serial cell and stock producer. The bounded fresh terrain
survey also uses that lane, so a busy Site binder cannot permanently refuse a
valid World generation before the first reference triangle read. The
[epoch rollover regression](../../../tests/integration/nature/flight-compute-pressure.test.ts)
holds a real encoded Site packet between loans, independently remeasures the
successor terrain, and observes its 25 mounted landscape pages and the next
verified Site geometry in sequence under the same cap.
Dispatch latches the running slot before invoking diagnostics so reentrant
observers cannot launch a parallel worker request.

[Standard Site preparation](site/README.md#standard-initial-preparation) borrows
this same port for initial planning and verified near geometry. Cold recovery
waits behind charged terrain without allocating the Site packet or requiring a
new World request. The loan ends after final Site readback. A later
[Standard spectator flight](site/README.md#standard-spectator-continuation)
uses its own loan on the same transport, not the initial one. Walking and
continuing authoring retain their distinct existing transport. A dedicated
realm is not started merely to hold a port.

Submodules: [logic](logic/README.md) and [bounded road-footing trials](road-seats/README.md).

[Static optical snapshots](../perception/README.md#shared-worker-execution) use one bounded realm-local index. Installing, casting and releasing are ordinary read-only compute jobs with explicit trace context.

The [compute pool unit tests](../../../tests/unit/compute-pool.test.ts) exercise
cancellation, duplicates, disposal and one-slot recovery during validation. An
[integration terrain receipt](../../../tests/integration/nature/landscape-worker.test.ts)
runs the installed terrain kernel with real buffer detachment, refuses competing
admission during decode and checks the neighboring seam after credit is released.
