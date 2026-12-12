# Site computation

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
