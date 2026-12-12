# Site computation

An optional [named crossing packet](reaches.ts) carries only the projected
row-major masks on the request and one canonical dry-endpoint pair per demand on
the reply. Neither carries the original author ticket. A named reply requires
the caller's request to check river membership, exclusive bearings and actual
opposite-bank approaches. The worker needs the explicitly linked deployment;
the host still verifies the complete physical survey before publication.

[Shared compute pool](../README.md) · [Site construction](../../../../asset-packs/settlement/builders/site/README.md) · [Viewport](../../rendering/site/README.md)

[planSite and materializeSite](index.ts) dispatch separate solving and residency requests over the player's existing persistent worker. The SHA-256 digest covers the full canonical operation, local constraints, LOD and row interval. The [worker](worker.ts) checks that digest and reconstructs a verified request/plan pair before building geometry. The main-realm decoder checks the correlation, trace, transferred array dimensions, byte charge and contiguous face attribution.

Each transfer fits the 8 MiB pool, including its encoded request and an allowance of 5 MiB for geometry. Large surveys start in strips. Dense geometry can subdivide a strip at exact row boundaries. The renderer retains these independently owned batches without copying the combined mesh. Splits preserve both requested detail and geometry by using global survey coordinates and stable owner seeds. Dense individual rows instead resume at exact polygon boundaries. Partial owner extents are merged when pages are joined.

The [installation selector](../../composition/site-installation.ts) recognizes exactly the current deployment and the built-in pre-extension catalog. Pre-lock worker packets can request only the latter. A retained [player recipient](../../player/capabilities/site.player.ts) passes its own lock through review, form round-trip, planning, every geometry page and cold restore. It does not add a second menu or upgrade a historical save. Unknown pins fail before construction. Run `npm exec vitest run tests/integration/player/site-editions.test.ts tests/integration/assets/site-worker.test.ts`.

A worker keeps at most the most recent successful geometry-verification
SHA-256 for each immutable deployment-owned installation. The proof key is
computed locally from the entire locked request and plan, never supplied by
a client. Repeating that exact pair across a row split, subpage or LOD
therefore avoids re-tessellating every surveyed object merely to remeasure
the same bounds. It does not cache any transferred buffers, failed proof,
planning answer, mutable host installation or World admission. Every job
still verifies its own packet digest, lock, schema and budgets; caller-owned
test or embedding installations are always measured. The worker trace marks
this distinction with `scenurgy.site.reused_verification`.

The optional `frontier` operation accepts the same pinned survey and validated plan plus
a signed station-block address and an explicit generator edition. The worker independently
rechecks the retained joint solution and refuses unresolved ports. The host correlates
the exact packet and trace, checks the requested block address, full geometry page,
local coordinate envelope, all typed buffers and absence of new stock owners. An empty
reply is legal only where the original retained display covers the whole footprint.
No graphics or physics allocation is authorized by an unsupported or incomplete page.

The [flight reader](index.ts) sends the complete locked input on first admission, then
can send a compact `frontier.read` job. The address covers the generation edition,
installation digest, **every** request field and the entire verified plan. Coordinates
remain in the individual job digest. The active worker retains a single bounded
decoded source and boundary graph, not a table of visited cells. The slot is replaced
only after verification and successful construction. A hit constructs fresh buffers
and is subject to the original host-side checks and live contact proof. A replacement
worker, eviction or different source returns a miss, authorizing just one complete
resubmission. Unknown locks, replacement roles attached to reads, altered correlations
and malformed blocks are errors, not cache misses. Embedding installations cannot
populate or consume that slot.

The 8 MiB envelope reserves 1 MiB (one maximum source packet) alongside the current
operation's packet, decoding allowance and result. This bounds encoded payload, not a
claim about engine-specific JavaScript overhead. The [transfer exercise](../../../../tests/integration/assets/site-streaming.test.ts)
compares detached buffers before and after eviction and cancellation. The
[hostile transport tests](../../../../tests/integration/assets/site-worker.test.ts)
exercise failed admission, identity, region changes and mutable installation isolation.
