# Browser compute transport

[Parent overview](../README.md)

Owns the persistent worker transport, admitted job queue, transfer limits, cancel/timeout behavior and the versioned command envelope. Jobs do not write World state or own Babylon resources.

**Entry point:** [compute-browser.ts](compute-browser.ts). The worker entry retains the normal Vite module-worker URL. Run the foundation browser worker probe or unit compute-pool tests.

Player Site (including grouped walking), elevation, furnishing, sight and the Studio
world probe borrow submit-only ports from `acquireBrowserCompute` in the same page.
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
The [two-realm regional audit](../../../tests/integration/settlement/site-regional-sequence.test.ts)
measures a separate limit from independent G terrain work. A cold signed
Site page consumes the full 8 MiB admission. A warm compact read still
reserves 6 MiB + 2 KiB. Two such reads cannot overlap under the common
8 MiB ceiling, even if granted portable scheduling in the test. A
compact read _does_ dispatch alongside a small probe on a second real
Worker, but correctly returns `source-missing`: the verified survey
memo belongs to the original realm. Cancelling that result issues no
retry, and the original realm reproduces both exact regional choices
without changing World history. Two-region selection is therefore
interleaved readback, not dual-Worker native planning. A future portable
measurement must provide a verifiable cold source and a genuinely
smaller whole-job footprint, not assume a duplicated or movable memo.

The [portable regional-page receiver](../composition/site/regional-page.ts)
is that smaller **explicit read** for one already qualified exterior
terrain page. It provides the original signed carrier and a canonical
single-page scope to each realm, not a memo or a World writer. The Worker
checks the original recipe and command digests, installed seed and
retained singleton charter before emitting. The host independently checks
the page frame and indexed buffer bytes. This profile caps the decoded
source at 192 KiB (up to 32 × 32 stations), the ownerless page at 128 KiB,
and its charged input, scratch and output at 3 MiB per operation. These
are the logical compute-ledger bounds, not V8 heap or device benchmarks.
[Two cold real Workers](../../../tests/integration/settlement/site-regional-portable-page.test.ts)
process two such addresses within the same 8 MiB pool and reproduce the
serialized pages; one Worker is still valid. This does not change G or
the default review lane, grant new residents, offload road/lot planning,
or make the terrain store writable from a Worker.

The player optic token remains scoped to its exact capture. It borrows through its
bounded release receipt rather than starting a second realm or terminating a sibling's
worker. The [terrain and resident optics probe](../../../tests/integration/perception/player-compute.test.ts)
checks a stale eye, genuine native index replacement and exact release. A
[pre-admission refusal](compute-pool.ts) at the job/byte limit or behind a
waiting admission consumes no job, credit or transfer. It gives an unavailable
observation without discarding a still-current index or launching a retry.
Once there is room, the next explicit same-stamp observation only casts again.
If the native index is genuinely missing or the reply invalid, the original
invalidation and fresh-install path still applies. None of these outcomes
alters World state or grants sight after an eye or source lifetime has retired.

The [mixed real Worker regression](../../../tests/integration/perception/optics-admission-pressure.test.ts)
holds an independently measured terrain reply while a Site request with an
8 MiB admission charge waits its turn. Three refused optical attempts dispatch no operation; the charged
Site request still progresses, and the next observation uses the same token and
returns the same evidence without another geometry transfer. A portable 3 MiB
Scout can overtake a held optical reply on a second realm, or follow its release
on one Worker. Cancelling the eye at the receipt barrier discloses no old result.
These are several independent source owners sharing one pool, not shared World
writer authority, a browser performance run, or a phone benchmark.

The primary realm is the only home of retained site and optical tickets.
An independently reproducible signed terrain cell can additionally use a second
realm on hosts reporting at least four logical CPUs and no low-memory hint.
This shares the same queue and 8 MiB encoded-work ledger, including both live
slots, decoder time and cancelled work awaiting acknowledgement. It does not
create an extra byte limit. A crash or invalid envelope revokes only the owning
slot; a late reply cannot deliver to the other's decoder. A one-worker host uses
the same address, recipe, schema and budgets.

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
[Ordinary landscape flight](../terrain/generation/README.md) applies the small
class to one or two cell producers and its one serialized stock stage. The bounded fresh terrain
survey also uses that lane, so a busy Site binder cannot permanently refuse a
valid World generation before the first reference triangle read. The
[epoch rollover regression](../../../tests/integration/nature/flight-compute-pressure.test.ts)
holds a real encoded Site packet between loans, independently remeasures the
successor terrain, and observes its 25 mounted landscape pages and the next
verified Site geometry in sequence under the same cap.
Dispatch latches each slot before invoking diagnostics so reentrant observers
cannot reuse an occupied slot or undo its credit.

[Standard Site preparation](site/README.md#standard-initial-preparation) borrows
this same port for initial planning and verified near geometry across Site editions. Cold recovery
waits behind charged terrain without allocating the Site packet or requiring a
new World request. The loan ends after final Site readback. A later
[signed frontier](site/README.md#standard-spectator-continuation)
uses its own loan on the same transport, not the initial one. Walking and
continuing authoring keep separate lifetime fences through the same ledger.

The Site receiver checks cancellation and its own World lease before
interpreting a transport failure or handing off a terminal join. Only live
output is eligible for geometry and attribution diagnostics; copied Worker
packets cannot supply a host lifetime. The [readback race](../../../tests/integration/assets/site-part-readback.test.ts)
holds a partially read revision, commits a normal amendment and delivers the
old packet twice while a fresh verified join takes the same single Worker.
The prior event prefix and resumed World remain byte-exact.

Submodules: [logic](logic/README.md) and [bounded road-footing trials](road-seats/README.md).

[Static optical snapshots](../perception/README.md#shared-worker-execution) use one bounded realm-local index. Installing, casting and releasing are ordinary read-only compute jobs with explicit trace context.

The [compute pool unit tests](../../../tests/unit/compute-pool.test.ts) exercise
cancellation, duplicates, disposal and one-slot recovery during validation. An
[integration terrain receipt](../../../tests/integration/nature/landscape-worker.test.ts)
runs the installed terrain kernel with real buffer detachment, refuses competing
admission during decode and checks the neighboring seam after credit is released.
