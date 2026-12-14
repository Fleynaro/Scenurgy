# Terrain generation and jobs

[Parent overview](../README.md)

Pins the reference terrain edition and binds semantic requirements to worker-produced height and ecology data. Local planning evidence cannot commit a result on its own.

**Entry point:** [terrain-generation.ts](../../../../asset-packs/nature/specialists/elevation/terrain-generation.ts). Semantic terrain tests check generation and atomic publication; worker survey tests exercise the transported bounds.

The [worker survey](terrain-worker-survey.ts) uses the common pool's small
metadata lane when available: one 128 KiB reference tile at a time, with
unchanged cancellation and decoding. Closing a previous view while its charged
encoder is unwinding does not turn a valid new terrain World into a refusal.
Independent direct-only ports keep their existing scheduling contract.

The player inspector receives the low and high elevations from the accepted reference triangulation after commitment. It links each checked minimum, in metres, to its admitted constraint ID. On cold readback the [region reader](../terrain-region.ts) can remeasure the geometry from the published design and seed. Historical thresholds require the original request. The role and World owner come from the publication receipt.

[The terraced-reach survey](../../../../asset-packs/settlement/reference-surveys/terraced-reach.ts) owns the shared deterministic terrain and a
verified water read for this reference edition. Legacy river-site consumers and the
demand-led access composition use the same instrument. It does not know semantic owner roles,
choose a passage provider or authorize World writes.

[Directional flight demand](flight-window.ts) predicts one 64 m cell in the direction
of motion, including reverse and strafe. It shares a five-by-five window through
[DetailResidency](../../../../packages/generation/spatial/detail/README.md) with a hard
limit of 51 units: 25 visible, 25 staging and one retirement can coexist.
The optional [walking pipeline](../../rendering/site/README.md#grounded-delivery-budget)
may have three retirements only while admitting **fewer** staging units. A one-cell
move replaces five units, or nine on a diagonal. Travel direction changes demand,
never the recipe. The current paid footprint also retains its immutable address
descriptors: hash only new cells in its successor. A failed or cancelled lease
cannot populate the next demand's retained descriptors; an evicted cell is
hashed afresh when revisited. A [15-window signed worker traverse](../../../../tests/integration/nature/landscape-worker.test.ts)
reduces actual SHA-256 requests from 375 to 151, with unchanged indexed seams
and bounded residency. This is a work count, not a mobile timing measurement.
The displayed footprint stays in place until all replacement resources are ready. The native admission callback receives the exact demand
fence and borrows the candidate's paid lease until it returns, including during
reentrant cancellation. A close revokes authority at once but cannot free
shapes on that callback's stack. After return the window checks the lease and
scope again before hiding or presenting tiles. A stale decision cannot replace
the last valid view.
The guard keeps a spectator inside that footprint; it does not authorize physical
traversal or grant creation rights in a neighbouring region.
[Signed-window tests](../../../../tests/unit/flight-window.test.ts) exercise overlap,
order, byte ceilings, held inputs and publication fences with a detached host.
Only the [signed regional display](../../rendering/site/README.md#one-verified-return-in-signed-flight)
opts into keeping an inactive return lease. It spends the same staging allowance
and withdraws parked cells from rendering. Ordinary terrain continues to release
all displaced units immediately.

The [landscape transport](landscape-wire.ts) is distinct from the three-cell
`terrain.tile` survey and contact resource. The [worker](landscape-work.ts)
reconstructs both the inherited sampler and the signed catchment locally. Its
one retained preparation contains the seed, catalog, core and extension pins,
plus the tree and dry-ground bindings. No scene, per-cell history, neighbour mesh
or authority object crosses the worker boundary. The worker returns one finite
bank with vertex reflectance, clipped water and stable vegetation proposals.
A preserved bank must match the original geometry before using the original pond.
The host checks tight allocations, winding, area, pins, normals, signed owner
and colour domains before upload; tree attribution is checked separately against
independent expectations. The prepared scatter binding includes the exact feature
namespace, so a coherent relabelled stand cannot impersonate the adjacent retained
distribution. This host-only check does not change any transferred field or historical
v2/v3/v4 digest. The [mixed shore regression](../../../../tests/integration/nature/mixed-flight-habitat.test.ts)
reuses the real indexed water seam, picks the same individual trees after rebasing
and cold reopening, and refuses relabelled geometry before uploading the tile.
An unrecognised continuation does not widen the
original relief proof or authorize new collisions.

[Transport tests](../../../../tests/integration/nature/landscape-worker.test.ts)
start at real World admission and inspect transferred buffers, including an
original wet cell, the shared 65-sample edge and remote signed cells revisited
after a different seed. The test deliberately crosses a structured-clone transfer
boundary; an actual browser worker is a separate check.

## Subtractive gallery handoff

The signed spectator continuation is now pinned to `client:flight-range/v2` plus
[the cave edition](../../../../asset-packs/nature/landscape/caves/README.md). The
[adapter](landscape-cave.ts) proposes a gallery only outside the preserved three
owners. The empty protection list applies **only** to the finite list of features
in this independent visual recipe, not to a populated SitePlan, a committed
World or the legacy Three Hollows survey. New occupant types must supply their
reservations before entering this recipe.

The worker transfers the uncut bank for original topology checks, plus five
tight arrays only on success. It removes canopy candidates over the incision
without moving or renumbering neighbours. The receiver checks the exact dry
replacement: refuse hidden cuts on retained terrain, altered excluded faces,
unmatched rim halfedges, overlapping water and imported vegetation without
support. Do not bind a signed spectator cell to the older physical permission.
In [the worker probes](../../../../tests/integration/nature/landscape-worker.test.ts),
a real admitted projection reaches Havok in an **independent test**. Restoring the
original bank closes the approach to a downward sweep. This is not a new runtime
contact grant or a proof of general navigation.

## Optional signed grove worker

The separate `client:flight-range/v3` recipe binds the unchanged v2
projection and [woody stock](../../../../asset-packs/nature/builders/tree/README.md).
Only signed sites outside the original survey acquire an extra
[climate stream](canopy-climate.ts). It contains exactly three bytes per
survivor (ordinal, family, vigour), at most 144 bytes per owner. The host
checks against the original sampler at the accepted centres. It must refuse
a lost ordinal, an altered moisture response or a previously clipped tree.
The cave and preserved survey do not move.

[Canopy work](stock-work.ts) cooks geometry for one requested family,
not for each cell. A stock request names the finest needed level. Include
its coarser fallback levels for rebasing; the smallest policy asks **only**
for far stock. Upper transfer budgets are 104, 24 and 8 KiB per family.
The worker returns no part labels or support claims. The
[reader](../../../../asset-packs/nature/builders/tree/canopy-bind.ts) reconstructs
the material ranges, checks closed-shell vertex domains and cave clearance,
then SDK validation checks dimensions, actual counts and winding. This
readback checks the transport contract, not an arbitrary adversarial mesh's
equivalence to the generator.

Run `npm exec -- vitest run tests/integration/nature/canopy-worker.test.ts`.
The tests compare both recipes on the retained owners, a real cut with
two omitted trees, a mixed warm stand and a distant signed cell, including
after a cache change. They also probe cancellation, padding, stale recipes,
wrong labels, reversed winding and cross-branch indices. These tests alone
do not establish shader, visual or native execution.

## Optional ground-cover transport

The v4 flight digest binds the unchanged v3 projection to the
[ground survey](../../../../asset-packs/nature/landscape/ground-cover.ts)
and its geometry edition. Only signed owners outside the original survey
receive a ledger. The 1,552-byte allocation includes the owner, a stream
word, and 128 fixed slots. Each occupied row binds appearance, height and
the three vertex indices of the supporting face; zero slots are explicit
absences. A receiver must validate the declared edition and independently
read the ledger against decoded terrain, water, cave and retained trees.
Merely checking the buffer shape does not admit a site.

`npm exec -- vitest run tests/integration/nature/ground-worker.test.ts`
measures clipped wet-triangle distances, root height, signed limits, cold
replay in reverse order, omission, injection and stale editions. Existing
v2 and v3 transfers do not include this channel. Surveying a site neither
spawns an entity nor changes the World journal.

The [stock worker](stock-work.ts) shares tight-buffer and SDK checks
between trees and ground cover while preserving separate work kinds,
identity fields and recipe checks. A v4 request names just one family.
Full, intermediate and low-only packets are limited to 23, 7 and 1 KiB
respectively. Lower tiers are real coarser shapes, not empty placeholders.
The receiver reconstructs every surface range from its own local recipe.
See [transfer and refusal tests](../../../../tests/integration/nature/ground-batch.test.ts).

## Optional soil attribute v1

The camera recipe pins the surveyed v4 distribution, **not** the render
program. An explicit `soilVersion: 1` request uses its own compute cache key.
Only non-retained v4 banks may request it. A v4 request without it keeps
the old wire response. A request for it must see version 1 and exactly
2,164 new bytes (289 coarse vertices, 192 additional edge samples, 60 fans;
four normalized bytes each). An old worker ignoring the request fails
closed. This fits the existing 512 KiB tile registration. No bytes enter a
camera bookmark, World receipt or previous protocol by default. Existing
callers without the explicit attribute version allocate nothing for it.

The [worker](landscape-work.ts) retains an already computed climate read
and zeros the blend on a cut lip. The [host](soil-verify.ts)
independently recomputes all four bytes and checks every station height
once before binding, never per frame. The [tests](../../../../tests/integration/nature/soil-worker.test.ts)
also compare both old and new requests, shared high-address fan vertices,
missing, injected, padded and forged responses, real surveyed banks and cuts.

## Shared flight credits

The [ordinary landscape range](../rendering/flight-range.ts) uses the
[common small metadata waiters](../../compute/README.md) for one or two signed
cells and one serialized tree/ground-stock stage. The mesh job carries the
complete pinned address and can run on either realm. A second cell cannot
duplicate stock installation, mount Babylon geometry early or expose a partial
window. These descriptors have no input
transfers and preserve their existing reservations; a held large Site request
must finish before newer small work can borrow credit. The previous window
remains installed while it waits. Returning to already covered ground cancels
that desire without submitting it. Malformed results still end the attempted
continuation, rather than obtaining an automatic retry.

The [mixed transfer control](../../../../tests/integration/nature/flight-compute-pressure.test.ts)
holds an actual survey ahead of restored Site geometry and both a compact tree
stock request and a later landscape demand. The 25 displayed tiles remain
complete; the successful shift preserves 20 and admits five new tiles on the
same worker. The [cold distant browser fixture](../../../../tests/browser/terrain-parallel-flight.spec.ts)
opens a signed 25-cell window about 150 km from the origin on two browser workers,
then cold-continues it with one at the same World revision. The [receipt fixture](../../../../tests/integration/nature/landscape-worker.test.ts)
finishes its two real neighbouring geometry jobs in reverse order and checks
all 65 transferred edge samples. This is bounded spectator streaming, not creation
of distant authoritative city lots or phone performance evidence.

[Woodland work](woodland-work.ts) answers the opt-in branching profile
through the same canopy queue. Each family receives one shared atlas and
only requested tiers, with separate transport caps and a checked host
slot schedule. The [version and budgets](../../../../asset-packs/nature/builders/tree/growth/README.md#shared-woodland)
are independent of ordinary v3/v4 terrain packets.
